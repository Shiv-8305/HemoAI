const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const DATA_DIR = path.join(__dirname, '../data');
const LOCAL_DB_DIR = path.join(DATA_DIR, 'local_db');

// Ensure database directory exists
if (!fs.existsSync(LOCAL_DB_DIR)) {
  fs.mkdirSync(LOCAL_DB_DIR, { recursive: true });
}

// Helper: Parse CSV content
function parseCSV(filePath) {
  if (!fs.existsSync(filePath)) return [];
  const content = fs.readFileSync(filePath, 'utf8');
  const lines = content.split(/\r?\n/).filter(line => line.trim() !== '');
  if (lines.length === 0) return [];
  
  const headers = lines[0].split(',');
  const results = [];
  
  for (let i = 1; i < lines.length; i++) {
    const values = [];
    let currentVal = '';
    let inQuotes = false;
    
    // Custom split to handle commas inside quotes
    for (let char of lines[i]) {
      if (char === '"') {
        inQuotes = !inQuotes;
      } else if (char === ',' && !inQuotes) {
        values.push(currentVal.trim());
        currentVal = '';
      } else {
        currentVal += char;
      }
    }
    values.push(currentVal.trim());
    
    if (values.length >= headers.length) {
      const obj = {};
      headers.forEach((header, index) => {
        let val = values[index];
        // Clean quotes
        if (val && val.startsWith('"') && val.endsWith('"')) {
          val = val.substring(1, val.length - 1);
        }
        
        // Convert numbers
        if (!isNaN(val) && val !== '') {
          obj[header] = Number(val);
        } else {
          obj[header] = val;
        }
      });
      results.push(obj);
    }
  }
  return results;
}

// In-Memory Fallback Database Manager
class JSONDatabase {
  constructor(collectionName, csvFileName = null) {
    this.filePath = path.join(LOCAL_DB_DIR, `${collectionName}.json`);
    this.csvPath = csvFileName ? path.join(DATA_DIR, csvFileName) : null;
    this.data = [];
    this.load();
  }

  load() {
    if (fs.existsSync(this.filePath)) {
      try {
        const fileContent = fs.readFileSync(this.filePath, 'utf8');
        this.data = JSON.parse(fileContent);
      } catch (e) {
        console.error(`Error reading ${this.filePath}, resetting:`, e);
        this.data = [];
      }
    } else if (this.csvPath && fs.existsSync(this.csvPath)) {
      console.log(`Initializing ${this.filePath} from CSV ${this.csvPath}...`);
      this.data = parseCSV(this.csvPath);
      this.save();
    } else {
      this.data = [];
      this.save();
    }
  }

  save() {
    fs.writeFileSync(this.filePath, JSON.stringify(this.data, null, 2), 'utf8');
  }

  find(query = {}) {
    return this.data.filter(item => {
      for (let key in query) {
        if (item[key] !== query[key]) return false;
      }
      return true;
    });
  }

  findOne(query = {}) {
    return this.data.find(item => {
      for (let key in query) {
        if (item[key] !== query[key]) return false;
      }
      return true;
    });
  }

  findById(id, idKey = '_id') {
    return this.data.find(item => item[idKey] === id);
  }

  create(doc) {
    const newDoc = {
      _id: uuidv4(),
      createdAt: new Date().toISOString(),
      ...doc
    };
    this.data.push(newDoc);
    this.save();
    return newDoc;
  }

  update(id, updates, idKey = '_id') {
    const index = this.data.findIndex(item => item[idKey] === id);
    if (index === -1) return null;
    
    this.data[index] = {
      ...this.data[index],
      ...updates,
      updatedAt: new Date().toISOString()
    };
    this.save();
    return this.data[index];
  }

  delete(id, idKey = '_id') {
    const index = this.data.findIndex(item => item[idKey] === id);
    if (index === -1) return false;
    this.data.splice(index, 1);
    this.save();
    return true;
  }
}

// Initialize tables
const Donors = new JSONDatabase('donors', 'donors.csv');
const Requests = new JSONDatabase('requests', 'requests.csv');
const BloodBanks = new JSONDatabase('blood_banks', 'blood_banks.csv');
const Users = new JSONDatabase('users');  // Credentials mapping
const Camps = new JSONDatabase('camps');  // Camps drives

// Check if blood banks stock fields are nested or flat.
// CSV format has flat columns B001, B002, and blood groups O+, O-, A+, etc.
// Let's standardise the stock formatting.
// CSV output has: bank_id, name, latitude, longitude, contact, O+, O-, A+, A-, B+, B-, AB+, AB-, Bombay (Oh), Rh_null
// Let's load blood banks. If they are in flat format, let's keep it, or make it easy to read/write.

module.exports = {
  db: {
    donors: Donors,
    requests: Requests,
    bloodBanks: BloodBanks,
    users: Users,
    camps: Camps
  },
  isFallback: true
};
