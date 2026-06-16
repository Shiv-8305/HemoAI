# HemoAI — System & Project Audit Report

This report presents a thorough audit of the HemoAI Smart Blood Donation Platform, analyzing security, database structure, API routes, and machine learning components.

---

## 📂 Project Structure Audit

The repository is organized into three major components:
- **`frontend/`**: Contains the client-side SPA. Responsive, lightweight, relies on direct API integrations via [api.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/frontend/assets/js/api.js).
- **`backend/`**: Express.js router gateway which loads schema-less JSON storage mechanisms in [db.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/db.js).
- **`ml-service/`**: Python Flask server that trains and exposes predictions on random forest and gradient boosting algorithms.

---

## 🔒 Security Audit

### 1. Password Hashing & Storage
- **Implementation**: HemoAI uses `bcryptjs` for secure password hashing before persistence.
- **Verification**: In [auth.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/routes/auth.js) at registration and initial seeding inside [server.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/server.js), passwords are salted with 10 rounds and hashed:
  ```javascript
  const salt = await bcrypt.genSalt(10);
  const hashed = await bcrypt.hash(password, salt);
  ```

### 2. Session Management & Auth Token Verification
- **Implementation**: JSON Web Tokens (JWT) are signed and returned upon login or registration. The JWT payload encapsulates the user ID, role, name, and email.
- **Verification**: Middleware [auth.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/middleware/auth.js) extracts the header bearer token, validates the signature using `jwt.verify()`, and populates the `req.user` payload:
  ```javascript
  const decoded = jwt.verify(token, JWT_SECRET);
  req.user = decoded;
  ```

### 3. Exposure and Leak Auditing
- **Implementation**: HemoAI excludes passwords and backend-internal fields (like user-donor mapping identifiers) from JSON payloads before returning data.
- **Verification**: In [donors.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/routes/donors.js), values are transformed to hide linking information:
  ```javascript
  res.json(data.map(({ user_id, ...rest }) => rest));
  ```

### 4. CORS Policy
- **Implementation**: Node.js and Python Flask APIs utilize CORS middlewares to lock down cross-origin integrations cleanly.

---

## 💾 Database Audit

The data storage system leverages a custom JSON-based document store in [db.js](file:///C:/Users/mpuja/Downloads/antigravity/scratch/smart-blood-donation/backend/db.js) which provides:
- Automatic seeding from raw CSV source files (`donors.csv`, `blood_banks.csv`, `requests.csv`).
- In-memory collection caching with immediate asynchronous file system persistence on creation, updates, and deletes.
- Document modeling with standard CRUD operations (`find`, `findOne`, `create`, `update`, `delete`).

---

## 🤖 AI/ML Model Audit

The Flask service trains 3 distinct scikit-learn models:
1. **Donor Response Predictor**: Random Forest Classifier evaluating historical donor engagement trends, location distance scores, and blood compatibility.
2. **Demand Forecaster**: Gradient Boosting Regressor utilizing seasonality coefficients, day-of-week weights, and historical request counts.
3. **Inventory Depletion Engine**: Random Forest Regressor predicting the safe threshold day count for specific blood stocks, driving automated donation camp recommendations.
