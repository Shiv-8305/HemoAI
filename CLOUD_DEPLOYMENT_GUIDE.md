# HemoAI — Cloud Deployment & Git Guide

This guide provides step-by-step instructions on:
1. **Resolving Git bloat / errors** caused by tracking Python virtual environments (`venv`) and Node dependencies (`node_modules`).
2. **Pushing your project to GitHub** cleanly.
3. **Deploying the entire full-stack system** (Frontend + Express Backend + Flask ML Service) to a cloud platform (Render) for free.

---

## ❌ Why is the Virtual Environment/Node Modules causing Git Errors?

When you initialize a Git repository and run `git add .` without a `.gitignore` file, Git attempts to track **every single file** inside your project directory. This includes:
- **`ml-service/venv/`**: Contains Python interpreters, binaries, and thousands of packages (scikit-learn, pandas, numpy, etc.) totaling **over 200MB+** and **tens of thousands of files**.
- **`backend/node_modules/`**: Contains Node.js modules and dependencies totaling **50MB+**.

### Key Problems:
1. **GitHub Size Limits**: GitHub rejects any single file larger than **100MB** (e.g., Python executables or heavy C-compiled binaries) and restricts overall push size.
2. **Environment Incompatibilities**: A virtual environment created on Windows **will not work** on Linux or macOS because the compiled binaries are platform-specific. Pushing it is useless and breaks deployments.
3. **Network/Performance Bloat**: Uploading tens of thousands of internal package files makes Git extremely slow, consuming massive bandwidth and hitting timeout limits.

**Solution**: Tell Git to ignore these folders entirely using a `.gitignore` file, and let the cloud platforms install the dependencies themselves using `package.json` and `requirements.txt`.

---

## 🛠️ Step 1: Clean Up & Push to GitHub

Follow these steps to clean your local repository and push it to GitHub:

### 1. Initialize Git (if not already done)
Open your terminal (PowerShell, Command Prompt, or Git Bash) at the root folder (`D:\New folder (3)\antigravity\scratch\smart-blood-donation`) and run:
```bash
git init
```

### 2. Add the `.gitignore` File
We have already created a root `.gitignore` file for you that tells Git to ignore:
- `venv/` and `.venv/`
- `node_modules/`
- Local database folder (`data/local_db/`)
- Compiled Python files (`__pycache__/`)
- Local model checkpoints (`models/*.pkl`)

### 3. Clear Git's Temporary Cache (Crucial if you already ran `git add .`)
If you previously tried to add everything and got errors, your Git "index" is still bloated. Clear it by running:
```bash
# This removes everything from the Git staging index without deleting files from your computer
git rm -r --cached .
```

### 4. Stage and Commit the Clean Files
Now, add the files again. Git will read the `.gitignore` rules and skip the heavy directories:
```bash
# Stage all non-ignored files
git add .

# Verify what files are staged (you should NOT see venv/ or node_modules/ files listed here)
git status

# Commit the clean files
git commit -m "Initial commit: clean codebase without venv and node_modules"
```

### 5. Create a GitHub Repository & Push
1. Go to [GitHub](https://github.com) and create a new repository (do **not** initialize it with a README, license, or gitignore, as we already have them).
2. Copy the repository URL (e.g., `https://github.com/your-username/your-repo-name.git`).
3. Connect your local repository and push:
```bash
# Rename default branch to main
git branch -M main

# Link your local repo to GitHub (replace the URL with yours)
git remote add origin https://github.com/your-username/your-repo-name.git

# Push your code to GitHub
git push -u origin main
```

---

## 🚀 Step 2: Deploying to Render (Free Tier)

[Render](https://render.com) is an excellent, developer-friendly platform that supports free hosting for Node.js, Python Flask, and Static HTML sites.

We will deploy HemoAI as three separate services:
1. **ML Service** (Python Flask)
2. **Backend API Gateway** (Node.js Express)
3. **Frontend Application** (Static Site)

### 1. Deploy the ML Service (Flask)
The Flask service trains and runs the AI models.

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
The Express backend acts as the main database gateway and connects to the ML Service.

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
Before deploying the frontend, update the API client with your deployed backend URL.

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
   - **Root Directory**: `frontend` *(This tells Render to publish files from the frontend folder)*
   - **Build Command**: *(Leave completely blank)*
   - **Publish Directory**: `.`
7. Click **Deploy Static Site**.

**🎉 Your project is now fully deployed!** You can access the live website using the Frontend URL provided by Render.

---

## ⚠️ Important Considerations for Render Free Tier

1. **Cold Starts (Sleeping Services)**: Render's free tier spins down (puts to sleep) web services after 15 minutes of inactivity. When you visit the site for the first time in a while, it will take **50–90 seconds** for the backend and ML services to wake up. This is normal for free hosting.
2. **Ephemeral File Database**: Because the project uses flat JSON files under `data/local_db` for database storage, any registered users, updated stock logs, or requests created *during* deployment will be wiped whenever Render restarts the service (which happens daily or when redeploying).
   - *For testing & university projects*: This is perfectly fine.
   - *For production*: You would migrate `backend/db.js` to connect to a persistent database like PostgreSQL or MongoDB.
