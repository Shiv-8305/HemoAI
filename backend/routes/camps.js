const express = require('express');
const router = express.Router();
const { db } = require('../db');
const auth = require('../middleware/auth');
const axios = require('axios');

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:5002';

// Camp recommendation engine
const CHENNAI_HOTSPOTS = [
  { area: 'Adyar',          latitude: 13.0067, longitude: 80.2571, demand_score: 0.85 },
  { area: 'Velachery',      latitude: 12.9788, longitude: 80.2206, demand_score: 0.80 },
  { area: 'Tambaram',       latitude: 12.9249, longitude: 80.1000, demand_score: 0.75 },
  { area: 'Anna Nagar',     latitude: 13.0850, longitude: 80.2101, demand_score: 0.90 },
  { area: 'Guindy',         latitude: 13.0067, longitude: 80.2206, demand_score: 0.78 },
  { area: 'T Nagar',        latitude: 13.0418, longitude: 80.2341, demand_score: 0.88 },
  { area: 'OMR',            latitude: 12.9600, longitude: 80.2450, demand_score: 0.72 },
  { area: 'Porur',          latitude: 13.0361, longitude: 80.1566, demand_score: 0.70 },
  { area: 'Medavakkam',     latitude: 12.9172, longitude: 80.1980, demand_score: 0.68 },
  { area: 'Chromepet',      latitude: 12.9516, longitude: 80.1462, demand_score: 0.65 },
  { area: 'Perungudi',      latitude: 12.9600, longitude: 80.2450, demand_score: 0.73 },
  { area: 'Sholinganallur', latitude: 12.8996, longitude: 80.2271, demand_score: 0.71 }
];

function computeCampScore(area) {
  const hotspot = CHENNAI_HOTSPOTS.find(h => h.area === area.area);
  const demandScore = hotspot ? hotspot.demand_score : 0.5;

  // Count donors in area
  const donorsInArea = db.donors.data.filter(d => d.area === area.area).length;
  const donorDensityScore = Math.max(0, 1 - donorsInArea / 10); // fewer donors = higher score

  // Count pending requests near area
  const pendingRequests = db.requests.data.filter(r =>
    r.status === 'Pending' || r.status === 'Active'
  ).length;
  const requestScore = Math.min(1, pendingRequests / 15);

  // Inventory level at nearest bank
  const nearestBank = db.bloodBanks.data.find(b => b.area === area.area);
  let inventoryScore = 0.5;
  if (nearestBank) {
    const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];
    const totalUnits = BLOOD_GROUPS.reduce((s, g) => s + (parseInt(nearestBank[g]) || 0), 0);
    inventoryScore = Math.max(0, 1 - totalUnits / 200);
  }

  const campScore =
    0.35 * demandScore +
    0.25 * donorDensityScore +
    0.25 * requestScore +
    0.15 * inventoryScore;

  return parseFloat(campScore.toFixed(4));
}

// GET /api/camps — list all camps
router.get('/', (req, res) => {
  const { status } = req.query;
  let data = db.camps.data;
  if (status) data = data.filter(c => c.status === status);
  res.json(data);
});

// GET /api/camps/recommendations — AI-powered camp recommendations
router.get('/recommendations', async (req, res) => {
  // Try calling Python ML service first
  try {
    const response = await axios.get(`${ML_SERVICE_URL}/predict/camp-recommendations`);
    const recommendations = response.data.recommendations.map(r => {
      const donorsHere = db.donors.data.filter(d => d.area === r.area).length;
      const pendingReqs = db.requests.data.filter(req =>
        (req.status === 'Pending' || req.status === 'Active') &&
        req.hospital_area === r.area
      ).length;
      return {
        area: r.area,
        latitude: r.lat,
        longitude: r.lon,
        campScore: r.camp_score,
        demandScore: r.demand,
        donorCount: donorsHere,
        pendingRequests: pendingReqs,
        priority: r.priority,
        recommendedDate: r.recommended_date,
        reasoning: `${r.area} has demand score ${r.demand}, ${donorsHere} registered donors, and ${pendingReqs} pending requests. (Powered by HemoAI ML Model)`
      };
    });
    return res.json({ recommendations, generatedAt: response.data.generated_at || new Date().toISOString() });
  } catch (err) {
    console.log('[ML Fallback] Using local camp recommendation scoring because ML Service is down or returned error:', err.message);
  }

  const recommendations = CHENNAI_HOTSPOTS.map(hotspot => {
    const score = computeCampScore(hotspot);
    const donorsHere = db.donors.data.filter(d => d.area === hotspot.area).length;
    const pendingReqs = db.requests.data.filter(r =>
      (r.status === 'Pending' || r.status === 'Active') &&
      r.hospital_area === hotspot.area
    ).length;
    return {
      area: hotspot.area,
      latitude: hotspot.latitude,
      longitude: hotspot.longitude,
      campScore: score,
      demandScore: hotspot.demand_score,
      donorCount: donorsHere,
      pendingRequests: pendingReqs,
      priority: score >= 0.75 ? 'High' : score >= 0.60 ? 'Medium' : 'Low',
      recommendedDate: new Date(Date.now() + 7 * 86400000).toISOString().split('T')[0],
      reasoning: `${hotspot.area} has demand score ${hotspot.demand_score}, ${donorsHere} registered donors, and ${pendingReqs} pending requests.`
    };
  }).sort((a, b) => b.campScore - a.campScore);

  res.json({ recommendations, generatedAt: new Date().toISOString() });
});

// GET /api/camps/:id
router.get('/:id', (req, res) => {
  const camp = db.camps.findById(req.params.id);
  if (!camp) return res.status(404).json({ error: 'Camp not found' });
  res.json(camp);
});

// POST /api/camps — create new camp
router.post('/', auth, (req, res) => {
  try {
    const { name, area, latitude, longitude, date, venue, organizer, target_donors, blood_groups_needed } = req.body;
    if (!name || !area || !date)
      return res.status(400).json({ error: 'name, area, date required' });

    const camp = db.camps.create({
      name,
      area,
      latitude: parseFloat(latitude) || 13.0827,
      longitude: parseFloat(longitude) || 80.2707,
      date,
      venue: venue || area,
      organizer: organizer || req.user.name,
      target_donors: parseInt(target_donors) || 50,
      registered_donors: 0,
      blood_groups_needed: blood_groups_needed || 'All',
      status: 'Upcoming',
      created_by: req.user.id
    });
    res.status(201).json(camp);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/camps/:id
router.put('/:id', auth, (req, res) => {
  const updated = db.camps.update(req.params.id, req.body);
  if (!updated) return res.status(404).json({ error: 'Camp not found' });
  res.json(updated);
});

// DELETE /api/camps/:id
router.delete('/:id', auth, (req, res) => {
  const deleted = db.camps.delete(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Camp not found' });
  res.json({ success: true });
});

module.exports = router;
