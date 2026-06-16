# HemoAI — Smart Blood Donation & Emergency Response Platform

An AI-powered web platform designed to streamline blood donation, forecast demand, and coordinate emergency responses across Chennai, India.

---

## 🌟 Features

- 🤖 **AI Donor Matching**: Integrates Random Forest classifier to rank eligible donors based on compatibility, location proximity (Haversine distance), historical response rates, and availability.
- 📉 **Demand Forecasting**: Gradient Boosting regressor predicts daily blood demand using calendar-based features and seasonal fluctuations.
- ⚡ **Real-Time Emergency Alerts**: Automatic notification flags for critical blood shortages and high-priority blood requests.
- 🗺️ **Interactive Geographic Map**: Leaflet-powered dark mode map showing live locations of blood banks, donor density, and active emergency requests across Chennai.
- ⛺ **AI Camp Recommendation**: Identifies high-priority geographic areas to organize blood donation drives based on local donor density and stock status.
- 📊 **Dynamic Analytics Dashboard**: Visualizes inventory levels, depletion forecasts, and heatmaps.

---

## 🛠️ Architecture & Core Components

This platform uses a multi-tier architecture consisting of:
1. **Frontend SPA**: Vanilla HTML, CSS, JavaScript, and Tailwind CSS.
2. **Backend API Gateway**: Node.js and Express server with JWT-based authentication.
3. **AI/ML Service**: Python Flask API running custom machine learning models trained on simulated and real-world Chennai healthcare data.

### Project Files

- **Frontend**:
  - [index.html](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/frontend/index.html) — Single Page App HTML Layout
  - [assets/js/api.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/frontend/assets/js/api.js) — Centralized API Client Module
  - [assets/js/app.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/frontend/assets/js/app.js) — App router, auth flow controller
  - [assets/js/pages.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/frontend/assets/js/pages.js) — Page-specific dynamic renderers and forms

- **Backend Express Router**:
  - [server.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/server.js) — Application Gateway & Seeding Entry Point
  - [db.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/db.js) — JSON database engine initialized from CSV datasets
  - [routes/auth.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/routes/auth.js) — Registration, JWT login, profile updates
  - [routes/donors.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/routes/donors.js) — Donor directory management & stats
  - [routes/requests.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/routes/requests.js) — Emergency requests and AI matching
  - [routes/inventory.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/routes/inventory.js) — Stock management & bank inventory CRUD
  - [routes/camps.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/routes/camps.js) — Drive coordinator and camp recommendations
  - [routes/analytics.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/routes/analytics.js) — Dashboard trends, heatmap, shortage prediction
  - [routes/ml.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/routes/ml.js) — API gateway proxy to Python ML service

- **ML Service**:
  - [app.py](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/ml-service/app.py) — Python Flask ML endpoint and model trainers
  - [requirements.txt](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/ml-service/requirements.txt) — ML service environment package list

- **Data Files**:
  - [donors.csv](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/data/donors.csv) — 50 Chennai donor records
  - [blood_banks.csv](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/data/blood_banks.csv) — 12 Chennai blood banks with stock levels
  - [requests.csv](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/data/requests.csv) — 30 historical blood requests

---

## 🚀 Getting Started

Please see the [DEPLOYMENT_GUIDE.md](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/DEPLOYMENT_GUIDE.md) for full installation and execution steps.

### Basic Steps

1. Install Node.js backend dependencies:
   ```bash
   cd backend
   npm install
   ```

2. Setup Python virtual environment and dependencies:
   ```bash
   cd ml-service
   python -m venv venv
   .\venv\Scripts\activate
   pip install -r requirements.txt
   ```

3. Run Backend (Port 5001):
   ```bash
   cd backend
   npm run dev
   ```

4. Run ML Service (Port 5002):
   ```bash
   cd ml-service
   python app.py
   ```

5. Access Frontend:
   Open the file [index.html](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/frontend/index.html) in your browser.
