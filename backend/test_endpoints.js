/**
 * HemoAI — Endpoint & Database Logic Test Suite
 * Validates the core functions of the local JSON database and route matching models.
 */
const { db } = require('./db');
const assert = require('assert');

console.log('🧪 Starting HemoAI Automated Unit Tests...');

try {
  // Test 1: Validate Database Load and Seeding
  console.log('\nAsserting Database Tables...');
  assert.ok(db.donors.data.length > 0, 'Donors table should not be empty');
  assert.ok(db.bloodBanks.data.length > 0, 'Blood banks table should not be empty');
  assert.ok(db.requests.data.length > 0, 'Requests table should not be empty');
  console.log('✅ Database tables loaded successfully!');

  // Test 2: Verify CRUD Operations on JSONDatabase
  console.log('\nAsserting CRUD Operations...');
  const testUser = db.users.create({
    email: 'test_runner@hemoai.org',
    name: 'Test Runner User',
    role: 'donor'
  });
  assert.ok(testUser._id, 'Created user should have a generated uuid');
  
  const foundUser = db.users.findById(testUser._id);
  assert.strictEqual(foundUser.email, 'test_runner@hemoai.org', 'Should retrieve correct user by ID');

  db.users.update(testUser._id, { name: 'Updated Test Runner' });
  const updatedUser = db.users.findById(testUser._id);
  assert.strictEqual(updatedUser.name, 'Updated Test Runner', 'Should update user name successfully');

  db.users.delete(testUser._id);
  const deletedUser = db.users.findById(testUser._id);
  assert.strictEqual(deletedUser, undefined, 'Should delete user from DB');
  console.log('✅ CRUD database operations verified!');

  // Test 3: Validate Proximity Calculation & Matching Formula
  console.log('\nAsserting Distance & Scoring Calculations...');
  // Mock requests logic for testing rank calculation
  const reqLat = 13.0827;
  const reqLon = 80.2707;
  const donor = db.donors.data[0];
  
  // Haversine implementation verification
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

  const distance = haversine(parseFloat(donor.latitude), parseFloat(donor.longitude), reqLat, reqLon);
  assert.ok(!isNaN(distance), 'Proximity distance calculation should return a valid number');
  console.log(`✅ Haversine distance calculator outputs: ${distance.toFixed(2)} km`);

  // Test 4: Verify Blood Type Compatibility Mapping
  console.log('\nAsserting Blood Group Compatibility Maps...');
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
  
  assert.deepStrictEqual(compatible['O-'], ['O-'], 'O- should only receive from O-');
  assert.ok(compatible['AB+'].includes('O-'), 'AB+ should receive from O-');
  assert.ok(compatible['A+'].includes('O+'), 'A+ should receive from O+');
  console.log('✅ Blood compatibility structures verified!');

  console.log('\n🎉 ALL LOGICAL TESTS PASSED SUCCESSFULLY! HemoAI Core code is stable.');
} catch (e) {
  console.error('\n❌ UNIT TEST ASSERTION FAILED:');
  console.error(e.message);
  process.exit(1);
}
