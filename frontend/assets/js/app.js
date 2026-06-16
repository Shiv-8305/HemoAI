// ─── App State & Router ───────────────────────────────────────────────
let currentPage = 'overview';
window.currentUser = null;

// Role-based navigation config
const NAV_CONFIG = {
  donor: [
    { id: 'overview',   label: 'Dashboard',     icon: '📊' },
    { id: 'requests',   label: 'Blood Requests', icon: '🩸' },
    { id: 'map',        label: 'Live Map',       icon: '🗺️' },
    { id: 'myprofile',  label: 'My Profile',     icon: '👤' }
  ],
  hospital: [
    { id: 'overview',   label: 'Dashboard',     icon: '📊' },
    { id: 'requests',   label: 'Blood Requests', icon: '🩸' },
    { id: 'donors',     label: 'Find Donors',    icon: '🔍' },
    { id: 'inventory',  label: 'Inventory',      icon: '🏦' },
    { id: 'map',        label: 'Live Map',       icon: '🗺️' },
    { id: 'analytics',  label: 'Analytics',      icon: '📈' }
  ],
  bloodbank: [
    { id: 'overview',   label: 'Dashboard',     icon: '📊' },
    { id: 'inventory',  label: 'Inventory',      icon: '🏦' },
    { id: 'requests',   label: 'Blood Requests', icon: '🩸' },
    { id: 'donors',     label: 'Donors',         icon: '🔍' },
    { id: 'camps',      label: 'Donation Camps', icon: '⛺' },
    { id: 'analytics',  label: 'Analytics',      icon: '📈' },
    { id: 'map',        label: 'Live Map',       icon: '🗺️' }
  ],
  admin: [
    { id: 'overview',   label: 'Dashboard',     icon: '📊' },
    { id: 'donors',     label: 'Donors',         icon: '🔍' },
    { id: 'requests',   label: 'Blood Requests', icon: '🩸' },
    { id: 'inventory',  label: 'Inventory',      icon: '🏦' },
    { id: 'camps',      label: 'Donation Camps', icon: '⛺' },
    { id: 'analytics',  label: 'Analytics',      icon: '📈' },
    { id: 'map',        label: 'Live Map',       icon: '🗺️' },
    { id: 'admin',      label: 'System Admin',   icon: '⚙️' }
  ]
};

const PAGE_TITLES = {
  overview:  ['Dashboard', 'Real-time blood platform overview'],
  donors:    ['Donor Directory', 'AI-ranked eligible donors'],
  requests:  ['Blood Requests', 'Manage emergency blood requests'],
  inventory: ['Inventory Management', 'City-wide blood stock levels'],
  map:       ['Live Map', 'Real-time donor & blood bank locations'],
  analytics: ['Analytics', 'Demand forecasting & shortage prediction'],
  camps:     ['Donation Camps', 'AI-recommended camp locations'],
  admin:     ['System Administration', 'Platform settings & health'],
  myprofile: ['My Profile', 'Your donor profile & history']
};

// ─── Router ──────────────────────────────────────────────────────────
window.navigateTo = function(pageId) {
  currentPage = pageId;
  // Update sidebar active state
  document.querySelectorAll('.nav-item').forEach(el => {
    el.classList.toggle('active', el.dataset.page === pageId);
  });
  // Update topbar
  const [title, sub] = PAGE_TITLES[pageId] || [pageId, ''];
  document.getElementById('page-title').textContent = title;
  document.getElementById('page-sub').textContent = sub;
  // Render page
  if (Pages[pageId]) Pages[pageId]();
  else document.getElementById('page-container').innerHTML = `<div class="glass-card p-12 text-center text-slate-400">Page "${pageId}" coming soon.</div>`;
};

// ─── Auth ─────────────────────────────────────────────────────────────
window.showAuth = function(tab) {
  switchAuthTab(tab);
  openModal('auth-modal');
};

window.switchAuthTab = function(tab) {
  document.getElementById('login-form').classList.toggle('hidden', tab !== 'login');
  document.getElementById('register-form').classList.toggle('hidden', tab !== 'register');
  document.getElementById('tab-login').classList.toggle('active', tab === 'login');
  document.getElementById('tab-register').classList.toggle('active', tab === 'register');
};

document.getElementById('reg-role').addEventListener('change', function() {
  document.getElementById('donor-extra-fields').style.display = this.value === 'donor' ? 'block' : 'none';
});

window.doLogin = async function() {
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const errEl = document.getElementById('login-error');
  errEl.classList.add('hidden');
  try {
    const res = await API.login(email, password);
    authToken = res.token;
    localStorage.setItem('hemo_token', res.token);
    // Fetch full profile
    const me = await API.me();
    window.currentUser = me;
    closeModal('auth-modal');
    initDashboard(me);
  } catch(e) {
    errEl.textContent = e.message;
    errEl.classList.remove('hidden');
  }
};

window.doRegister = async function() {
  const name = document.getElementById('reg-name').value.trim();
  const email = document.getElementById('reg-email').value.trim();
  const password = document.getElementById('reg-password').value;
  const role = document.getElementById('reg-role').value;
  const blood_group = document.getElementById('reg-blood').value;
  const phone = document.getElementById('reg-phone').value;
  const area = document.getElementById('reg-area').value;
  const errEl = document.getElementById('reg-error');
  errEl.classList.add('hidden');
  try {
    const res = await API.register({ name, email, password, role, blood_group, phone, area });
    authToken = res.token;
    localStorage.setItem('hemo_token', res.token);
    const me = await API.me();
    window.currentUser = me;
    closeModal('auth-modal');
    initDashboard(me);
  } catch(e) {
    errEl.textContent = e.message;
    errEl.classList.remove('hidden');
  }
};

window.doLogout = function() {
  authToken = null;
  localStorage.removeItem('hemo_token');
  window.currentUser = null;
  document.getElementById('dashboard-shell').classList.add('hidden');
  document.getElementById('landing-page').style.display = 'flex';
};

// ─── Dashboard Init ───────────────────────────────────────────────────
function initDashboard(user) {
  document.getElementById('landing-page').style.display = 'none';
  document.getElementById('dashboard-shell').classList.remove('hidden');

  // User info
  document.getElementById('user-name').textContent = user.name;
  document.getElementById('user-role').textContent = user.role;

  // Blood group badge for donors
  if (user.donorProfile?.blood_group) {
    const el = document.getElementById('topbar-blood-group');
    el.textContent = user.donorProfile.blood_group;
    el.classList.remove('hidden');
  }

  // Build sidebar nav
  const nav = document.getElementById('sidebar-nav');
  const items = NAV_CONFIG[user.role] || NAV_CONFIG.donor;
  nav.innerHTML = items.map(item => `
    <div class="nav-item flex items-center gap-3 px-4 py-3 rounded-xl text-slate-400 hover:text-white hover:bg-white/5 ${item.id === 'overview' ? 'active text-white bg-white/5 border-l-2 border-blood-500' : ''}"
         data-page="${item.id}" onclick="navigateTo('${item.id}')">
      <span class="text-lg">${item.icon}</span>
      <span class="font-medium">${item.label}</span>
    </div>`).join('');

  // Load default page
  navigateTo('overview');

  // Check for critical requests
  checkEmergencies();
}

async function checkEmergencies() {
  try {
    const requests = await API.getRequests({ urgency: 'Critical', status: 'Pending' });
    if (requests.length > 0) {
      document.getElementById('emergency-indicator').classList.remove('hidden');
    }
  } catch(e) {}
}

// ─── Modal helpers ────────────────────────────────────────────────────
window.openModal = function(id) { document.getElementById(id).classList.add('open'); };
window.closeModal = function(id) { document.getElementById(id).classList.remove('open'); };

// Close modals on backdrop click
document.querySelectorAll('.modal').forEach(m => {
  m.addEventListener('click', e => { if (e.target === m) m.classList.remove('open'); });
});

// ─── Blood Request Submit ─────────────────────────────────────────────
window.submitRequest = async function() {
  const errEl = document.getElementById('req-error');
  errEl.classList.add('hidden');
  try {
    await API.createRequest({
      patient_name: document.getElementById('req-patient').value,
      blood_group: document.getElementById('req-blood').value,
      units_needed: document.getElementById('req-units').value,
      hospital_name: document.getElementById('req-hospital').value,
      urgency: document.getElementById('req-urgency').value,
      required_by: document.getElementById('req-date').value,
      reason: document.getElementById('req-reason').value,
      contact: document.getElementById('req-contact').value,
      latitude: 13.0827, longitude: 80.2707
    });
    closeModal('request-modal');
    if (currentPage === 'requests') Pages.requests();
    if (currentPage === 'overview') Pages.overview();
  } catch(e) {
    errEl.textContent = e.message;
    errEl.classList.remove('hidden');
  }
};

// ─── Auto-login on page reload ────────────────────────────────────────
async function autoLogin() {
  if (!authToken) return;
  try {
    const me = await API.me();
    window.currentUser = me;
    initDashboard(me);
  } catch(e) {
    localStorage.removeItem('hemo_token');
    authToken = null;
  }
}

// ─── Load hero stats ──────────────────────────────────────────────────
async function loadHeroStats() {
  try {
    const overview = await API.getOverview();
    document.getElementById('hero-donors').textContent = overview.donors.total + '+';
    document.getElementById('hero-banks').textContent = overview.inventory.banks;
    document.getElementById('hero-requests').textContent = overview.requests.fulfilled + '+';
  } catch(e) {}
}

// ─── Init ─────────────────────────────────────────────────────────────
window.addEventListener('DOMContentLoaded', () => {
  lucide.createIcons();
  loadHeroStats();
  autoLogin();
});
