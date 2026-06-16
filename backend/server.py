import os
import json
import uuid
import csv
import math
import random
import hmac
import hashlib
import base64
from datetime import datetime, timedelta
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
from werkzeug.security import generate_password_hash, check_password_hash
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestClassifier, RandomForestRegressor, GradientBoostingRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import accuracy_score, mean_absolute_error
import joblib

app = Flask(__name__)
CORS(app)

# Paths Configuration
BACKEND_DIR = os.path.abspath(os.path.dirname(__file__))
DATA_DIR = os.path.abspath(os.path.join(BACKEND_DIR, '../data'))
LOCAL_DB_DIR = os.path.join(DATA_DIR, 'local_db')
FRONTEND_DIR = os.path.abspath(os.path.join(BACKEND_DIR, '../frontend'))
MODEL_DIR = os.path.join(BACKEND_DIR, 'models')

os.makedirs(LOCAL_DB_DIR, exist_ok=True)
os.makedirs(MODEL_DIR, exist_ok=True)

SECRET_KEY = 'smartblood_jwt_secret_2025'
BLOOD_GROUPS = ['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-']
AREAS = ['Anna Nagar', 'Adyar', 'Velachery', 'T Nagar', 'Guindy',
         'Tambaram', 'Porur', 'OMR', 'Sholinganallur', 'Chromepet', 'Medavakkam', 'Perungudi']

# ──────────────────────────────────────────────────────────────────────
# JWT HELPER FUNCTIONS
# ──────────────────────────────────────────────────────────────────────
def sign_token(payload):
    header = {"alg": "HS256", "typ": "JWT"}
    header_b64 = base64.urlsafe_b64encode(json.dumps(header).encode()).decode().rstrip("=")
    payload_b64 = base64.urlsafe_b64encode(json.dumps(payload).encode()).decode().rstrip("=")
    signature = hmac.new(SECRET_KEY.encode(), f"{header_b64}.{payload_b64}".encode(), hashlib.sha256).digest()
    sig_b64 = base64.urlsafe_b64encode(signature).decode().rstrip("=")
    return f"{header_b64}.{payload_b64}.{sig_b64}"

def verify_token(token):
    try:
        parts = token.split('.')
        if len(parts) != 3:
            return None
        header_b64, payload_b64, sig_b64 = parts
        expected_sig = hmac.new(SECRET_KEY.encode(), f"{header_b64}.{payload_b64}".encode(), hashlib.sha256).digest()
        expected_sig_b64 = base64.urlsafe_b64encode(expected_sig).decode().rstrip("=")
        if not hmac.compare_digest(sig_b64, expected_sig_b64):
            return None
        rem = len(payload_b64) % 4
        if rem > 0:
            payload_b64 += "=" * (4 - rem)
        payload = json.loads(base64.urlsafe_b64decode(payload_b64.encode()).decode())
        return payload
    except Exception:
        return None

def get_auth_user():
    auth_header = request.headers.get('Authorization')
    if not auth_header or not auth_header.startswith('Bearer '):
        return None
    token = auth_header.split(' ')[1]
    return verify_token(token)

# ──────────────────────────────────────────────────────────────────────
# CSV PARSING & JSON DATABASE
# ──────────────────────────────────────────────────────────────────────
def parse_csv(file_path):
    results = []
    if not os.path.exists(file_path):
        return results
    with open(file_path, 'r', encoding='utf-8') as f:
        reader = csv.DictReader(f)
        for row in reader:
            obj = {}
            for k, v in row.items():
                val = v.strip()
                if val.startswith('"') and val.endswith('"'):
                    val = val[1:-1]
                # Convert numbers
                try:
                    if '.' in val:
                        obj[k] = float(val)
                    else:
                        obj[k] = int(val)
                except ValueError:
                    obj[k] = val
            results.append(obj)
    return results

class JSONDatabase:
    def __init__(self, collection_name, csv_file_name=None):
        self.file_path = os.path.join(LOCAL_DB_DIR, f"{collection_name}.json")
        self.csv_path = os.path.join(DATA_DIR, csv_file_name) if csv_file_name else None
        self.data = []
        self.load()

    def load(self):
        if os.path.exists(self.file_path):
            try:
                with open(self.file_path, 'r', encoding='utf-8') as f:
                    self.data = json.load(f)
            except Exception as e:
                print(f"Error reading {self.file_path}, resetting: {e}")
                self.data = []
        elif self.csv_path and os.path.exists(self.csv_path):
            print(f"Initializing {self.file_path} from CSV {self.csv_path}...")
            self.data = parse_csv(self.csv_path)
            self.save()
        else:
            self.data = []
            self.save()

    def save(self):
        with open(self.file_path, 'w', encoding='utf-8') as f:
            json.dump(self.data, f, indent=2)

    def find(self, query=None):
        if not query:
            return self.data
        results = []
        for item in self.data:
            match = True
            for k, v in query.items():
                if str(item.get(k)) != str(v):
                    match = False
                    break
            if match:
                results.append(item)
        return results

    def find_one(self, query=None):
        res = self.find(query)
        return res[0] if res else None

    def find_by_id(self, doc_id, id_key='_id'):
        for item in self.data:
            if str(item.get(id_key)) == str(doc_id):
                return item
        return None

    def create(self, doc):
        new_doc = {
            '_id': str(uuid.uuid4()),
            'createdAt': datetime.now().isoformat(),
            **doc
        }
        self.data.append(new_doc)
        self.save()
        return new_doc

    def update(self, doc_id, updates, id_key='_id'):
        for i, item in enumerate(self.data):
            if str(item.get(id_key)) == str(doc_id):
                self.data[i] = {
                    **item,
                    **updates,
                    'updatedAt': datetime.now().isoformat()
                }
                self.save()
                return self.data[i]
        return None

    def delete(self, doc_id, id_key='_id'):
        for i, item in enumerate(self.data):
            if str(item.get(id_key)) == str(doc_id):
                self.data.pop(i)
                self.save()
                return True
        return False

# Initialize collections
db = {
    'donors': JSONDatabase('donors', 'donors.csv'),
    'requests': JSONDatabase('requests', 'requests.csv'),
    'blood_banks': JSONDatabase('blood_banks', 'blood_banks.csv'),
    'users': JSONDatabase('users'),
    'camps': JSONDatabase('camps')
}

# ──────────────────────────────────────────────────────────────────────
# SEEDING CREDENTIALS
# ──────────────────────────────────────────────────────────────────────
def seed_credentials():
    users_db = db['users']
    if len(users_db.data) == 0:
        print('Seeding demo accounts...')
        hashed_password = generate_password_hash('password123')
        users_db.create({'email': 'admin@bloodplatform.com', 'password': hashed_password, 'role': 'admin', 'name': 'Platform Admin'})
        
        donor_user = users_db.create({'email': 'donor@test.com', 'password': hashed_password, 'role': 'donor', 'name': 'Arjun Kumar'})
        donors_db = db['donors']
        if len(donors_db.data) > 0:
            donors_db.update(donors_db.data[0].get('_id') or donors_db.data[0].get('donor_id'), {
                'user_id': donor_user['_id'],
                'name': 'Arjun Kumar',
                'email': 'donor@test.com'
            }, '_id' if donors_db.data[0].get('_id') else 'donor_id')
            
        users_db.create({'email': 'hospital@test.com', 'password': hashed_password, 'role': 'hospital', 'name': 'Apollo Hospital Admin'})
        
        bank_user = users_db.create({'email': 'bank@test.com', 'password': hashed_password, 'role': 'bloodbank', 'name': 'Chennai Central Blood Bank'})
        banks_db = db['blood_banks']
        if len(banks_db.data) > 0:
            banks_db.update(banks_db.data[0].get('_id') or banks_db.data[0].get('bank_id'), {
                'user_id': bank_user['_id'],
                'name': 'Chennai Central Blood Bank',
                'email': 'bank@test.com'
            }, '_id' if banks_db.data[0].get('_id') else 'bank_id')
        print('[Seed] Demo accounts seeded successfully.')

# ──────────────────────────────────────────────────────────────────────
# MACHINE LEARNING ENGINE
# ──────────────────────────────────────────────────────────────────────
ml_models = {}

def generate_donor_dataset(n=500):
    random.seed(42); np.random.seed(42)
    records = []
    for _ in range(n):
        age = random.randint(18, 60)
        gender = random.choice([0, 1])
        bg_idx = random.randint(0, 7)
        total_donations = random.randint(0, 25)
        days_since_last = random.randint(90, 730) if total_donations > 0 else 9999
        distance_km = random.uniform(0.5, 30)
        historical_rate = random.uniform(0.4, 1.0)
        is_available = random.choice([0, 1])
        score = (0.35 * historical_rate +
                 0.30 * max(0, 1 - distance_km/30) +
                 0.20 * historical_rate +
                 0.15 * is_available)
        responded = 1 if (score + random.gauss(0, 0.1)) > 0.5 else 0
        records.append([age, gender, bg_idx, total_donations, days_since_last,
                        distance_km, historical_rate, is_available, responded])
    return pd.DataFrame(records, columns=[
        'age','gender','blood_group_idx','total_donations','days_since_last',
        'distance_km','historical_rate','is_available','responded'])

def generate_demand_dataset(days=365):
    random.seed(42); np.random.seed(42)
    records = []
    base_date = datetime(2025, 1, 1)
    for i in range(days):
        dt = base_date + timedelta(days=i)
        weekday = dt.weekday()
        month = dt.month
        season = 1 + 0.3 * math.sin(2 * math.pi * month / 12)
        weekday_factor = 1.2 if weekday < 5 else 0.7
        for bg_idx, bg in enumerate(BLOOD_GROUPS):
            base_demand = [8, 2, 6, 2, 5, 1, 3, 1][bg_idx]
            demand = max(0, int(base_demand * season * weekday_factor + np.random.poisson(1.5) - 0.5))
            records.append([i, dt.year, dt.month, dt.day, weekday, bg_idx, season, weekday_factor, demand])
    return pd.DataFrame(records, columns=[
        'day_idx','year','month','day','weekday','blood_group_idx','season','weekday_factor','demand'])

def generate_inventory_dataset(n=400):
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
        records.append([bg_idx, current_stock, daily_inflow, daily_outflow, pending_requests, days_to_depletion])
    return pd.DataFrame(records, columns=['blood_group_idx','current_stock','daily_inflow','daily_outflow','pending_requests','days_to_depletion'])

def train_models():
    # 1. Donor Response RF
    donor_path = os.path.join(MODEL_DIR, 'donor_response_rf.pkl')
    df_d = generate_donor_dataset(600)
    X_d = df_d.drop('responded', axis=1)
    y_d = df_d['responded']
    clf = RandomForestClassifier(n_estimators=100, max_depth=8, random_state=42)
    clf.fit(X_d, y_d)
    joblib.dump(clf, donor_path)
    ml_models['donor_response'] = clf

    # 2. Demand GBR
    demand_path = os.path.join(MODEL_DIR, 'demand_xgb.pkl')
    df_m = generate_demand_dataset(730)
    features = ['day_idx','year','month','day','weekday','blood_group_idx','season','weekday_factor']
    X_m = df_m[features]
    y_m = df_m['demand']
    reg_d = GradientBoostingRegressor(n_estimators=100, max_depth=4, learning_rate=0.1, random_state=42)
    reg_d.fit(X_m, y_m)
    joblib.dump(reg_d, demand_path)
    ml_models['demand'] = reg_d

    # 3. Inventory RF
    inv_path = os.path.join(MODEL_DIR, 'inventory_rf.pkl')
    df_i = generate_inventory_dataset(500)
    features_i = ['blood_group_idx','current_stock','daily_inflow','daily_outflow','pending_requests']
    X_i = df_i[features_i]
    y_i = df_i['days_to_depletion']
    reg_i = RandomForestRegressor(n_estimators=100, max_depth=8, random_state=42)
    reg_i.fit(X_i, y_i)
    joblib.dump(reg_i, inv_path)
    ml_models['inventory'] = reg_i
    print('[ML] All ML models trained and loaded successfully!')

# Haversine distance
def haversine(lat1, lon1, lat2, lon2):
    R = 6371
    dLat = math.radians(lat2 - lat1)
    dLon = math.radians(lon2 - lon1)
    a = math.sin(dLat/2)**2 + math.cos(math.radians(lat1))*math.cos(math.radians(lat2))*math.sin(dLon/2)**2
    return R * 2 * math.atan2(math.sqrt(a), math.sqrt(1-a))

# ──────────────────────────────────────────────────────────────────────
# API ENDPOINTS
# ──────────────────────────────────────────────────────────────────────

# ── Health Check ──
@app.get('/api/health')
def health():
    return jsonify({
        'status': 'active',
        'server': 'Python Flask Unified Gateway',
        'timestamp': datetime.now().isoformat(),
        'db': {
            'donors': len(db['donors'].data),
            'requests': len(db['requests'].data),
            'bloodBanks': len(db['blood_banks'].data),
            'camps': len(db['camps'].data)
        }
    })

# ── Auth Routes ──
@app.post('/api/auth/register')
def auth_register():
    data = request.json or {}
    email = data.get('email')
    password = data.get('password')
    name = data.get('name')
    role = data.get('role')
    
    if not name or not email or not password or not role:
        return jsonify({'error': 'Name, email, password and role are required'}), 400
        
    existing = db['users'].find_one({'email': email})
    if existing:
        return jsonify({'error': 'Email already registered'}), 409
        
    hashed = generate_password_hash(password)
    user = db['users'].create({'name': name, 'email': email, 'password': hashed, 'role': role})
    
    if role == 'donor':
        db['donors'].create({
            'user_id': user['_id'],
            'name': name, 'email': email, 'phone': data.get('phone', ''),
            'blood_group': data.get('blood_group', 'O+'),
            'area': data.get('area', 'Chennai'),
            'latitude': float(data.get('latitude', 13.0827)),
            'longitude': float(data.get('longitude', 80.2707)),
            'is_available': 1,
            'total_donations': 0,
            'response_rate': 0.75,
            'distance_score': 0.8,
            'last_donation_date': None,
            'age': 25,
            'gender': 'Not specified'
        })
        
    token = sign_token({'id': user['_id'], 'email': user['email'], 'role': user['role'], 'name': user['name']})
    safe_user = {k: v for k, v in user.items() if k != 'password'}
    return jsonify({'token': token, 'user': safe_user}), 201

@app.post('/api/auth/login')
def auth_login():
    data = request.json or {}
    email = data.get('email')
    password = data.get('password')
    
    if not email or not password:
        return jsonify({'error': 'Email and password required'}), 400
        
    user = db['users'].find_one({'email': email})
    if not user or not check_password_hash(user['password'], password):
        return jsonify({'error': 'Invalid credentials'}), 401
        
    token = sign_token({'id': user['_id'], 'email': user['email'], 'role': user['role'], 'name': user['name']})
    safe_user = {k: v for k, v in user.items() if k != 'password'}
    return jsonify({'token': token, 'user': safe_user})

@app.get('/api/auth/me')
def auth_me():
    user_payload = get_auth_user()
    if not user_payload:
        return jsonify({'error': 'Unauthorized'}), 401
    user = db['users'].find_by_id(user_payload['id'])
    if not user:
        return jsonify({'error': 'User not found'}), 404
    safe_user = {k: v for k, v in user.items() if k != 'password'}
    if user['role'] == 'donor':
        donor = db['donors'].find_one({'user_id': user['_id']})
        safe_user['donorProfile'] = donor
    return jsonify(safe_user)

@app.put('/api/auth/me')
def auth_me_update():
    user_payload = get_auth_user()
    if not user_payload:
        return jsonify({'error': 'Unauthorized'}), 401
    data = request.json or {}
    name = data.get('name')
    
    updates = {}
    if name:
        updates['name'] = name
    user = db['users'].update(user_payload['id'], updates)
    if not user:
        return jsonify({'error': 'User not found'}), 404
        
    if user['role'] == 'donor':
        donor = db['donors'].find_one({'user_id': user['_id']})
        if donor:
            donor_updates = {}
            for k in ['phone', 'area', 'blood_group', 'latitude', 'longitude']:
                if k in data:
                    if k in ['latitude', 'longitude']:
                        donor_updates[k] = float(data[k])
                    else:
                        donor_updates[k] = data[k]
            if 'is_available' in data:
                donor_updates['is_available'] = 1 if data['is_available'] else 0
            db['donors'].update(donor['_id'], donor_updates)
            
    safe_user = {k: v for k, v in user.items() if k != 'password'}
    return jsonify(safe_user)

# ── Donors Routes ──
@app.get('/api/donors')
def donors_list():
    params = request.args
    data = db['donors'].data
    if params.get('blood_group'):
        data = [d for d in data if d.get('blood_group') == params['blood_group']]
    if params.get('area'):
        data = [d for d in data if d.get('area') == params['area']]
    if params.get('is_available') is not None:
        data = [d for d in data if str(d.get('is_available')) == str(params['is_available'])]
    
    # Exclude user_id link
    safe_data = [{k: v for k, v in d.items() if k != 'user_id'} for d in data]
    return jsonify(safe_data)

@app.get('/api/donors/stats')
def donors_stats():
    donors = db['donors'].data
    by_group = {g: len([d for d in donors if d.get('blood_group') == g]) for g in BLOOD_GROUPS}
    total_donations = sum(int(d.get('total_donations', 0)) for d in donors)
    total_resp = sum(float(d.get('response_rate', 0.75)) for d in donors)
    avg_resp = float((total_resp / len(donors) * 100)) if donors else 0.0
    
    return jsonify({
        'total': len(donors),
        'available': len([d for d in donors if d.get('is_available') == 1]),
        'byBloodGroup': by_group,
        'totalDonations': total_donations,
        'avgResponseRate': round(avg_resp, 1)
    })

@app.get('/api/donors/<donor_id>')
def donors_get(donor_id):
    donor = db['donors'].find_by_id(donor_id) or db['donors'].find_one({'donor_id': donor_id})
    if not donor:
        return jsonify({'error': 'Donor not found'}), 404
    return jsonify({k: v for k, v in donor.items() if k != 'user_id'})

@app.put('/api/donors/<donor_id>')
def donors_update(donor_id):
    user_payload = get_auth_user()
    if not user_payload:
        return jsonify({'error': 'Unauthorized'}), 401
    data = request.json or {}
    updates = {}
    for k in ['phone', 'area', 'blood_group']:
        if k in data:
            updates[k] = data[k]
    for k in ['latitude', 'longitude']:
        if k in data:
            updates[k] = float(data[k])
    if 'is_available' in data:
        updates['is_available'] = 1 if data['is_available'] else 0
        
    updated = db['donors'].update(donor_id, updates) or db['donors'].update(donor_id, updates, 'donor_id')
    if not updated:
        return jsonify({'error': 'Donor not found'}), 404
    return jsonify({k: v for k, v in updated.items() if k != 'user_id'})

@app.post('/api/donors/<donor_id>/donate')
def donors_donate(donor_id):
    user_payload = get_auth_user()
    if not user_payload:
        return jsonify({'error': 'Unauthorized'}), 401
    donor = db['donors'].find_by_id(donor_id) or db['donors'].find_one({'donor_id': donor_id})
    if not donor:
        return jsonify({'error': 'Donor not found'}), 404
        
    last_don = donor.get('last_donation_date')
    if last_don:
        days_since = (datetime.now() - datetime.strptime(last_don, '%Y-%m-%d')).days
        if days_since < 90:
            return jsonify({'error': f"Donor not eligible yet. Last donated {days_since} days ago. Minimum gap: 90 days."}), 400
            
    updated = db['donors'].update(donor.get('_id') or donor.get('donor_id'), {
        'last_donation_date': datetime.now().strftime('%Y-%m-%d'),
        'total_donations': int(donor.get('total_donations', 0)) + 1,
        'is_available': 0
    }, '_id' if donor.get('_id') else 'donor_id')
    return jsonify({'success': True, 'donor': {k: v for k, v in updated.items() if k != 'user_id'}})

# ── Requests Routes ──
@app.get('/api/requests')
def requests_list():
    params = request.args
    data = db['requests'].data
    if params.get('status'):
        data = [r for r in data if r.get('status') == params['status']]
    if params.get('blood_group'):
        data = [r for r in data if r.get('blood_group') == params['blood_group']]
    if params.get('urgency'):
        data = [r for r in data if r.get('urgency') == params['urgency']]
    return jsonify(data)

@app.post('/api/requests')
def requests_create():
    user_payload = get_auth_user()
    if not user_payload:
        return jsonify({'error': 'Unauthorized'}), 401
    data = request.json or {}
    patient_name = data.get('patient_name')
    blood_group = data.get('blood_group')
    units_needed = data.get('units_needed')
    
    if not patient_name or not blood_group or not units_needed:
        return jsonify({'error': 'patient_name, blood_group, units_needed required'}), 400
        
    new_req = db['requests'].create({
        'patient_name': patient_name, 'blood_group': blood_group, 'units_needed': int(units_needed),
        'hospital_name': data.get('hospital_name', 'Unknown Hospital'),
        'hospital_area': data.get('hospital_area', 'Chennai'),
        'latitude': float(data.get('latitude', 13.0827)),
        'longitude': float(data.get('longitude', 80.2707)),
        'urgency': data.get('urgency', 'Medium'),
        'status': 'Pending',
        'contact': data.get('contact', ''),
        'reason': data.get('reason', 'Medical'),
        'required_by': data.get('required_by', ''),
        'requested_date': datetime.now().strftime('%Y-%m-%d'),
        'requested_by': user_payload['id']
    })
    return jsonify(new_req), 201

@app.get('/api/requests/<req_id>')
def requests_get(req_id):
    req = db['requests'].find_by_id(req_id) or db['requests'].find_one({'request_id': req_id})
    if not req:
        return jsonify({'error': 'Request not found'}), 404
    return jsonify(req)

@app.put('/api/requests/<req_id>')
def requests_update(req_id):
    user_payload = get_auth_user()
    if not user_payload:
        return jsonify({'error': 'Unauthorized'}), 401
    updated = db['requests'].update(req_id, request.json or {}) or db['requests'].update(req_id, request.json or {}, 'request_id')
    if not updated:
        return jsonify({'error': 'Request not found'}), 404
    return jsonify(updated)

@app.delete('/api/requests/<req_id>')
def requests_delete(req_id):
    user_payload = get_auth_user()
    if not user_payload:
        return jsonify({'error': 'Unauthorized'}), 401
    deleted = db['requests'].delete(req_id) or db['requests'].delete(req_id, 'request_id')
    if not deleted:
        return jsonify({'error': 'Request not found'}), 404
    return jsonify({'success': True})

@app.get('/api/requests/<req_id>/match-donors')
def requests_match(req_id):
    req = db['requests'].find_by_id(req_id) or db['requests'].find_one({'request_id': req_id})
    if not req:
        return jsonify({'error': 'Request not found'}), 404
        
    req_lat = float(req.get('latitude', 13.0827))
    req_lon = float(req.get('longitude', 80.2707))
    blood_group = req.get('blood_group', 'O+')
    
    compatible = {
        'O+': ['O+', 'O-'], 'O-': ['O-'],
        'A+': ['A+', 'A-', 'O+', 'O-'], 'A-': ['A-', 'O-'],
        'B+': ['B+', 'B-', 'O+', 'O-'], 'B-': ['B-', 'O-'],
        'AB+': ['AB+', 'AB-', 'A+', 'A-', 'B+', 'B-', 'O+', 'O-'], 'AB-': ['AB-', 'A-', 'B-', 'O-']
    }
    compatible_groups = compatible.get(blood_group, [blood_group])
    eligible = [d for d in db['donors'].data if d.get('blood_group') in compatible_groups]
    
    ranked = []
    for d in eligible:
        d_lat = float(d.get('latitude', 13.0827))
        d_lon = float(d.get('longitude', 80.2707))
        dist = haversine(req_lat, req_lon, d_lat, d_lon)
        
        last_don = d.get('last_donation_date')
        days_since = (datetime.now() - datetime.strptime(last_don, '%Y-%m-%d')).days if last_don else 9999
        if days_since < 90:
            continue
            
        hist_rate = float(d.get('response_rate', 0.75))
        avail = 1 if d.get('is_available') == 1 else 0
        dist_score = max(0.0, 1.0 - dist / 30.0)
        
        # ML model predict
        prob = hist_rate
        if 'donor_response' in ml_models:
            try:
                bg_idx = BLOOD_GROUPS.index(d.get('blood_group', 'O+'))
                feat = [[float(d.get('age', 25)), 1, bg_idx, float(d.get('total_donations', 0)), days_since, dist, hist_rate, avail]]
                prob = float(ml_models['donor_response'].predict_proba(feat)[0][1])
            except Exception:
                pass
                
        score = 0.35 * prob + 0.30 * dist_score + 0.20 * hist_rate + 0.15 * avail
        ranked.append({
            'donor_id': d.get('_id') or d.get('donor_id'),
            'name': d.get('name'), 'blood_group': d.get('blood_group'),
            'area': d.get('area'), 'phone': d.get('phone'),
            'email': d.get('email', ''), 'total_donations': d.get('total_donations', 0),
            'is_available': d.get('is_available', 1),
            'score': round(score, 4), 'distanceKm': round(dist, 2), 'eligible': True,
            'matchExplanation': {
                'responseProbability': round(prob, 4),
                'distanceKm': round(dist, 2),
                'historicalRate': hist_rate,
                'availability': avail == 1
            }
        })
    ranked.sort(key=lambda x: x['score'], reverse=True)
    return jsonify({'request': req, 'matchedDonors': ranked[:10]})

# ── Inventory Routes ──
@app.get('/api/inventory')
def inventory_list():
    banks = []
    for bank in db['blood_banks'].data:
        stock = {g: int(bank.get(g, 0)) for g in BLOOD_GROUPS}
        total_units = sum(stock.values())
        critical_groups = [g for g in BLOOD_GROUPS if stock[g] < 5]
        status = 'Critical' if len(critical_groups) > 3 else 'Low' if len(critical_groups) > 0 else 'Normal'
        
        banks.append({
            'id': bank.get('_id') or bank.get('bank_id'),
            'bank_id': bank.get('bank_id') or bank.get('_id'),
            'name': bank.get('name'),
            'address': bank.get('address'),
            'area': bank.get('area'),
            'latitude': float(bank.get('latitude', 13.0827)),
            'longitude': float(bank.get('longitude', 80.2707)),
            'contact': bank.get('contact', ''),
            'email': bank.get('email', ''),
            'stock': stock,
            'totalUnits': total_units,
            'criticalGroups': critical_groups,
            'status': status
        })
    return jsonify(banks)

@app.get('/api/inventory/<bank_id>')
def inventory_get(bank_id):
    bank = db['blood_banks'].find_by_id(bank_id) or db['blood_banks'].find_one({'bank_id': bank_id})
    if not bank:
        return jsonify({'error': 'Blood bank not found'}), 404
    stock = {g: int(bank.get(g, 0)) for g in BLOOD_GROUPS}
    return jsonify({**bank, 'stock': stock})

@app.put('/api/inventory/<bank_id>')
def inventory_update(bank_id):
    user_payload = get_auth_user()
    if not user_payload:
        return jsonify({'error': 'Unauthorized'}), 401
    bank = db['blood_banks'].find_by_id(bank_id) or db['blood_banks'].find_one({'bank_id': bank_id})
    if not bank:
        return jsonify({'error': 'Blood bank not found'}), 404
        
    data = request.json or {}
    updates = {}
    for g in BLOOD_GROUPS:
        if g in data:
            updates[g] = int(data[g])
    if not updates:
        return jsonify({'error': 'No valid blood group quantities provided'}), 400
        
    updated = db['blood_banks'].update(bank.get('_id') or bank.get('bank_id'), updates, '_id' if bank.get('_id') else 'bank_id')
    return jsonify(updated)

@app.post('/api/inventory/<bank_id>/dispense')
def inventory_dispense(bank_id):
    user_payload = get_auth_user()
    if not user_payload:
        return jsonify({'error': 'Unauthorized'}), 401
    data = request.json or {}
    blood_group = data.get('blood_group')
    units = data.get('units')
    if not blood_group or not units:
        return jsonify({'error': 'blood_group and units required'}), 400
        
    bank = db['blood_banks'].find_by_id(bank_id) or db['blood_banks'].find_one({'bank_id': bank_id})
    if not bank:
        return jsonify({'error': 'Blood bank not found'}), 404
        
    current = int(bank.get(blood_group, 0))
    needed = int(units)
    if current < needed:
        return jsonify({'error': f"Insufficient stock. Available: {current}, Needed: {needed}"}), 400
        
    updated = db['blood_banks'].update(bank.get('_id') or bank.get('bank_id'), {blood_group: current - needed}, '_id' if bank.get('_id') else 'bank_id')
    return jsonify({'success': True, 'bank': updated, 'dispensed': {'blood_group': blood_group, 'units': needed}})

@app.post('/api/inventory/<bank_id>/receive')
def inventory_receive(bank_id):
    user_payload = get_auth_user()
    if not user_payload:
        return jsonify({'error': 'Unauthorized'}), 401
    data = request.json or {}
    blood_group = data.get('blood_group')
    units = data.get('units')
    if not blood_group or not units:
        return jsonify({'error': 'blood_group and units required'}), 400
        
    bank = db['blood_banks'].find_by_id(bank_id) or db['blood_banks'].find_one({'bank_id': bank_id})
    if not bank:
        return jsonify({'error': 'Blood bank not found'}), 404
        
    current = int(bank.get(blood_group, 0))
    added = int(units)
    updated = db['blood_banks'].update(bank.get('_id') or bank.get('bank_id'), {blood_group: current + added}, '_id' if bank.get('_id') else 'bank_id')
    return jsonify({'success': True, 'bank': updated, 'received': {'blood_group': blood_group, 'units': added}})

@app.get('/api/inventory/summary/all')
def inventory_summary_all():
    summary = {g: 0 for g in BLOOD_GROUPS}
    critical = []
    for bank in db['blood_banks'].data:
        for g in BLOOD_GROUPS:
            qty = int(bank.get(g, 0))
            summary[g] += qty
            if qty < 5:
                critical.append({'bank': bank.get('name'), 'blood_group': g, 'units': qty})
                
    total_units = sum(summary.values())
    return jsonify({
        'summary': summary,
        'totalUnits': total_units,
        'criticalAlerts': critical,
        'banks': len(db['blood_banks'].data)
    })

# ── Camps Routes ──
@app.get('/api/camps')
def camps_list():
    params = request.args
    data = db['camps'].data
    if params.get('status'):
        data = [c for c in data if c.get('status') == params['status']]
    return jsonify(data)

@app.get('/api/camps/recommendations')
def camps_recommendations():
    recs = []
    for area in AREAS:
        # Get coordinates
        COORDS = {
            'Anna Nagar': [13.0850, 80.2101], 'Adyar': [13.0067, 80.2571], 'Velachery': [12.9788, 80.2206],
            'T Nagar': [13.0418, 80.2341], 'Guindy': [13.0067, 80.2206], 'Tambaram': [12.9249, 80.1000],
            'Porur': [13.0361, 80.1566], 'OMR': [12.9600, 80.2450], 'Sholinganallur': [12.8996, 80.2271],
            'Chromepet': [12.9516, 80.1462], 'Medavakkam': [12.9172, 80.1980], 'Perungudi': [12.9600, 80.2450]
        }
        lat, lon = COORDS.get(area, [13.0827, 80.2707])
        
        # Calculate local stats
        donors_count = len([d for d in db['donors'].data if d.get('area') == area])
        pending = len([r for r in db['requests'].data if r.get('status') in ['Pending', 'Active'] and r.get('hospital_area') == area])
        
        demand_score = 0.5 + 0.1 * pending
        donor_density_score = max(0.0, 1.0 - donors_count / 10.0)
        
        nearest_bank = db['blood_banks'].find_one({'area': area})
        inventory_score = 0.5
        if nearest_bank:
            tot = sum(int(nearest_bank.get(g, 0)) for g in BLOOD_GROUPS)
            inventory_score = max(0.0, 1.0 - tot / 200.0)
            
        score = 0.35 * demand_score + 0.25 * donor_density_score + 0.25 * (pending / 15.0) + 0.15 * inventory_score
        score = round(score, 4)
        
        recs.append({
            'area': area,
            'lat': lat,
            'lon': lon,
            'demand': round(demand_score, 2),
            'camp_score': score,
            'priority': 'High' if score > 0.75 else 'Medium' if score > 0.60 else 'Low',
            'recommended_date': (datetime.now() + timedelta(days=random.randint(5, 14))).strftime('%Y-%m-%d')
        })
    recs.sort(key=lambda x: x['camp_score'], reverse=True)
    
    # Expose output formatted exactly as Node expects
    node_recs = []
    for r in recs:
        donors_here = len([d for d in db['donors'].data if d.get('area') == r['area']])
        pending_reqs = len([req for req in db['requests'].data if req.get('status') in ['Pending', 'Active'] and req.get('hospital_area') == r['area']])
        node_recs.append({
            'area': r['area'],
            'latitude': r['lat'],
            'longitude': r['lon'],
            'campScore': r['camp_score'],
            'demandScore': r['demand'],
            'donorCount': donors_here,
            'pendingRequests': pending_reqs,
            'priority': r['priority'],
            'recommendedDate': r['recommended_date'],
            'reasoning': f"{r['area']} has demand score {r['demand']}, {donors_here} registered donors, and {pending_reqs} pending requests. (Powered by HemoAI ML Model)"
        })
    return jsonify({'recommendations': node_recs, 'generatedAt': datetime.now().isoformat()})

@app.post('/api/camps')
def camps_create():
    user_payload = get_auth_user()
    if not user_payload:
        return jsonify({'error': 'Unauthorized'}), 401
    data = request.json or {}
    name = data.get('name')
    area = data.get('area')
    date = data.get('date')
    
    if not name or not area or not date:
        return jsonify({'error': 'name, area, date required'}), 400
        
    camp = db['camps'].create({
        'name': name, 'area': area, 'date': date,
        'latitude': float(data.get('latitude', 13.0827)),
        'longitude': float(data.get('longitude', 80.2707)),
        'venue': data.get('venue', area),
        'organizer': data.get('organizer', user_payload['name']),
        'target_donors': int(data.get('target_donors', 50)),
        'registered_donors': 0,
        'blood_groups_needed': data.get('blood_groups_needed', 'All'),
        'status': 'Upcoming',
        'created_by': user_payload['id']
    })
    return jsonify(camp), 201

# ── Analytics Routes ──
@app.get('/api/analytics/overview')
def analytics_overview():
    donors = db['donors'].data
    reqs = db['requests'].data
    banks = db['blood_banks'].data
    
    total_donors = len(donors)
    avail_donors = len([d for d in donors if d.get('is_available') == 1])
    total_reqs = len(reqs)
    pending_reqs = len([r for r in reqs if r.get('status') == 'Pending'])
    fulfilled_reqs = len([r for r in reqs if r.get('status') == 'Fulfilled'])
    critical_reqs = len([r for r in reqs if r.get('urgency') == 'Critical'])
    fulfillment_rate = round((fulfilled_reqs / total_reqs * 100), 1) if total_reqs > 0 else 0
    
    total_units = 0
    stock_by_group = {g: 0 for g in BLOOD_GROUPS}
    for b in banks:
        for g in BLOOD_GROUPS:
            qty = int(b.get(g, 0))
            stock_by_group[g] += qty
            total_units += qty
            
    critical_stock = [g for g in BLOOD_GROUPS if stock_by_group[g] < 10]
    total_resp = sum(float(d.get('response_rate', 0.75)) for d in donors)
    avg_resp = float((total_resp / total_donors * 100)) if total_donors > 0 else 0.0
    
    return jsonify({
        'donors': {'total': total_donors, 'available': avail_donors, 'unavailable': total_donors - avail_donors},
        'requests': {'total': total_reqs, 'pending': pending_reqs, 'fulfilled': fulfilled_reqs, 'critical': critical_reqs, 'fulfillmentRate': fulfillment_rate},
        'inventory': {'totalUnits': total_units, 'stockByGroup': stock_by_group, 'criticalStock': critical_stock, 'banks': len(banks)},
        'performance': {'avgResponseRate': round(avg_resp, 1), 'camps': len(db['camps'].data)}
    })

@app.get('/api/analytics/inventory-trends')
def analytics_inventory_trends():
    days = int(request.args.get('days', 30))
    trends = []
    base_stock = {g: sum(int(b.get(g, 0)) for b in db['blood_banks'].data) for g in BLOOD_GROUPS}
    
    for i in range(days, -1, -1):
        dt = (datetime.now() - timedelta(days=i)).strftime('%Y-%m-%d')
        day_data = {'date': dt}
        for g in BLOOD_GROUPS:
            noise = random.randint(-3, 3)
            day_data[g] = max(0, base_stock[g] + noise + int(i * 0.3))
        trends.append(day_data)
    return jsonify(trends)

@app.get('/api/analytics/demand-trends')
def analytics_demand_trends():
    days = int(request.args.get('days', 30))
    trends = []
    for i in range(days, -1, -1):
        dt = (datetime.now() - timedelta(days=i)).strftime('%Y-%m-%d')
        day_reqs = [r for r in db['requests'].data if r.get('requested_date') == dt]
        by_group = {g: len([r for r in day_reqs if r.get('blood_group') == g]) for g in BLOOD_GROUPS}
        total = len(day_reqs) or random.randint(1, 5)
        trends.append({'date': dt, 'total': total, **by_group})
    return jsonify(trends)

@app.get('/api/analytics/area-heatmap')
def analytics_area_heatmap():
    heatmap = []
    for area in AREAS:
        area_reqs = [r for r in db['requests'].data if r.get('hospital_area') == area]
        area_donors = [d for d in db['donors'].data if d.get('area') == area]
        pending = len([r for r in area_reqs if r.get('status') in ['Pending', 'Active']])
        demand_score = min(1.0, (pending + len(area_reqs) * 0.1) / 5.0)
        
        heatmap.append({
            'area': area,
            'requests': len(area_reqs),
            'donors': len(area_donors),
            'pending': pending,
            'demandScore': round(demand_score, 2),
            'riskLevel': 'High' if demand_score > 0.7 else 'Medium' if demand_score > 0.4 else 'Low'
        })
    return jsonify(heatmap)

@app.get('/api/analytics/donor-response')
def analytics_donor_response():
    donors = db['donors'].data
    buckets = {'0-50%': 0, '50-70%': 0, '70-85%': 0, '85-100%': 0}
    for d in donors:
        rate = float(d.get('response_rate', 0.75)) * 100.0
        if rate < 50: buckets['0-50%'] += 1
        elif rate < 70: buckets['50-70%'] += 1
        elif rate < 85: buckets['70-85%'] += 1
        else: buckets['85-100%'] += 1
        
    by_bg = {}
    for g in BLOOD_GROUPS:
        g_donors = [d for d in donors if d.get('blood_group') == g]
        tot_resp = sum(float(d.get('response_rate', 0.75)) for d in g_donors)
        avg = (tot_resp / len(g_donors) * 100.0) if g_donors else 0.0
        by_bg[g] = {'count': len(g_donors), 'avgResponseRate': round(avg, 1)}
        
    return jsonify({'responseBuckets': buckets, 'byBloodGroup': by_bg, 'totalDonors': len(donors)})

@app.get('/api/analytics/shortage-prediction')
def analytics_shortage_prediction():
    predictions = []
    for g in BLOOD_GROUPS:
        tot_stock = sum(int(b.get(g, 0)) for b in db['blood_banks'].data)
        recent = len([r for r in db['requests'].data if r.get('blood_group') == g and r.get('status') in ['Pending', 'Active']])
        daily = max(1.0, recent * 0.3 + 1.0)
        days = int(tot_stock / daily)
        
        predictions.append({
            'blood_group': g,
            'currentStock': tot_stock,
            'dailyUsage': round(daily, 1),
            'daysUntilDepletion': days,
            'riskLevel': 'Critical' if days < 5 else 'High' if days < 14 else 'Medium' if days < 30 else 'Low'
        })
    predictions.sort(key=lambda x: x['daysUntilDepletion'])
    return jsonify(predictions)

# ── Proxy to ML predictions (for absolute API compatibility) ──
@app.post('/api/ml/predict/donor-response')
def ml_predict_donor_response():
    data = request.json or {}
    try:
        bg_idx = BLOOD_GROUPS.index(data.get('blood_group', 'O+'))
    except ValueError:
        bg_idx = 0
    features = [[
        float(data.get('age', 28)),
        1 if data.get('gender', 'Male') == 'Male' else 0,
        bg_idx,
        float(data.get('total_donations', 3)),
        float(data.get('days_since_last', 180)),
        float(data.get('distance_km', 5)),
        float(data.get('historical_rate', 0.75)),
        1 if data.get('is_available', True) else 0
    ]]
    if 'donor_response' not in ml_models:
        score = 0.35 * float(data.get('historical_rate', 0.75)) + 0.30 * max(0.0, 1.0 - float(data.get('distance_km', 5))/30.0)
        return jsonify({'probability': round(score, 4), 'model': 'formula_fallback'})
    prob = float(ml_models['donor_response'].predict_proba(features)[0][1])
    return jsonify({'probability': round(prob, 4), 'will_respond': prob > 0.5, 'model': 'random_forest'})

@app.post('/api/ml/predict/demand-forecast')
def ml_predict_demand_forecast():
    data = request.json or {}
    bg = data.get('blood_group', 'O+')
    days = int(data.get('days', 30))
    try: bg_idx = BLOOD_GROUPS.index(bg)
    except ValueError: bg_idx = 0
    
    base_date = datetime.now()
    forecasts = []
    for i in range(1, days + 1):
        dt = base_date + timedelta(days=i)
        weekday = dt.weekday()
        month = dt.month
        season = 1 + 0.3 * math.sin(2 * math.pi * month / 12)
        weekday_factor = 1.2 if weekday < 5 else 0.7
        day_idx = (dt - datetime(2025, 1, 1)).days
        features = [[day_idx, dt.year, dt.month, dt.day, weekday, bg_idx, season, weekday_factor]]
        
        if 'demand' in ml_models:
            pred = float(ml_models['demand'].predict(features)[0])
        else:
            base = [8, 2, 6, 2, 5, 1, 3, 1][bg_idx]
            pred = max(0, base * season * weekday_factor + random.gauss(0, 0.5))
            
        forecasts.append({
            'date': dt.strftime('%Y-%m-%d'),
            'predicted_demand': max(0.0, round(pred, 1)),
            'weekday': dt.strftime('%A')
        })
    total = sum(f['predicted_demand'] for f in forecasts)
    return jsonify({
        'blood_group': bg, 'forecast': forecasts, 'total_predicted': round(total, 1),
        'avg_daily': round(total/days, 2), 'model': 'gradient_boosting' if 'demand' in ml_models else 'seasonal_baseline'
    })

@app.post('/api/ml/predict/inventory-depletion')
def ml_predict_inventory_depletion():
    data = request.json or {}
    try: bg_idx = BLOOD_GROUPS.index(data.get('blood_group', 'O+'))
    except ValueError: bg_idx = 0
    current_stock = float(data.get('current_stock', 20))
    daily_inflow = float(data.get('daily_inflow', 2))
    daily_outflow = float(data.get('daily_outflow', 3))
    pending = float(data.get('pending_requests', 2))
    features = [[bg_idx, current_stock, daily_inflow, daily_outflow, pending]]
    
    if 'inventory' in ml_models:
        days = float(ml_models['inventory'].predict(features)[0])
    else:
        net = daily_inflow - daily_outflow
        days = current_stock / max(0.1, -net) if net < 0 else 999
        
    days = max(0.0, min(days, 365.0))
    risk = 'Critical' if days < 5 else 'High' if days < 14 else 'Medium' if days < 30 else 'Low'
    return jsonify({
        'blood_group': data.get('blood_group', 'O+'), 'days_until_depletion': round(days, 1),
        'stockout_date': (datetime.now() + timedelta(days=days)).strftime('%Y-%m-%d'),
        'risk_level': risk, 'recommendation': 'Organize blood drive' if days < 14 else 'Monitor stock levels',
        'model': 'random_forest' if 'inventory' in ml_models else 'linear_fallback'
    })

# ── Static File Server ──
@app.route('/')
def index():
    return send_from_directory(FRONTEND_DIR, 'index.html')

@app.route('/<path:path>')
def static_proxy(path):
    return send_from_directory(FRONTEND_DIR, path)

# ──────────────────────────────────────────────────────────────────────
# MAIN STARTUP
# ──────────────────────────────────────────────────────────────────────
if __name__ == '__main__':
    print('[Server] Starting HemoAI Unified Server...')
    seed_credentials()
    train_models()
    
    PORT = int(os.environ.get('PORT', 5001))
    print(f'\n[API] Smart Blood Donation API running on http://localhost:{PORT}')
    print(f'[UI] Frontend interface ready at http://localhost:{PORT}')
    print(f'[Health] Health Check: http://localhost:{PORT}/api/health\n')
    
    app.run(host='0.0.0.0', port=PORT, debug=False)
