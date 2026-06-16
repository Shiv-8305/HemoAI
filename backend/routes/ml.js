const express = require('express');
const router = express.Router();
const axios = require('axios');

const ML_SERVICE_URL = process.env.ML_SERVICE_URL || 'http://localhost:5002';

// GET /api/ml/health
router.get('/health', async (req, res) => {
  try {
    const response = await axios.get(`${ML_SERVICE_URL}/health`);
    res.json(response.data);
  } catch (err) {
    res.status(502).json({ error: 'ML Service offline', details: err.message });
  }
});

// POST /api/ml/predict/donor-response
router.post('/predict/donor-response', async (req, res) => {
  try {
    const response = await axios.post(`${ML_SERVICE_URL}/predict/donor-response`, req.body);
    res.json(response.data);
  } catch (err) {
    res.status(502).json({ error: 'ML Service error', details: err.message });
  }
});

// POST /api/ml/predict/demand-forecast
router.post('/predict/demand-forecast', async (req, res) => {
  try {
    const response = await axios.post(`${ML_SERVICE_URL}/predict/demand-forecast`, req.body);
    res.json(response.data);
  } catch (err) {
    res.status(502).json({ error: 'ML Service error', details: err.message });
  }
});

// POST /api/ml/predict/inventory-depletion
router.post('/predict/inventory-depletion', async (req, res) => {
  try {
    const response = await axios.post(`${ML_SERVICE_URL}/predict/inventory-depletion`, req.body);
    res.json(response.data);
  } catch (err) {
    res.status(502).json({ error: 'ML Service error', details: err.message });
  }
});

// GET /api/ml/predict/rank-donors
router.get('/predict/rank-donors', async (req, res) => {
  try {
    const response = await axios.get(`${ML_SERVICE_URL}/predict/rank-donors`, { params: req.query });
    res.json(response.data);
  } catch (err) {
    res.status(502).json({ error: 'ML Service error', details: err.message });
  }
});

// GET /api/ml/predict/camp-recommendations
router.get('/predict/camp-recommendations', async (req, res) => {
  try {
    const response = await axios.get(`${ML_SERVICE_URL}/predict/camp-recommendations`);
    res.json(response.data);
  } catch (err) {
    res.status(502).json({ error: 'ML Service error', details: err.message });
  }
});

module.exports = router;
