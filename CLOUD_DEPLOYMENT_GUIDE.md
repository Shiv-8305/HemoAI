# HemoAI — Cloud Deployment & Git Guide

This guide provides step-by-step instructions on:
1. **Resolving Git bloat / errors** caused by tracking Python virtual environments (`venv`) and Node dependencies (`node_modules`).
2. **Pushing your project to GitHub** cleanly.
3. **Pinning the Python version** to bypass NumPy/Pandas compilation errors on Render.
4. **Deploying the entire full-stack system** (Frontend + Express Backend + Flask ML Service) to a cloud platform (Render) for free.

---

## ❌ Why did the ML Service Build Fail?

By default, Render used **Python 3.14.3** (an unstable, future pre-release). 
Because Python 3.14 includes breaking internal changes in the Python C-API:
- Stable packages like `numpy==1.26.4` and `pandas==2.1.4` cannot compile from source on Python 3.14.
- Pre-built binary packages (wheels) are not yet available for Python 3.14.

### The Solution:
We pinned the Python version to **`3.11.8`** (a stable and fully compatible release) by adding a `.python-version` file to the root of the project and the `ml-service` folder. This ensures Render downloads pre-compiled binaries instantly, bypassing the compilation steps completely.

---

## 🛠️ Step 1: Push the Fix to GitHub

Run these commands in your terminal at `D:\New folder (3)\antigravity\scratch\smart-blood-donation` to push the new `.python-version` configuration:

```bash
# 1. Stage the new python version files
git add .

# 2. Commit the changes
git commit -m "Fix: pin Python version to 3.11.8 for Render compatibility"

# 3. Push to GitHub
git push origin main
```

---

## 🚀 Step 2: Deploying to Render (Free Tier)

We will deploy HemoAI as three separate services:
1. **ML Service** (Python Flask)
2. **Backend API Gateway** (Node.js Express)
3. **Frontend Application** (Static Site)

### 1. Deploy the ML Service (Flask)
1. Sign up on [Render.com](https://render.com) (you can log in using your GitHub account).
2. Click **New +** and select **Web Service**.
3. Connect your GitHub repository.
4. Set the following details:
   - **Name**: `hemoai-ml-service`
   - **Runtime**: `Python`
   - **Build Command**: `pip install -r ml-service/requirements.txt`
   - **Start Command**: `python ml-service/app.py`
5. Click **Deploy Web Service**.
6. Wait for the deploy to complete. Once done, copy the URL provided at the top left of the page (e.g., `https://hemoai-ml-service.onrender.com`).

---

### 2. Deploy the Backend API Gateway (Node.js Express)
1. On your Render dashboard, click **New +** and select **Web Service**.
2. Connect the same GitHub repository.
3. Set the following details:
   - **Name**: `hemoai-backend`
   - **Runtime**: `Node`
   - **Build Command**: `cd backend && npm install`
   - **Start Command**: `cd backend && npm start`
4. Scroll down and click **Advanced** -> **Add Environment Variable**:
   - **Key**: `ML_SERVICE_URL`
   - **Value**: `https://hemoai-ml-service.onrender.com` *(paste your deployed ML Service URL here)*
5. Click **Deploy Web Service**.
6. Wait for the deployment to finish, then copy the backend URL (e.g., `https://hemoai-backend.onrender.com`).

---

### 3. Deploy the Frontend (Static Site)
1. In your local codebase, open `frontend/assets/js/api.js`.
2. Locate line 3 and replace the placeholder URL with your actual deployed Express backend URL:
   ```javascript
   const PROD_API_URL = 'https://hemoai-backend.onrender.com/api'; // Replace with your backend URL
   ```
3. Commit and push this change to GitHub:
   ```bash
   git add frontend/assets/js/api.js
   git commit -m "Update frontend with production backend URL"
   git push origin main
   ```
4. On the Render dashboard, click **New +** and select **Static Site**.
5. Connect your GitHub repository.
6. Set the following details:
   - **Name**: `hemoai`
   - **Root Directory**: `frontend`
   - **Build Command**: *(Leave completely blank)*
   - **Publish Directory**: `.`
7. Click **Deploy Static Site**.

---

## ⚠️ Important Considerations for Render Free Tier

1. **Cold Starts**: Render's free tier spins down web services after 15 minutes of inactivity. When you visit the site for the first time in a while, it will take **50–90 seconds** for the backend and ML services to wake up.
2. **Ephemeral File Database**: The project uses flat JSON files under `data/local_db` for database storage. Any registered users, updated stock logs, or requests created during deployment will be wiped whenever Render restarts the service (which happens daily). This is standard for demo/research projects.
