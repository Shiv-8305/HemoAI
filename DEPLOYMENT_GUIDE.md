# HemoAI — Deployment & Installation Guide

This document describes the step-by-step process of installing and running HemoAI on a local computer or server.

---

## 📋 Prerequisites

Ensure you have the following installed on your machine:
- **Node.js** (v16 or higher)
- **npm** (v8 or higher)
- **Python** (v3.9 - v3.11 recommended)
- **pip** (Python package installer)

---

## 🛠️ Installation Steps

### Step 1: Install Backend Gateway
1. Navigate to the `backend` directory:
   ```bash
   cd backend
   ```
2. Install npm dependencies:
   ```bash
   npm install
   ```
   This will install dependencies such as `express`, `bcryptjs`, `jsonwebtoken`, `axios`, and `uuid` defined in [package.json](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/package.json).

### Step 2: Set Up Python ML Service
1. Navigate to the `ml-service` directory:
   ```bash
   cd ml-service
   ```
2. Create a virtual environment:
   ```bash
   python -m venv venv
   ```
3. Activate the virtual environment:
   - On Windows (PowerShell):
     ```powershell
     .\venv\Scripts\activate
     ```
   - On Linux/macOS:
     ```bash
     source venv/bin/activate
     ```
4. Install required libraries:
   ```bash
   pip install -r requirements.txt
   ```
   This will install `flask`, `scikit-learn`, `pandas`, `numpy`, `xgboost`, and `joblib` defined in [requirements.txt](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/ml-service/requirements.txt).

---

## 🚀 Running the Services

For a fully integrated experience, both services must run concurrently:

### 1. Launch ML Service (Port 5002)
With the virtual environment activated:
```bash
python app.py
```
Upon startup, the ML service [app.py](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/ml-service/app.py) will automatically train 3 machine learning models using simulated Chennai datasets:
- **Donor Response Prediction** (Random Forest Classifier)
- **Demand Forecasting** (Gradient Boosting Regressor)
- **Inventory Depletion** (Random Forest Regressor)

You will see output indicating model accuracies and port confirmation:
`🚀 ML Service running on http://localhost:5002`

### 2. Launch Express Backend Gateway (Port 5001)
In a separate terminal shell:
```bash
cd backend
npm start
```
The server [server.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/server.js) will start up, initialize the file-based database, import coordinates and attributes from CSV datasets in `data/`, and seed default accounts.

Confirm by verifying the health endpoint: `http://localhost:5001/api/health`

### 3. Open the Frontend Application
Simply double-click or open [index.html](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/frontend/index.html) in any modern web browser.

---

## 🔑 Demo Accounts & Credentials

The database will be pre-seeded on first run with the following test credentials:

| Role | Email | Password |
|---|---|---|
| **System Admin** | `admin@bloodplatform.com` | `password123` |
| **Blood Donor** | `donor@test.com` | `password123` |
| **Hospital Admin** | `hospital@test.com` | `password123` |
| **Blood Bank Admin** | `bank@test.com` | `password123` |
