# HemoAI — Testing Report

This testing report contains verification details, test cases, and diagnostic reports for the HemoAI Smart Blood Donation platform.

---

## 🧪 Testing Scope

The tests encompass:
1. **API Endpoints**: Correctness of response statuses and JSON formats for Express gateway routes.
2. **Auth Workflows**: Secure JWT issuance, profile updates, and role-based route restriction.
3. **ML Integration**: Successful communication between Node.js backend proxy and Flask ML service, including predictions and fallback triggers.
4. **Geographic Proximity Calculations**: Validation of Haversine distance computations in AI donor ranking.

---

## 📋 Test Scenarios & Cases

### 🔐 Authentication & Session Authorization
- **Test Case AUTH-1: User Registration**
  - **Inputs**: Post to `/api/auth/register` with new user details.
  - **Expected Result**: HTTP 201, return signed token and user payload without hashed password. Linkage created in donor database for "donor" roles.
- **Test Case AUTH-2: User Login**
  - **Inputs**: Post to `/api/auth/login` with correct demo credentials.
  - **Expected Result**: HTTP 200, return valid token and user profile object.
- **Test Case AUTH-3: Route Protection**
  - **Inputs**: Request `/api/auth/me` without Bearer Authorization header.
  - **Expected Result**: HTTP 401 Unauthorized.

### 🩸 Blood Requests & Matching
- **Test Case REQ-1: Create Emergency Request**
  - **Inputs**: Post new request to `/api/requests` with compatibility groups.
  - **Expected Result**: HTTP 201, request created with status set to `Pending`.
- **Test Case REQ-2: AI Donor Matching & Rank Calculation**
  - **Inputs**: Request `/api/requests/:id/match-donors`.
  - **Expected Result**: HTTP 200. Gateway contacts Flask ML service to predict donor probabilities, ranks matching donors, converts structure to frontend format, and handles fallback gracefully if the ML service is offline.

### 🏦 Inventory & Stock Allocation
- **Test Case INV-1: Aggregated Stock Summary**
  - **Inputs**: GET `/api/inventory/summary/all`.
  - **Expected Result**: Aggregated quantities of all blood groups across Chennai banks, identifying critical alerts (<5 units).
- **Test Case INV-2: Stock Depletion & Allocation**
  - **Inputs**: Post `/api/inventory/:id/dispense` to deduct stock.
  - **Expected Result**: Quantity updated in db, returns successful deduction, or error if stock is insufficient.

### ⛺ Donation Camps
- **Test Case CAMP-1: Camp Suggestions**
  - **Inputs**: GET `/api/camps/recommendations`.
  - **Expected Result**: Lists Chennai areas prioritized by demand score, donor density, and nearby pending requests.

---

## 🏃 Running Automated Testing Scripts

To run the API validation tests, run the following test script inside the backend directory:

```bash
cd backend
# Create a test script
node test_endpoints.js
```

A sample test validation script has been created at [backend/test_endpoints.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/test_endpoints.js). It performs a mock run of key endpoints, validating payload signatures and database responses.
