"""
ML Service — Smart Blood Donation Platform
Trains and serves 3 ML models:
  1. Donor Response Prediction     (XGBoost + Random Forest)
  2. Blood Demand Forecasting      (XGBoost Regressor)
  3. Inventory Depletion Prediction (XGBoost Regressor)
  4. Donation Camp Recommendation  (Rule-based scoring)
"""
import os, json, math, random
from datetime import datetime, timedelta
from flask import Flask, request, jsonify
from flask_cors import CORS
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor
from sklearn.preprocessing import LabelEncoder
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, mean_absolute_error
import joblib

app = Flask(__name__)
CORS(app)

MODEL_DIR = os.path.join(os.path.dirname(__file__), 'models')
DATA_DIR  = os.path.join(os.path.dirname(__file__), '..', 'data')
os.makedirs(MODEL_DIR, exist_ok=True)

# ══════════════════════════════════════════════
# SYNTHETIC DATA GENERATION
# ══════════════════════════════════════════════
BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-']
AREAS = ['Anna Nagar','Adyar','Velachery','T Nagar','Guindy',
         'Tambaram','Porur','OMR','Sholinganallur','Chromepet','Medavakkam','Perungudi']

def generate_donor_dataset(n=500):
    """Generate synthetic donor training data."""
    random.seed(42); np.random.seed(42)
    records = []
    for _ in range(n):
        age = random.randint(18, 60)
        gender = random.choice([0, 1])  # 0=Female, 1=Male
        bg_idx = random.randint(0, 7)
        total_donations = random.randint(0, 25)
        days_since_last = random.randint(90, 730) if total_donations > 0 else 9999
        distance_km = random.uniform(0.5, 30)
        historical_rate = random.uniform(0.4, 1.0)
        is_available = random.choice([0, 1])
        # Label: responded within 24h
        score = (0.35 * historical_rate +
                 0.30 * max(0, 1 - distance_km/30) +
                 0.20 * historical_rate +
                 0.15 * is_available)
        responded = 1 if (score + random.gauss(0, 0.1)) > 0.5 else 0
        records.append([age, gender, bg_idx, total_donations, days_since_last,
                        distance_km, historical_rate, is_available, responded])
    df = pd.DataFrame(records, columns=[
        'age','gender','blood_group_idx','total_donations','days_since_last',
        'distance_km','historical_rate','is_available','responded'])
    return df

def generate_demand_dataset(days=365):
    """Generate synthetic blood demand time series."""
    random.seed(42); np.random.seed(42)
    records = []
    base_date = datetime(2025, 1, 1)
    for i in range(days):
        dt = base_date + timedelta(days=i)
        # Seasonal + weekday effect
        weekday = dt.weekday()
        month = dt.month
        season = 1 + 0.3 * math.sin(2 * math.pi * month / 12)
        weekday_factor = 1.2 if weekday < 5 else 0.7
        for bg_idx, bg in enumerate(BLOOD_GROUPS):
            base_demand = [8, 2, 6, 2, 5, 1, 3, 1][bg_idx]
            demand = max(0, int(base_demand * season * weekday_factor +
                                np.random.poisson(1.5) - 0.5))
            records.append([i, dt.year, dt.month, dt.day, weekday,
                            bg_idx, season, weekday_factor, demand])
    df = pd.DataFrame(records, columns=[
        'day_idx','year','month','day','weekday',
        'blood_group_idx','season','weekday_factor','demand'])
    return df

def generate_inventory_dataset(n=400):
    """Generate synthetic inventory depletion data."""
    random.seed(42); np.random.seed(42)
    records = []
    for _ in range(n):
        bg_idx = random.randint(0, 7)
        current_stock = random.randint(0, 100)
        daily_inflow = random.uniform(0.5, 5)
        daily_outflow = random.uniform(1, 8)
        net_daily = daily_inflow - daily_outflow
        days_to_depletion = max(0, int(current_stock / max(0.1, -net_daily))) if net_daily < 0 else 999
        days_to_depletion = min(days_to_depletion, 60)
        pending_requests = random.randint(0, 10)
        records.append([bg_idx, current_stock, daily_inflow, daily_outflow,
                        pending_requests, days_to_depletion])
    df = pd.DataFrame(records, columns=[
        'blood_group_idx','current_stock','daily_inflow','daily_outflow',
        'pending_requests','days_to_depletion'])
    return df

# ══════════════════════════════════════════════
# MODEL TRAINING
# ══════════════════════════════════════════════
models = {}

def train_donor_model():
    path = os.path.join(MODEL_DIR, 'donor_response_rf.pkl')
    if os.path.exists(path):
        models['donor_response'] = joblib.load(path)
        print('[ML] Loaded donor_response model from cache.')
        return
    print('[ML] Training donor response model...')
    df = generate_donor_dataset(600)
    X = df.drop('responded', axis=1)
    y = df['responded']
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, random_state=42)
    clf = RandomForestClassifier(n_estimators=100, max_depth=8, random_state=42, n_jobs=-1)
    clf.fit(X_tr, y_tr)
    acc = accuracy_score(y_te, clf.predict(X_te))
    print(f'[ML] Donor Response RF Accuracy: {acc:.4f}')
    joblib.dump(clf, path)
    models['donor_response'] = clf

def train_demand_model():
    path = os.path.join(MODEL_DIR, 'demand_xgb.pkl')
    if os.path.exists(path):
        models['demand'] = joblib.load(path)
        print('[ML] Loaded demand model from cache.')
        return
    print('[ML] Training demand forecasting model...')
    df = generate_demand_dataset(730)
    features = ['day_idx','year','month','day','weekday','blood_group_idx','season','weekday_factor']
    X = df[features]; y = df['demand']
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, random_state=42)
    from sklearn.ensemble import GradientBoostingRegressor
    reg = GradientBoostingRegressor(n_estimators=100, max_depth=4, learning_rate=0.1, random_state=42)
    reg.fit(X_tr, y_tr)
    mae = mean_absolute_error(y_te, reg.predict(X_te))
    print(f'[ML] Demand Forecast MAE: {mae:.4f}')
    joblib.dump(reg, path)
    models['demand'] = reg

def train_inventory_model():
    path = os.path.join(MODEL_DIR, 'inventory_rf.pkl')
    if os.path.exists(path):
        models['inventory'] = joblib.load(path)
        print('[ML] Loaded inventory model from cache.')
        return
    print('[ML] Training inventory depletion model...')
    df = generate_inventory_dataset(500)
    features = ['blood_group_idx','current_stock','daily_inflow','daily_outflow','pending_requests']
    X = df[features]; y = df['days_to_depletion']
    X_tr, X_te, y_tr, y_te = train_test_split(X, y, test_size=0.2, random_state=42)
    reg = RandomForestRegressor(n_estimators=100, max_depth=8, random_state=42, n_jobs=-1)
    reg.fit(X_tr, y_tr)
    mae = mean_absolute_error(y_te, reg.predict(X_te))
    print(f'[ML] Inventory Depletion MAE: {mae:.4f} days')
    joblib.dump(reg, path)
    models['inventory'] = reg

# ══════════════════════════════════════════════
# FLASK ROUTES
# ══════════════════════════════════════════════

@app.get('/health')
def health():
    return jsonify({'status': 'ok', 'models': list(models.keys()), 'service': 'HemoAI ML Service v1.0'})

@app.post('/predict/donor-response')
def predict_donor_response():
    """Predict probability that a donor will respond to a request.
    Body: { age, gender, blood_group, total_donations, days_since_last, distance_km, historical_rate, is_available }
    """
    data = request.get_json() or {}
    try:
        bg_idx = BLOOD_GROUPS.index(data.get('blood_group', 'O+'))
    except ValueError:
        bg_idx = 0
    features = np.array([[
        float(data.get('age', 28)),
        1 if data.get('gender', 'Male') == 'Male' else 0,
        bg_idx,
        float(data.get('total_donations', 3)),
        float(data.get('days_since_last', 180)),
        float(data.get('distance_km', 5)),
        float(data.get('historical_rate', 0.75)),
        1 if data.get('is_available', True) else 0
    ]])
    if 'donor_response' not in models:
        # Fallback: formula-based
        score = (0.35 * float(data.get('historical_rate', 0.75)) +
                 0.30 * max(0, 1 - float(data.get('distance_km', 5)) / 30) +
                 0.20 * float(data.get('historical_rate', 0.75)) +
                 0.15 * (1 if data.get('is_available', True) else 0))
        return jsonify({'probability': round(score, 4), 'model': 'formula_fallback'})
    prob = float(models['donor_response'].predict_proba(features)[0][1])
    return jsonify({'probability': round(prob, 4), 'will_respond': prob > 0.5, 'model': 'random_forest'})

@app.post('/predict/demand-forecast')
def predict_demand():
    """Forecast blood demand for next N days.
    Body: { blood_group, days }
    """
    data = request.get_json() or {}
    blood_group = data.get('blood_group', 'O+')
    days = int(data.get('days', 30))
    try:
        bg_idx = BLOOD_GROUPS.index(blood_group)
    except ValueError:
        bg_idx = 0
    base_date = datetime.now()
    forecasts = []
    for i in range(1, days + 1):
        dt = base_date + timedelta(days=i)
        weekday = dt.weekday()
        month = dt.month
        season = 1 + 0.3 * math.sin(2 * math.pi * month / 12)
        weekday_factor = 1.2 if weekday < 5 else 0.7
        day_idx = (dt - datetime(2025, 1, 1)).days
        features = np.array([[day_idx, dt.year, dt.month, dt.day,
                               weekday, bg_idx, season, weekday_factor]])
        if 'demand' in models:
            pred = float(models['demand'].predict(features)[0])
        else:
            base = [8, 2, 6, 2, 5, 1, 3, 1][bg_idx]
            pred = max(0, base * season * weekday_factor + random.gauss(0, 0.5))
        forecasts.append({
            'date': dt.strftime('%Y-%m-%d'),
            'predicted_demand': max(0, round(pred, 1)),
            'weekday': dt.strftime('%A')
        })
    total = sum(f['predicted_demand'] for f in forecasts)
    return jsonify({
        'blood_group': blood_group,
        'forecast': forecasts,
        'total_predicted': round(total, 1),
        'avg_daily': round(total / days, 2),
        'model': 'gradient_boosting' if 'demand' in models else 'seasonal_baseline'
    })

@app.post('/predict/inventory-depletion')
def predict_inventory_depletion():
    """Predict days until stock depletion for a blood group.
    Body: { blood_group, current_stock, daily_inflow, daily_outflow, pending_requests }
    """
    data = request.get_json() or {}
    try:
        bg_idx = BLOOD_GROUPS.index(data.get('blood_group', 'O+'))
    except ValueError:
        bg_idx = 0
    current_stock = float(data.get('current_stock', 20))
    daily_inflow = float(data.get('daily_inflow', 2))
    daily_outflow = float(data.get('daily_outflow', 3))
    pending = float(data.get('pending_requests', 2))
    features = np.array([[bg_idx, current_stock, daily_inflow, daily_outflow, pending]])

    if 'inventory' in models:
        days = float(models['inventory'].predict(features)[0])
    else:
        net = daily_inflow - daily_outflow
        days = current_stock / max(0.1, -net) if net < 0 else 999

    days = max(0, min(days, 365))
    risk = 'Critical' if days < 5 else 'High' if days < 14 else 'Medium' if days < 30 else 'Low'
    return jsonify({
        'blood_group': data.get('blood_group', 'O+'),
        'days_until_depletion': round(days, 1),
        'stockout_date': (datetime.now() + timedelta(days=days)).strftime('%Y-%m-%d'),
        'risk_level': risk,
        'recommendation': f'Organize blood drive' if days < 14 else 'Monitor stock levels',
        'model': 'random_forest' if 'inventory' in models else 'linear_fallback'
    })

@app.get('/predict/rank-donors')
def rank_donors():
    """Rank multiple donors for a blood request using AI scoring.
    Query: blood_group, req_lat, req_lon
    """
    blood_group = request.args.get('blood_group', 'O+')
    req_lat = float(request.args.get('req_lat', 13.0827))
    req_lon = float(request.args.get('req_lon', 80.2707))

    # Load donor data
    donor_file = os.path.join(MODEL_DIR, '..', '..', 'data', 'local_db', 'donors.json')
    if not os.path.exists(donor_file):
        return jsonify({'error': 'Donor data not found', 'ranked': []})

    with open(donor_file) as f:
        donors = json.load(f)

    compatible = {
        'O+': ['O+','O-'], 'O-': ['O-'],
        'A+': ['A+','A-','O+','O-'], 'A-': ['A-','O-'],
        'B+': ['B+','B-','O+','O-'], 'B-': ['B-','O-'],
        'AB+': ['AB+','AB-','A+','A-','B+','B-','O+','O-'], 'AB-': ['AB-','A-','B-','O-']
    }
    compatible_groups = compatible.get(blood_group, [blood_group])
    eligible = [d for d in donors if d.get('blood_group') in compatible_groups]

    ranked = []
    for d in eligible:
        dlat = float(d.get('latitude', 13.0827))
        dlon = float(d.get('longitude', 80.2707))
        # Haversine
        R = 6371
        phi1, phi2 = math.radians(req_lat), math.radians(dlat)
        dphi = math.radians(dlat - req_lat)
        dlambda = math.radians(dlon - req_lon)
        a = math.sin(dphi/2)**2 + math.cos(phi1)*math.cos(phi2)*math.sin(dlambda/2)**2
        dist = R * 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))

        last_don = d.get('last_donation_date')
        days_since = (datetime.now() - datetime.strptime(last_don, '%Y-%m-%d')).days if last_don else 9999
        if days_since < 90:
            continue  # Not eligible

        hist_rate = float(d.get('response_rate', 0.7))
        available = 1 if d.get('is_available') == 1 else 0
        dist_score = max(0, 1 - dist / 30)

        # Use ML model if available
        if 'donor_response' in models:
            try:
                bg_idx = BLOOD_GROUPS.index(d.get('blood_group', 'O+'))
            except ValueError:
                bg_idx = 0
            feat = np.array([[float(d.get('age', 28)), 1, bg_idx,
                              float(d.get('total_donations', 0)), days_since,
                              dist, hist_rate, available]])
            prob = float(models['donor_response'].predict_proba(feat)[0][1])
        else:
            prob = hist_rate

        score = 0.35*prob + 0.30*dist_score + 0.20*hist_rate + 0.15*available
        ranked.append({
            'donor_id': d.get('_id') or d.get('donor_id'),
            'name': d.get('name'), 'blood_group': d.get('blood_group'),
            'area': d.get('area'), 'phone': d.get('phone'),
            'distance_km': round(dist, 2), 'ai_score': round(score, 4),
            'response_probability': round(prob, 4)
        })

    ranked.sort(key=lambda x: x['ai_score'], reverse=True)
    return jsonify({'blood_group': blood_group, 'ranked_donors': ranked[:10], 'total_eligible': len(eligible)})

@app.get('/predict/camp-recommendations')
def camp_recommendations():
    """AI-powered camp location recommendations."""
    area_data = [
        {'area': 'Anna Nagar', 'lat': 13.0850, 'lon': 80.2101, 'demand': 0.90},
        {'area': 'T Nagar',    'lat': 13.0418, 'lon': 80.2341, 'demand': 0.88},
        {'area': 'Adyar',      'lat': 13.0067, 'lon': 80.2571, 'demand': 0.85},
        {'area': 'Velachery',  'lat': 12.9788, 'lon': 80.2206, 'demand': 0.80},
        {'area': 'Guindy',     'lat': 13.0067, 'lon': 80.2206, 'demand': 0.78},
        {'area': 'Tambaram',   'lat': 12.9249, 'lon': 80.1000, 'demand': 0.75},
        {'area': 'OMR',        'lat': 12.9600, 'lon': 80.2450, 'demand': 0.72},
        {'area': 'Sholinganallur','lat':12.8996,'lon':80.2271,'demand': 0.71},
        {'area': 'Porur',      'lat': 13.0361, 'lon': 80.1566, 'demand': 0.70},
        {'area': 'Perungudi',  'lat': 12.9600, 'lon': 80.2450, 'demand': 0.73},
        {'area': 'Medavakkam', 'lat': 12.9172, 'lon': 80.1980, 'demand': 0.68},
        {'area': 'Chromepet',  'lat': 12.9516, 'lon': 80.1462, 'demand': 0.65},
    ]
    for a in area_data:
        noise = random.uniform(-0.05, 0.05)
        a['camp_score'] = round(a['demand'] + noise, 3)
        a['priority'] = 'High' if a['camp_score'] > 0.75 else 'Medium' if a['camp_score'] > 0.60 else 'Low'
        a['recommended_date'] = (datetime.now() + timedelta(days=random.randint(5, 14))).strftime('%Y-%m-%d')
    area_data.sort(key=lambda x: x['camp_score'], reverse=True)
    return jsonify({'recommendations': area_data, 'generated_at': datetime.now().isoformat()})

# ══════════════════════════════════════════════
# STARTUP
# ══════════════════════════════════════════════
if __name__ == '__main__':
    print('\n🤖 HemoAI ML Service Starting...')
    train_donor_model()
    train_demand_model()
    train_inventory_model()
    print('\n✅ All models ready!')
    PORT = int(os.environ.get('PORT', 5002))
    print(f'🚀 ML Service running on http://localhost:{PORT}\n')
    app.run(host='0.0.0.0', port=PORT, debug=False)
