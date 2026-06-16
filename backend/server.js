const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const { db } = require('./db');

// Import routes
const authRoutes = require('./routes/auth');
const donorRoutes = require('./routes/donors');
const requestRoutes = require('./routes/requests');
const inventoryRoutes = require('./routes/inventory');
const campRoutes = require('./routes/camps');
const analyticsRoutes = require('./routes/analytics');
const mlRoutes = require('./routes/ml');

const app = express();

// Middleware
app.use(cors());
app.use(express.json());

// Bind routes
app.use('/api/auth', authRoutes);
app.use('/api/donors', donorRoutes);
app.use('/api/requests', requestRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/camps', campRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/ml', mlRoutes);

// Health Check API
app.get('/api/health', (req, res) => {
  res.json({
    status: 'active',
    server: 'NodeJS Express API Gateway',
    timestamp: new Date().toISOString(),
    db: {
      donors: db.donors.data.length,
      requests: db.requests.data.length,
      bloodBanks: db.bloodBanks.data.length,
      camps: db.camps.data.length
    }
  });
});

// Initialize demo accounts
async function seedCredentials() {
  try {
    const usersCount = db.users.data.length;
    if (usersCount === 0) {
      console.log('Seeding demo accounts...');
      const salt = await bcrypt.genSalt(10);
      const hashPassword = await bcrypt.hash('password123', salt);

      // Admin
      db.users.create({ email: 'admin@bloodplatform.com', password: hashPassword, role: 'admin', name: 'Platform Admin' });

      // Donor
      const donorUser = db.users.create({ email: 'donor@test.com', password: hashPassword, role: 'donor', name: 'Arjun Kumar' });
      if (db.donors.data.length > 0) {
        db.donors.update(db.donors.data[0]._id || db.donors.data[0].donor_id, {
          user_id: donorUser._id, name: 'Arjun Kumar', email: 'donor@test.com'
        }, db.donors.data[0]._id ? '_id' : 'donor_id');
      }

      // Hospital
      db.users.create({ email: 'hospital@test.com', password: hashPassword, role: 'hospital', name: 'Apollo Hospital Admin' });

      // Blood Bank
      const bankUser = db.users.create({ email: 'bank@test.com', password: hashPassword, role: 'bloodbank', name: 'Chennai Central Blood Bank' });
      if (db.bloodBanks.data.length > 0) {
        db.bloodBanks.update(db.bloodBanks.data[0]._id || db.bloodBanks.data[0].bank_id, {
          user_id: bankUser._id, name: 'Chennai Central Blood Bank', email: 'bank@test.com'
        }, db.bloodBanks.data[0]._id ? '_id' : 'bank_id');
      }

      console.log('✅ Demo accounts seeded:');
      console.log('   Admin:     admin@bloodplatform.com / password123');
      console.log('   Donor:     donor@test.com / password123');
      console.log('   Hospital:  hospital@test.com / password123');
      console.log('   BloodBank: bank@test.com / password123');
    }
  } catch (err) {
    console.error('Error seeding demo accounts:', err.message);
  }
}

// Start Server
const PORT = process.env.PORT || 5001;
app.listen(PORT, async () => {
  console.log(`\n🩸 Smart Blood Donation API running on http://localhost:${PORT}`);
  console.log(`📋 Health: http://localhost:${PORT}/api/health\n`);
  await seedCredentials();
});
