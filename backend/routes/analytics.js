const express = require('express');
const router = express.Router();
const { db } = require('../db');

const BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'];

// GET /api/analytics/overview — KPI dashboard
router.get('/overview', (req, res) => {
  const donors = db.donors.data;
  const requests = db.requests.data;
  const banks = db.bloodBanks.data;

  const totalDonors = donors.length;
  const availableDonors = donors.filter(d => d.is_available == 1).length;
  const totalRequests = requests.length;
  const pendingRequests = requests.filter(r => r.status === 'Pending').length;
  const fulfilledRequests = requests.filter(r => r.status === 'Fulfilled').length;
  const criticalRequests = requests.filter(r => r.urgency === 'Critical').length;
  const fulfillmentRate = totalRequests > 0 ? ((fulfilledRequests / totalRequests) * 100).toFixed(1) : 0;

  let totalUnits = 0;
  const stockByGroup = {};
  BLOOD_GROUPS.forEach(g => { stockByGroup[g] = 0; });
  banks.forEach(b => {
    BLOOD_GROUPS.forEach(g => {
      const qty = parseInt(b[g]) || 0;
      stockByGroup[g] += qty;
      totalUnits += qty;
    });
  });

  const criticalStock = BLOOD_GROUPS.filter(g => stockByGroup[g] < 10);
  const avgResponseRate = donors.length > 0
    ? (donors.reduce((s, d) => s + (parseFloat(d.response_rate) || 0), 0) / donors.length * 100).toFixed(1)
    : 0;

  res.json({
    donors: { total: totalDonors, available: availableDonors, unavailable: totalDonors - availableDonors },
    requests: { total: totalRequests, pending: pendingRequests, fulfilled: fulfilledRequests, critical: criticalRequests, fulfillmentRate: parseFloat(fulfillmentRate) },
    inventory: { totalUnits, stockByGroup, criticalStock, banks: banks.length },
    performance: { avgResponseRate: parseFloat(avgResponseRate), camps: db.camps.data.length }
  });
});

// GET /api/analytics/inventory-trends — 30-day simulated stock trend
router.get('/inventory-trends', (req, res) => {
  const days = parseInt(req.query.days) || 30;
  const trends = [];
  const baseStock = {};
  BLOOD_GROUPS.forEach(g => {
    baseStock[g] = db.bloodBanks.data.reduce((s, b) => s + (parseInt(b[g]) || 0), 0);
  });

  for (let i = days; i >= 0; i--) {
    const date = new Date(Date.now() - i * 86400000).toISOString().split('T')[0];
    const dayData = { date };
    BLOOD_GROUPS.forEach(g => {
      const noise = Math.floor(Math.random() * 6) - 3;
      dayData[g] = Math.max(0, baseStock[g] + noise + Math.floor(i * 0.3));
    });
    trends.push(dayData);
  }
  res.json(trends);
});

// GET /api/analytics/demand-trends — request demand by day
router.get('/demand-trends', (req, res) => {
  const days = parseInt(req.query.days) || 30;
  const trends = [];
  for (let i = days; i >= 0; i--) {
    const date = new Date(Date.now() - i * 86400000).toISOString().split('T')[0];
    const dayRequests = db.requests.data.filter(r => r.requested_date === date);
    const byGroup = {};
    BLOOD_GROUPS.forEach(g => { byGroup[g] = 0; });
    dayRequests.forEach(r => { if (byGroup[r.blood_group] !== undefined) byGroup[r.blood_group]++; });
    // Simulate if no real data
    const total = dayRequests.length || Math.floor(Math.random() * 5) + 1;
    trends.push({ date, total, ...byGroup });
  }
  res.json(trends);
});

// GET /api/analytics/area-heatmap — demand by Chennai area
router.get('/area-heatmap', (req, res) => {
  const areas = [
    'Adyar','Velachery','Tambaram','Anna Nagar','Guindy',
    'T Nagar','OMR','Porur','Medavakkam','Chromepet','Perungudi','Sholinganallur'
  ];
  const heatmap = areas.map(area => {
    const areaRequests = db.requests.data.filter(r => r.hospital_area === area);
    const areaDonors = db.donors.data.filter(d => d.area === area);
    const pending = areaRequests.filter(r => r.status === 'Pending' || r.status === 'Active').length;
    const demandScore = Math.min(1, (pending + areaRequests.length * 0.1) / 5);
    return {
      area,
      requests: areaRequests.length,
      donors: areaDonors.length,
      pending,
      demandScore: parseFloat(demandScore.toFixed(2)),
      riskLevel: demandScore > 0.7 ? 'High' : demandScore > 0.4 ? 'Medium' : 'Low'
    };
  });
  res.json(heatmap);
});

// GET /api/analytics/donor-response — donor response analytics
router.get('/donor-response', (req, res) => {
  const donors = db.donors.data;
  const buckets = { '0-50%': 0, '50-70%': 0, '70-85%': 0, '85-100%': 0 };
  donors.forEach(d => {
    const rate = parseFloat(d.response_rate) * 100 || 70;
    if (rate < 50) buckets['0-50%']++;
    else if (rate < 70) buckets['50-70%']++;
    else if (rate < 85) buckets['70-85%']++;
    else buckets['85-100%']++;
  });

  const byBloodGroup = {};
  BLOOD_GROUPS.forEach(g => {
    const groupDonors = donors.filter(d => d.blood_group === g);
    byBloodGroup[g] = {
      count: groupDonors.length,
      avgResponseRate: groupDonors.length > 0
        ? parseFloat((groupDonors.reduce((s, d) => s + (parseFloat(d.response_rate) || 0.7), 0) / groupDonors.length * 100).toFixed(1))
        : 0
    };
  });

  res.json({ responseBuckets: buckets, byBloodGroup, totalDonors: donors.length });
});

// GET /api/analytics/shortage-prediction — risk assessment
router.get('/shortage-prediction', (req, res) => {
  const predictions = BLOOD_GROUPS.map(g => {
    const totalStock = db.bloodBanks.data.reduce((s, b) => s + (parseInt(b[g]) || 0), 0);
    const recentDemand = db.requests.data.filter(r => r.blood_group === g && (r.status === 'Pending' || r.status === 'Active')).length;
    const dailyUsage = Math.max(1, recentDemand * 0.3 + 1);
    const daysUntilDepletion = Math.floor(totalStock / dailyUsage);
    const riskLevel = daysUntilDepletion < 5 ? 'Critical' : daysUntilDepletion < 14 ? 'High' : daysUntilDepletion < 30 ? 'Medium' : 'Low';
    return { blood_group: g, currentStock: totalStock, dailyUsage: parseFloat(dailyUsage.toFixed(1)), daysUntilDepletion, riskLevel };
  });
  res.json(predictions.sort((a, b) => a.daysUntilDepletion - b.daysUntilDepletion));
});

module.exports = router;
