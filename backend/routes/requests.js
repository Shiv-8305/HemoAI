const express = require('express');
const router = express.Router();
const { db } = require('../db');
const auth = require('../middleware/auth');
const axios = require('axios');

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:5002';

// Haversine distance (km)
function haversine(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

// AI Donor Ranking score
function rankDonor(donor, reqLat, reqLon) {
  const daysSinceDonation = donor.last_donation_date
    ? (Date.now() - new Date(donor.last_donation_date)) / 86400000
    : 999;
  const eligible = daysSinceDonation >= 90 ? 1 : 0;
  if (!eligible) return null;

  const dist = haversine(
    parseFloat(donor.latitude) || 13.0827,
    parseFloat(donor.longitude) || 80.2707,
    reqLat, reqLon
  );
  const distanceScore = Math.max(0, 1 - dist / 30);          // 0-1, max at 30 km
  const responseProbability = parseFloat(donor.response_rate) || 0.7;
  const historicalRate = parseFloat(donor.response_rate) || 0.7;
  const availability = donor.is_available == 1 ? 1 : 0;

  // Weighted formula
  const score =
    0.35 * responseProbability +
    0.30 * distanceScore +
    0.20 * historicalRate +
    0.15 * availability;

  return { score: parseFloat(score.toFixed(4)), distanceKm: parseFloat(dist.toFixed(2)), eligible: true };
}

// GET /api/requests — list all
router.get('/', (req, res) => {
  const { status, blood_group, urgency } = req.query;
  let data = db.requests.data;
  if (status) data = data.filter(r => r.status === status);
  if (blood_group) data = data.filter(r => r.blood_group === blood_group);
  if (urgency) data = data.filter(r => r.urgency === urgency);
  res.json(data);
});

// GET /api/requests/:id
router.get('/:id', (req, res) => {
  const request = db.requests.findById(req.params.id) ||
    db.requests.findOne({ request_id: req.params.id });
  if (!request) return res.status(404).json({ error: 'Request not found' });
  res.json(request);
});

// POST /api/requests — create blood request
router.post('/', auth, (req, res) => {
  try {
    const {
      patient_name, blood_group, units_needed,
      hospital_name, hospital_area, latitude, longitude,
      urgency, contact, reason, required_by
    } = req.body;

    if (!patient_name || !blood_group || !units_needed)
      return res.status(400).json({ error: 'patient_name, blood_group, units_needed required' });

    const newReq = db.requests.create({
      patient_name, blood_group,
      units_needed: parseInt(units_needed),
      hospital_name: hospital_name || 'Unknown Hospital',
      hospital_area: hospital_area || 'Chennai',
      latitude: parseFloat(latitude) || 13.0827,
      longitude: parseFloat(longitude) || 80.2707,
      urgency: urgency || 'Medium',
      status: 'Pending',
      contact: contact || '',
      reason: reason || 'Medical',
      required_by: required_by || '',
      requested_date: new Date().toISOString().split('T')[0],
      requested_by: req.user.id
    });
    res.status(201).json(newReq);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/requests/:id
router.put('/:id', auth, (req, res) => {
  const updated = db.requests.update(req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: 'Request not found' });
  res.json(updated);
});

// DELETE /api/requests/:id
router.delete('/:id', auth, (req, res) => {
  const deleted = db.requests.delete(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Request not found' });
  res.json({ success: true });
});

// GET /api/requests/:id/match-donors — AI donor matching
router.get('/:id/match-donors', async (req, res) => {
  const request = db.requests.findById(req.params.id) ||
    db.requests.findOne({ request_id: req.params.id });
  if (!request) return res.status(404).json({ error: 'Request not found' });

  const reqLat = parseFloat(request.latitude) || 13.0827;
  const reqLon = parseFloat(request.longitude) || 80.2707;
  const bloodGroup = request.blood_group;

  // Try calling Python ML service first
  try {
    const response = await axios.get(`${ML_SERVICE_URL}/predict/rank-donors`, {
      params: {
        blood_group: bloodGroup,
        req_lat: reqLat,
        req_lon: reqLon
      }
    });

    const matchedDonors = response.data.ranked_donors.map(d => {
      const originalDonor = db.donors.findById(d.donor_id) || db.donors.findOne({ donor_id: d.donor_id });
      return {
        donor_id: d.donor_id,
        name: d.name,
        blood_group: d.blood_group,
        area: d.area,
        phone: d.phone,
        email: originalDonor ? originalDonor.email : '',
        total_donations: originalDonor ? originalDonor.total_donations : 0,
        is_available: originalDonor ? originalDonor.is_available : 1,
        score: d.ai_score,
        distanceKm: d.distance_km,
        eligible: true,
        matchExplanation: {
          responseProbability: d.response_probability,
          distanceKm: d.distance_km,
          historicalRate: originalDonor ? parseFloat(originalDonor.response_rate) || 0.7 : 0.7,
          availability: originalDonor ? originalDonor.is_available == 1 : true
        }
      };
    });

    return res.json({ request, matchedDonors });
  } catch (err) {
    console.log('[ML Fallback] Querying local donor database because ML Service is down or returned error:', err.message);
  }

  // Blood type compatibility map
  const compatible = {
    'O+': ['O+', 'O-'],
    'O-': ['O-'],
    'A+': ['A+', 'A-', 'O+', 'O-'],
    'A-': ['A-', 'O-'],
    'B+': ['B+', 'B-', 'O+', 'O-'],
    'B-': ['B-', 'O-'],
    'AB+': ['AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-'],
    'AB-': ['AB-', 'A-', 'B-', 'O-']
  };
  const compatibleGroups = compatible[bloodGroup] || [bloodGroup];

  const donors = db.donors.data.filter(d => compatibleGroups.includes(d.blood_group));
  const ranked = donors
    .map(donor => {
      const ranking = rankDonor(donor, reqLat, reqLon);
      if (!ranking) return null;
      return {
        donor_id: donor._id || donor.donor_id,
        name: donor.name,
        blood_group: donor.blood_group,
        area: donor.area,
        phone: donor.phone,
        email: donor.email,
        total_donations: donor.total_donations,
        is_available: donor.is_available,
        ...ranking,
        matchExplanation: {
          responseProbability: parseFloat(donor.response_rate) || 0.7,
          distanceKm: ranking.distanceKm,
          historicalRate: parseFloat(donor.response_rate) || 0.7,
          availability: donor.is_available == 1
        }
      };
    })
    .filter(Boolean)
    .sort((a, b) => b.score - a.score)
    .slice(0, 10);

  res.json({ request, matchedDonors: ranked });
});

module.exports = router;
