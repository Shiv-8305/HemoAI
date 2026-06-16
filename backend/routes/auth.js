const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { db } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || 'smartblood_jwt_secret_2025';

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password, role, phone, blood_group, area, latitude, longitude } = req.body;
    if (!name || !email || !password || !role) {
      return res.status(400).json({ error: 'Name, email, password and role are required' });
    }
    const existing = db.users.findOne({ email });
    if (existing) return res.status(409).json({ error: 'Email already registered' });

    const salt = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(password, salt);

    const user = db.users.create({ name, email, password: hashed, role });

    // If donor — create donor profile
    if (role === 'donor') {
      db.donors.create({
        user_id: user._id,
        name, email, phone: phone || '',
        blood_group: blood_group || 'O+',
        area: area || 'Chennai',
        latitude: parseFloat(latitude) || 13.0827,
        longitude: parseFloat(longitude) || 80.2707,
        is_available: 1,
        total_donations: 0,
        response_rate: 0.75,
        distance_score: 0.8,
        last_donation_date: null,
        age: 25,
        gender: 'Not specified'
      });
    }

    const token = jwt.sign({ id: user._id, email: user.email, role: user.role, name: user.name }, JWT_SECRET, { expiresIn: '7d' });
    const { password: _, ...safeUser } = user;
    res.status(201).json({ token, user: safeUser });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) return res.status(400).json({ error: 'Email and password required' });

    const user = db.users.findOne({ email });
    if (!user) return res.status(401).json({ error: 'Invalid credentials' });

    const match = await bcrypt.compare(password, user.password);
    if (!match) return res.status(401).json({ error: 'Invalid credentials' });

    const token = jwt.sign({ id: user._id, email: user.email, role: user.role, name: user.name }, JWT_SECRET, { expiresIn: '7d' });
    const { password: _, ...safeUser } = user;
    res.json({ token, user: safeUser });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// GET /api/auth/me  (protected)
router.get('/me', require('../middleware/auth'), (req, res) => {
  const user = db.users.findById(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  const { password: _, ...safeUser } = user;

  // Attach donor profile if role === donor
  if (user.role === 'donor') {
    const donor = db.donors.findOne({ user_id: user._id });
    return res.json({ ...safeUser, donorProfile: donor || null });
  }
  res.json(safeUser);
});

// PUT /api/auth/me  (protected) — update profile
router.put('/me', require('../middleware/auth'), async (req, res) => {
  try {
    const { name, phone, area, blood_group, is_available, latitude, longitude } = req.body;
    const updates = {};
    if (name) updates.name = name;

    const user = db.users.update(req.user.id, updates);
    if (!user) return res.status(404).json({ error: 'User not found' });

    if (user.role === 'donor') {
      const donor = db.donors.findOne({ user_id: user._id });
      if (donor) {
        const donorUpdates = {};
        if (phone !== undefined) donorUpdates.phone = phone;
        if (area !== undefined) donorUpdates.area = area;
        if (blood_group !== undefined) donorUpdates.blood_group = blood_group;
        if (is_available !== undefined) donorUpdates.is_available = is_available ? 1 : 0;
        if (latitude !== undefined) donorUpdates.latitude = parseFloat(latitude);
        if (longitude !== undefined) donorUpdates.longitude = parseFloat(longitude);
        db.donors.update(donor._id, donorUpdates);
      }
    }

    const { password: _, ...safeUser } = user;
    res.json(safeUser);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
