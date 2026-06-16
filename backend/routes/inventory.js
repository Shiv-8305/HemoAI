const express = require('express');
const router = express.Router();
const { db } = require('../db');
const auth = require('../middleware/auth');

const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

// GET /api/inventory — all blood banks with stock
router.get('/', (req, res) => {
  const banks = db.bloodBanks.data.map(bank => {
    const stock = {};
    BLOOD_GROUPS.forEach(g => { stock[g] = parseInt(bank[g]) || 0; });
    const totalUnits = Object.values(stock).reduce((a, b) => a + b, 0);
    const criticalGroups = BLOOD_GROUPS.filter(g => (parseInt(bank[g]) || 0) < 5);
    return {
      id: bank._id || bank.bank_id,
      bank_id: bank.bank_id || bank._id,
      name: bank.name,
      address: bank.address,
      area: bank.area,
      latitude: parseFloat(bank.latitude),
      longitude: parseFloat(bank.longitude),
      contact: bank.contact,
      email: bank.email,
      stock,
      totalUnits,
      criticalGroups,
      status: criticalGroups.length > 3 ? 'Critical' : criticalGroups.length > 0 ? 'Low' : 'Normal'
    };
  });
  res.json(banks);
});

// GET /api/inventory/:bankId
router.get('/:bankId', (req, res) => {
  const bank = db.bloodBanks.findById(req.params.bankId) ||
    db.bloodBanks.findOne({ bank_id: req.params.bankId });
  if (!bank) return res.status(404).json({ error: 'Blood bank not found' });

  const stock = {};
  BLOOD_GROUPS.forEach(g => { stock[g] = parseInt(bank[g]) || 0; });
  res.json({ ...bank, stock });
});

// PUT /api/inventory/:bankId — update stock levels
router.put('/:bankId', auth, (req, res) => {
  const bank = db.bloodBanks.findById(req.params.bankId) ||
    db.bloodBanks.findOne({ bank_id: req.params.bankId });
  if (!bank) return res.status(404).json({ error: 'Blood bank not found' });

  const updates = {};
  BLOOD_GROUPS.forEach(g => {
    if (req.body[g] !== undefined) updates[g] = parseInt(req.body[g]);
  });
  if (Object.keys(updates).length === 0)
    return res.status(400).json({ error: 'No valid blood group quantities provided' });

  const id = bank._id || bank.bank_id;
  const idKey = bank._id ? '_id' : 'bank_id';
  const updated = db.bloodBanks.update(id, updates, idKey);
  res.json(updated);
});

// POST /api/inventory/:bankId/dispense — deduct stock for a fulfilled request
router.post('/:bankId/dispense', auth, (req, res) => {
  const { blood_group, units } = req.body;
  if (!blood_group || !units) return res.status(400).json({ error: 'blood_group and units required' });

  const bank = db.bloodBanks.findById(req.params.bankId) ||
    db.bloodBanks.findOne({ bank_id: req.params.bankId });
  if (!bank) return res.status(404).json({ error: 'Blood bank not found' });

  const current = parseInt(bank[blood_group]) || 0;
  const needed = parseInt(units);
  if (current < needed)
    return res.status(400).json({ error: `Insufficient stock. Available: ${current}, Needed: ${needed}` });

  const id = bank._id || bank.bank_id;
  const idKey = bank._id ? '_id' : 'bank_id';
  const updated = db.bloodBanks.update(id, { [blood_group]: current - needed }, idKey);
  res.json({ success: true, bank: updated, dispensed: { blood_group, units: needed } });
});

// POST /api/inventory/:bankId/receive — add stock (donation received)
router.post('/:bankId/receive', auth, (req, res) => {
  const { blood_group, units } = req.body;
  if (!blood_group || !units) return res.status(400).json({ error: 'blood_group and units required' });

  const bank = db.bloodBanks.findById(req.params.bankId) ||
    db.bloodBanks.findOne({ bank_id: req.params.bankId });
  if (!bank) return res.status(404).json({ error: 'Blood bank not found' });

  const current = parseInt(bank[blood_group]) || 0;
  const id = bank._id || bank.bank_id;
  const idKey = bank._id ? '_id' : 'bank_id';
  const updated = db.bloodBanks.update(id, { [blood_group]: current + parseInt(units) }, idKey);
  res.json({ success: true, bank: updated, received: { blood_group, units: parseInt(units) } });
});

// GET /api/inventory/summary/all — aggregated city-wide summary
router.get('/summary/all', (req, res) => {
  const summary = {};
  BLOOD_GROUPS.forEach(g => { summary[g] = 0; });
  const critical = [];

  db.bloodBanks.data.forEach(bank => {
    BLOOD_GROUPS.forEach(g => {
      const qty = parseInt(bank[g]) || 0;
      summary[g] += qty;
      if (qty < 5) critical.push({ bank: bank.name, blood_group: g, units: qty });
    });
  });

  const totalUnits = Object.values(summary).reduce((a, b) => a + b, 0);
  res.json({ summary, totalUnits, criticalAlerts: critical, banks: db.bloodBanks.data.length });
});

module.exports = router;
