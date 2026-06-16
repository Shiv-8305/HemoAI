const express = require('express');
const router = express.Router();
const { db } = require('../db');
const auth = require('../middleware/auth');

// GET /api/donors — list all donors
router.get('/', (req, res) => {
  const { blood_group, area, is_available } = req.query;
  let data = db.donors.data;
  if (blood_group) data = data.filter(d => d.blood_group === blood_group);
  if (area) data = data.filter(d => d.area === area);
  if (is_available !== undefined) data = data.filter(d => String(d.is_available) === is_available);
  // Never expose passwords or user_id linkages
  res.json(data.map(({ user_id, ...rest }) => rest));
});

// GET /api/donors/stats
router.get('/stats', (req, res) => {
  const donors = db.donors.data;
  const byGroup = {};
  ['O+','O-','A+','A-','B+','B-','AB+','AB-'].forEach(g => {
    byGroup[g] = donors.filter(d => d.blood_group === g).length;
  });
  res.json({
    total: donors.length,
    available: donors.filter(d => d.is_available == 1).length,
    byBloodGroup: byGroup,
    totalDonations: donors.reduce((s, d) => s + (parseInt(d.total_donations) || 0), 0),
    avgResponseRate: parseFloat((donors.reduce((s, d) => s + (parseFloat(d.response_rate) || 0), 0) / donors.length * 100).toFixed(1))
  });
});

// GET /api/donors/:id
router.get('/:id', (req, res) => {
  const donor = db.donors.findById(req.params.id) ||
    db.donors.findOne({ donor_id: req.params.id });
  if (!donor) return res.status(404).json({ error: 'Donor not found' });
  const { user_id, ...safe } = donor;
  res.json(safe);
});

// PUT /api/donors/:id — update donor profile (protected)
router.put('/:id', auth, (req, res) => {
  const { is_available, phone, area, blood_group, latitude, longitude } = req.body;
  const updates = {};
  if (is_available !== undefined) updates.is_available = is_available ? 1 : 0;
  if (phone) updates.phone = phone;
  if (area) updates.area = area;
  if (blood_group) updates.blood_group = blood_group;
  if (latitude) updates.latitude = parseFloat(latitude);
  if (longitude) updates.longitude = parseFloat(longitude);

  const updated = db.donors.update(req.params.id, updates);
  if (!updated) return res.status(404).json({ error: 'Donor not found' });
  const { user_id, ...safe } = updated;
  res.json(safe);
});

// POST /api/donors/:id/donate — record a donation
router.post('/:id/donate', auth, (req, res) => {
  const donor = db.donors.findById(req.params.id);
  if (!donor) return res.status(404).json({ error: 'Donor not found' });

  const lastDonation = donor.last_donation_date ? new Date(donor.last_donation_date) : null;
  if (lastDonation) {
    const daysSince = (Date.now() - lastDonation) / 86400000;
    if (daysSince < 90)
      return res.status(400).json({ error: `Donor not eligible yet. Last donated ${Math.floor(daysSince)} days ago. Minimum gap: 90 days.` });
  }

  const updated = db.donors.update(req.params.id, {
    last_donation_date: new Date().toISOString().split('T')[0],
    total_donations: (parseInt(donor.total_donations) || 0) + 1,
    is_available: 0 // temporarily unavailable
  });
  const { user_id, ...safe } = updated;
  res.json({ success: true, donor: safe });
});

module.exports = router;
