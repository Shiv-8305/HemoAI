// ─── Page Renderers ──────────────────────────────────────────────────
const Pages = {};

// ── Overview / Home ─────────────────────────────────────────────────
Pages.overview = async function() {
  const container = document.getElementById('page-container');
  container.innerHTML = `<div class="animate-in"><div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 mb-8" id="kpi-grid">
    ${['Donors','Requests','Blood Units','Fulfillment'].map(n=>`<div class="stat-card"><div class="text-slate-400 text-sm mb-1">${n}</div><div class="text-3xl font-black text-white skeleton-block">—</div></div>`).join('')}
  </div>
  <div class="grid grid-cols-1 xl:grid-cols-3 gap-6">
    <div class="xl:col-span-2 glass-card p-6">
      <div class="flex items-center justify-between mb-4"><h3 class="font-bold text-white">Blood Inventory Overview</h3><span class="text-slate-500 text-sm">City-wide stock</span></div>
      <canvas id="inventoryChart" height="120"></canvas>
    </div>
    <div class="glass-card p-6">
      <div class="flex items-center justify-between mb-4"><h3 class="font-bold text-white">Shortage Risk</h3><span class="badge badge-critical text-xs">Live</span></div>
      <div id="shortage-list" class="space-y-3"></div>
    </div>
  </div>
  <div class="grid grid-cols-1 xl:grid-cols-2 gap-6 mt-6">
    <div class="glass-card p-6">
      <div class="flex items-center justify-between mb-4"><h3 class="font-bold text-white">Recent Blood Requests</h3>
        <button onclick="openModal('request-modal')" class="btn-primary text-xs px-4 py-2">+ New Request</button></div>
      <div id="recent-requests"></div>
    </div>
    <div class="glass-card p-6">
      <div class="flex items-center justify-between mb-4"><h3 class="font-bold text-white">Demand by Area</h3></div>
      <canvas id="areaChart" height="160"></canvas>
    </div>
  </div></div>`;

  try {
    const [overview, shortage, requests, heatmap, trends] = await Promise.all([
      API.getOverview(), API.getShortagePrediction(), API.getRequests(), API.getAreaHeatmap(), API.getInventoryTrends(7)
    ]);

    // KPIs
    const kpis = document.getElementById('kpi-grid');
    kpis.innerHTML = `
      <div class="stat-card"><div class="text-slate-400 text-sm mb-1">Total Donors</div><div class="text-3xl font-black text-white">${overview.donors.total}</div><div class="text-green-400 text-xs mt-1">✓ ${overview.donors.available} available</div></div>
      <div class="stat-card"><div class="text-slate-400 text-sm mb-1">Blood Requests</div><div class="text-3xl font-black text-white">${overview.requests.total}</div><div class="text-orange-400 text-xs mt-1">⚡ ${overview.requests.critical} critical</div></div>
      <div class="stat-card"><div class="text-slate-400 text-sm mb-1">Total Blood Units</div><div class="text-3xl font-black text-white">${overview.inventory.totalUnits}</div><div class="text-slate-400 text-xs mt-1">Across ${overview.inventory.banks} banks</div></div>
      <div class="stat-card"><div class="text-slate-400 text-sm mb-1">Fulfillment Rate</div><div class="text-3xl font-black text-white">${overview.requests.fulfillmentRate}%</div><div class="text-blue-400 text-xs mt-1">↑ ${overview.requests.fulfilled} fulfilled</div></div>`;

    // Inventory chart
    const bg = ['O+','O-','A+','A-','B+','B-','AB+','AB-'];
    new Chart(document.getElementById('inventoryChart'), {
      type: 'bar',
      data: {
        labels: bg,
        datasets: [{ label: 'Units Available', data: bg.map(g => overview.inventory.stockByGroup[g] || 0),
          backgroundColor: bg.map(g => overview.inventory.criticalStock.includes(g) ? 'rgba(225,29,72,0.7)' : 'rgba(251,146,60,0.6)'),
          borderRadius: 8, borderSkipped: false }]
      },
      options: { responsive: true, plugins: { legend: { display: false } }, scales: {
        x: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8' } },
        y: { grid: { color: 'rgba(255,255,255,0.05)' }, ticks: { color: '#94a3b8' } }
      }}
    });

    // Shortage list
    const shortageEl = document.getElementById('shortage-list');
    shortageEl.innerHTML = shortage.slice(0,6).map(s => `
      <div class="flex items-center justify-between py-2 border-b border-white/5">
        <div class="flex items-center gap-3"><span class="font-bold text-white w-8">${s.blood_group}</span><div class="score-bar w-24"><div class="score-fill" style="width:${Math.min(100, s.currentStock)}%"></div></div></div>
        <div class="flex items-center gap-2"><span class="text-slate-400 text-xs">${s.currentStock}u</span><span class="badge badge-${s.riskLevel.toLowerCase()}">${s.riskLevel}</span></div>
      </div>`).join('');

    // Recent requests
    const reqEl = document.getElementById('recent-requests');
    reqEl.innerHTML = `<div class="overflow-x-auto"><table>
      <thead><tr><th>Patient</th><th>Blood</th><th>Hospital</th><th>Urgency</th><th>Status</th></tr></thead>
      <tbody>${requests.slice(0,5).map(r => `
        <tr>
          <td class="font-medium text-white">${r.patient_name}</td>
          <td><span class="font-bold text-blood-400">${r.blood_group}</span> <span class="text-slate-500 text-xs">×${r.units_needed}</span></td>
          <td class="text-slate-400 text-sm">${r.hospital_name}</td>
          <td><span class="badge badge-${r.urgency.toLowerCase()}">${r.urgency}</span></td>
          <td><span class="badge badge-${r.status.toLowerCase()}">${r.status}</span></td>
        </tr>`).join('')}
      </tbody></table></div>`;

    // Area chart
    new Chart(document.getElementById('areaChart'), {
      type: 'doughnut',
      data: {
        labels: heatmap.map(a => a.area),
        datasets: [{ data: heatmap.map(a => a.requests || 1),
          backgroundColor: ['#e11d48','#fb7185','#fb923c','#fbbf24','#4ade80','#60a5fa','#a78bfa','#f472b6','#34d399','#f87171','#818cf8','#2dd4bf'],
          borderWidth: 0, hoverOffset: 8 }]
      },
      options: { responsive: true, plugins: { legend: { position: 'bottom', labels: { color: '#94a3b8', font: { size: 11 }, padding: 12 } } }, cutout: '65%' }
    });
  } catch(e) {
    container.innerHTML += `<div class="glass-card p-6 text-center text-orange-400 mt-4">⚠️ Backend not connected. Start the server: <code class="bg-white/10 px-2 py-1 rounded text-white">node backend/server.js</code></div>`;
  }
};

// ── Donors Page ──────────────────────────────────────────────────────
Pages.donors = async function() {
  const container = document.getElementById('page-container');
  container.innerHTML = `<div class="animate-in">
    <div class="flex gap-3 mb-6 flex-wrap">
      <select id="filter-blood" class="input-field w-auto" onchange="Pages.donors()">
        <option value="">All Blood Groups</option>
        ${['O+','O-','A+','A-','B+','B-','AB+','AB-'].map(g=>`<option>${g}</option>`).join('')}
      </select>
      <select id="filter-area" class="input-field w-auto" onchange="Pages.donors()">
        <option value="">All Areas</option>
        ${['Anna Nagar','Adyar','Velachery','T Nagar','Guindy','Tambaram','Porur','OMR','Sholinganallur','Chromepet','Medavakkam','Perungudi'].map(a=>`<option>${a}</option>`).join('')}
      </select>
      <select id="filter-avail" class="input-field w-auto" onchange="Pages.donors()">
        <option value="">Any Availability</option>
        <option value="1">Available</option>
        <option value="0">Unavailable</option>
      </select>
    </div>
    <div class="glass-card p-6">
      <div id="donors-table">Loading donors...</div>
    </div></div>`;
  try {
    const params = {};
    const bg = document.getElementById('filter-blood')?.value; if (bg) params.blood_group = bg;
    const area = document.getElementById('filter-area')?.value; if (area) params.area = area;
    const avail = document.getElementById('filter-avail')?.value; if (avail !== undefined && avail !== '') params.is_available = avail;
    const donors = await API.getDonors(params);
    document.getElementById('donors-table').innerHTML = `
      <div class="flex items-center justify-between mb-4"><span class="text-slate-400">${donors.length} donors found</span></div>
      <div class="overflow-x-auto"><table>
        <thead><tr><th>Name</th><th>Blood</th><th>Area</th><th>Donations</th><th>Response Rate</th><th>Availability</th><th>Score</th></tr></thead>
        <tbody>${donors.map(d => {
          const score = (0.35*(parseFloat(d.response_rate)||0.7) + 0.30*0.8 + 0.20*(parseFloat(d.response_rate)||0.7) + 0.15*(d.is_available==1?1:0)).toFixed(2);
          return `<tr onclick="showDonorModal(${JSON.stringify(d).replace(/"/g,'&quot;')})" style="cursor:pointer">
            <td class="font-medium text-white">${d.name}</td>
            <td><span class="font-bold text-blood-400">${d.blood_group}</span></td>
            <td class="text-slate-400">${d.area}</td>
            <td class="text-center">${d.total_donations||0}</td>
            <td><div class="flex items-center gap-2"><div class="score-bar w-16"><div class="score-fill" style="width:${(parseFloat(d.response_rate)||0.7)*100}%"></div></div><span class="text-xs text-slate-400">${((parseFloat(d.response_rate)||0.7)*100).toFixed(0)}%</span></div></td>
            <td><span class="badge badge-${d.is_available==1?'fulfilled':'high'}">${d.is_available==1?'Available':'Unavailable'}</span></td>
            <td class="font-bold text-orange-400">${score}</td>
          </tr>`;}).join('')}
        </tbody></table></div>`;
  } catch(e) { document.getElementById('donors-table').innerHTML = `<p class="text-red-400">Error: ${e.message}</p>`; }
};

// ── Requests Page ────────────────────────────────────────────────────
Pages.requests = async function() {
  const container = document.getElementById('page-container');
  container.innerHTML = `<div class="animate-in">
    <div class="flex justify-between items-center mb-6 flex-wrap gap-3">
      <div class="flex gap-3 flex-wrap">
        <select id="req-filter-status" class="input-field w-auto" onchange="Pages.requests()"><option value="">All Status</option><option>Pending</option><option>Active</option><option>Fulfilled</option></select>
        <select id="req-filter-urgency" class="input-field w-auto" onchange="Pages.requests()"><option value="">All Urgency</option><option>Critical</option><option>High</option><option>Medium</option></select>
      </div>
      <button onclick="openModal('request-modal')" class="btn-primary">+ New Request</button>
    </div>
    <div class="glass-card p-6" id="requests-content">Loading...</div></div>`;
  try {
    const params = {};
    const s = document.getElementById('req-filter-status')?.value; if (s) params.status = s;
    const u = document.getElementById('req-filter-urgency')?.value; if (u) params.urgency = u;
    const reqs = await API.getRequests(params);
    document.getElementById('requests-content').innerHTML = `
      <div class="overflow-x-auto"><table>
        <thead><tr><th>Patient</th><th>Blood</th><th>Units</th><th>Hospital</th><th>Urgency</th><th>Status</th><th>Date</th><th>Action</th></tr></thead>
        <tbody>${reqs.map(r=>`
          <tr>
            <td class="font-medium text-white">${r.patient_name}</td>
            <td><span class="font-bold text-blood-400">${r.blood_group}</span></td>
            <td class="text-center font-bold">${r.units_needed}</td>
            <td class="text-slate-400 text-sm">${r.hospital_name}<br><span class="text-xs text-slate-600">${r.hospital_area}</span></td>
            <td><span class="badge badge-${r.urgency.toLowerCase()}">${r.urgency}</span></td>
            <td><span class="badge badge-${r.status.toLowerCase()}">${r.status}</span></td>
            <td class="text-slate-500 text-xs">${r.requested_date||''}</td>
            <td><button onclick="matchDonors('${r._id||r.request_id}')" class="btn-secondary text-xs px-3 py-1.5">🤖 Match</button></td>
          </tr>`).join('')}
        </tbody></table></div>`;
  } catch(e) { document.getElementById('requests-content').innerHTML = `<p class="text-red-400">Error: ${e.message}</p>`; }
};

// ── AI Match Result ──────────────────────────────────────────────────
window.matchDonors = async function(requestId) {
  const modal = document.getElementById('donor-modal');
  const content = document.getElementById('donor-modal-content');
  content.innerHTML = `<p class="text-slate-400 text-center py-8">🤖 AI Ranking donors...</p>`;
  openModal('donor-modal');
  try {
    const result = await API.matchDonors(requestId);
    const { request, matchedDonors } = result;
    content.innerHTML = `
      <div class="glass-card p-4 mb-4">
        <div class="flex gap-4 flex-wrap">
          <div><span class="text-slate-400 text-xs">Patient</span><div class="font-bold text-white">${request.patient_name}</div></div>
          <div><span class="text-slate-400 text-xs">Blood Group</span><div class="font-bold text-blood-400">${request.blood_group}</div></div>
          <div><span class="text-slate-400 text-xs">Units</span><div class="font-bold text-white">${request.units_needed}</div></div>
          <div><span class="text-slate-400 text-xs">Urgency</span><div><span class="badge badge-${request.urgency?.toLowerCase()}">${request.urgency}</span></div></div>
        </div>
      </div>
      <h4 class="font-bold text-white mb-3">Top ${matchedDonors.length} AI-Ranked Donors</h4>
      <div class="space-y-3 max-h-96 overflow-y-auto">
        ${matchedDonors.map((d,i)=>`
          <div class="glass-card p-4">
            <div class="flex items-center justify-between mb-2">
              <div class="flex items-center gap-3">
                <div class="w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${i===0?'bg-yellow-500 text-black':'bg-white/10 text-white'}">${i+1}</div>
                <div><div class="font-semibold text-white">${d.name}</div><div class="text-xs text-slate-400">${d.area} · ${d.blood_group} · ${d.distanceKm} km away</div></div>
              </div>
              <div class="text-right"><div class="text-xl font-black text-orange-400">${(d.score*100).toFixed(1)}</div><div class="text-xs text-slate-500">AI Score</div></div>
            </div>
            <div class="score-bar mb-2"><div class="score-fill" style="width:${d.score*100}%"></div></div>
            <div class="grid grid-cols-3 gap-2 text-xs text-slate-400">
              <div>Response: <span class="text-white">${(d.matchExplanation.responseProbability*100).toFixed(0)}%</span></div>
              <div>Distance: <span class="text-white">${d.distanceKm}km</span></div>
              <div>Status: <span class="${d.matchExplanation.availability?'text-green-400':'text-red-400'}">${d.matchExplanation.availability?'Available':'Busy'}</span></div>
            </div>
            <div class="mt-2"><a href="tel:${d.phone}" class="btn-primary text-xs px-3 py-1.5">📞 ${d.phone}</a></div>
          </div>`).join('')}
      </div>`;
  } catch(e) { content.innerHTML = `<p class="text-red-400">Error: ${e.message}</p>`; }
};

// ── Inventory Page ───────────────────────────────────────────────────
Pages.inventory = async function() {
  const container = document.getElementById('page-container');
  container.innerHTML = `<div class="animate-in">
    <div class="grid grid-cols-1 xl:grid-cols-3 gap-6 mb-6">
      <div class="xl:col-span-2 glass-card p-6"><h3 class="font-bold text-white mb-4">City-Wide Stock Summary</h3><canvas id="stockChart" height="100"></canvas></div>
      <div class="glass-card p-6"><h3 class="font-bold text-white mb-4">Critical Alerts</h3><div id="critical-alerts" class="space-y-2"></div></div>
    </div>
    <div class="glass-card p-6"><h3 class="font-bold text-white mb-4">Blood Bank Inventory</h3><div id="bank-list"></div></div></div>`;
  try {
    const [banks, summary] = await Promise.all([API.getInventory(), API.getInventorySummary()]);
    const bg = ['O+','O-','A+','A-','B+','B-','AB+','AB-'];
    new Chart(document.getElementById('stockChart'), {
      type: 'bar', data: {
        labels: bg,
        datasets: [{ label: 'Units', data: bg.map(g=>summary.summary[g]||0),
          backgroundColor: bg.map(g=>(summary.summary[g]||0)<10?'rgba(225,29,72,0.8)':'rgba(251,146,60,0.6)'),
          borderRadius: 8, borderSkipped: false }]
      },
      options: { responsive:true, plugins:{legend:{display:false}}, scales:{x:{grid:{color:'rgba(255,255,255,0.05)'},ticks:{color:'#94a3b8'}},y:{grid:{color:'rgba(255,255,255,0.05)'},ticks:{color:'#94a3b8'}}}}
    });
    document.getElementById('critical-alerts').innerHTML = summary.criticalAlerts.slice(0,8).map(a=>`
      <div class="flex items-center justify-between py-2 border-b border-white/5">
        <div class="text-sm text-slate-400">${a.bank.split(' ').slice(0,2).join(' ')}</div>
        <div class="flex items-center gap-2"><span class="font-bold text-blood-400">${a.blood_group}</span><span class="badge badge-critical">${a.units} u</span></div>
      </div>`).join('') || '<p class="text-green-400 text-sm">No critical alerts 🎉</p>';
    document.getElementById('bank-list').innerHTML = `<div class="overflow-x-auto"><table>
      <thead><tr><th>Blood Bank</th><th>Area</th>${bg.map(g=>`<th class="text-center">${g}</th>`).join('')}<th>Status</th></tr></thead>
      <tbody>${banks.map(b=>`<tr>
        <td class="font-medium text-white">${b.name}</td>
        <td class="text-slate-400 text-sm">${b.area}</td>
        ${bg.map(g=>`<td class="text-center text-sm ${(b.stock[g]||0)<5?'text-blood-400 font-bold':'text-slate-300'}">${b.stock[g]||0}</td>`).join('')}
        <td><span class="badge badge-${b.status==='Normal'?'fulfilled':b.status==='Low'?'high':'critical'}">${b.status}</span></td>
      </tr>`).join('')}</tbody></table></div>`;
  } catch(e) { container.innerHTML = `<div class="glass-card p-6 text-red-400">Error: ${e.message}</div>`; }
};

// ── Map Page ─────────────────────────────────────────────────────────
Pages.map = async function() {
  const container = document.getElementById('page-container');
  container.innerHTML = `<div class="animate-in">
    <div class="flex gap-3 mb-4 flex-wrap">
      <button onclick="mapFilter('all')" class="tab-btn active" id="map-btn-all">All Layers</button>
      <button onclick="mapFilter('donors')" class="tab-btn" id="map-btn-donors">🩸 Donors</button>
      <button onclick="mapFilter('banks')" class="tab-btn" id="map-btn-banks">🏥 Blood Banks</button>
      <button onclick="mapFilter('requests')" class="tab-btn" id="map-btn-requests">⚡ Requests</button>
    </div>
    <div class="glass-card p-2"><div id="map"></div></div>
    <div class="grid grid-cols-3 gap-3 mt-4">
      <div class="glass-card p-3 text-center text-sm"><span class="inline-block w-3 h-3 rounded-full bg-blood-500 mr-2"></span>Donors</div>
      <div class="glass-card p-3 text-center text-sm"><span class="inline-block w-3 h-3 rounded-full bg-blue-500 mr-2"></span>Blood Banks</div>
      <div class="glass-card p-3 text-center text-sm"><span class="inline-block w-3 h-3 rounded-full bg-orange-500 mr-2"></span>Requests</div>
    </div></div>`;

  await new Promise(r => setTimeout(r, 100));
  const map = L.map('map').setView([13.0827, 80.2707], 11);
  L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', { attribution: '© OpenStreetMap © CARTO', maxZoom: 19 }).addTo(map);

  window._mapLayers = { donors: [], banks: [], requests: [] };
  window._map = map;

  try {
    const [donors, banks, reqs] = await Promise.all([API.getDonors(), API.getInventory(), API.getRequests()]);

    donors.forEach(d => {
      if (!d.latitude || !d.longitude) return;
      const m = L.circleMarker([d.latitude, d.longitude], { radius: 8, fillColor: d.is_available==1?'#e11d48':'#475569', color: '#fff', weight: 1.5, fillOpacity: 0.85 })
        .addTo(map).bindPopup(`<b style="color:#f43f5e">${d.name}</b><br>🩸 ${d.blood_group} · ${d.area}<br>📞 ${d.phone||'N/A'}<br>${d.is_available==1?'✅ Available':'❌ Unavailable'}<br>Donations: ${d.total_donations||0}`);
      window._mapLayers.donors.push(m);
    });
    banks.forEach(b => {
      const m = L.circleMarker([b.latitude, b.longitude], { radius: 12, fillColor: '#3b82f6', color: '#fff', weight: 2, fillOpacity: 0.9 })
        .addTo(map).bindPopup(`<b style="color:#60a5fa">${b.name}</b><br>📍 ${b.area}<br>📞 ${b.contact}<br>Status: <b>${b.status}</b><br>Total: ${b.totalUnits} units`);
      window._mapLayers.banks.push(m);
    });
    reqs.filter(r=>r.status==='Pending'||r.status==='Active').forEach(r => {
      const m = L.circleMarker([r.latitude, r.longitude], { radius: 10, fillColor: r.urgency==='Critical'?'#f59e0b':'#fb923c', color: '#fff', weight: 1.5, fillOpacity: 0.9 })
        .addTo(map).bindPopup(`<b style="color:#fbbf24">🚨 ${r.patient_name}</b><br>Blood: <b>${r.blood_group}</b> ×${r.units_needed}<br>${r.hospital_name}<br><span style="color:#fb7185">${r.urgency}</span> · ${r.status}`);
      window._mapLayers.requests.push(m);
    });
  } catch(e) { console.error('Map data error:', e); }
};

window.mapFilter = function(type) {
  document.querySelectorAll('[id^="map-btn-"]').forEach(b => b.classList.remove('active'));
  document.getElementById('map-btn-' + type).classList.add('active');
  if (!window._mapLayers) return;
  const show = (layers) => layers.forEach(l => window._map.addLayer(l));
  const hide = (layers) => layers.forEach(l => window._map.removeLayer(l));
  if (type === 'all') { show(window._mapLayers.donors); show(window._mapLayers.banks); show(window._mapLayers.requests); }
  else if (type === 'donors') { show(window._mapLayers.donors); hide(window._mapLayers.banks); hide(window._mapLayers.requests); }
  else if (type === 'banks') { hide(window._mapLayers.donors); show(window._mapLayers.banks); hide(window._mapLayers.requests); }
  else if (type === 'requests') { hide(window._mapLayers.donors); hide(window._mapLayers.banks); show(window._mapLayers.requests); }
};

// ── Analytics Page ───────────────────────────────────────────────────
Pages.analytics = async function() {
  const container = document.getElementById('page-container');
  container.innerHTML = `<div class="animate-in">
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
      <div class="glass-card p-6"><h3 class="font-bold text-white mb-4">30-Day Demand Trends</h3><canvas id="demandChart" height="140"></canvas></div>
      <div class="glass-card p-6"><h3 class="font-bold text-white mb-4">Donor Response Distribution</h3><canvas id="responseChart" height="140"></canvas></div>
    </div>
    <div class="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
      <div class="glass-card p-6"><h3 class="font-bold text-white mb-4">Inventory Depletion Forecast</h3><div id="depletion-table"></div></div>
      <div class="glass-card p-6"><h3 class="font-bold text-white mb-4">Demand Heatmap by Area</h3><div id="heatmap-list" class="space-y-2"></div></div>
    </div></div>`;
  try {
    const [demand, response, shortage, heatmap] = await Promise.all([
      API.getDemandTrends(30), API.getDonorResponse(), API.getShortagePrediction(), API.getAreaHeatmap()
    ]);
    // Demand chart
    new Chart(document.getElementById('demandChart'), {
      type: 'line', data: {
        labels: demand.slice(-14).map(d=>d.date.slice(5)),
        datasets: [{ label: 'Daily Requests', data: demand.slice(-14).map(d=>d.total),
          borderColor: '#e11d48', backgroundColor: 'rgba(225,29,72,0.1)', fill: true, tension: 0.4, pointRadius: 3 }]
      },
      options: { responsive:true, plugins:{legend:{labels:{color:'#94a3b8'}}}, scales:{x:{grid:{color:'rgba(255,255,255,0.05)'},ticks:{color:'#94a3b8'}},y:{grid:{color:'rgba(255,255,255,0.05)'},ticks:{color:'#94a3b8'}}}}
    });
    // Response chart
    new Chart(document.getElementById('responseChart'), {
      type: 'doughnut', data: {
        labels: Object.keys(response.responseBuckets),
        datasets: [{ data: Object.values(response.responseBuckets),
          backgroundColor: ['#e11d48','#fb923c','#fbbf24','#4ade80'], borderWidth: 0 }]
      },
      options: { responsive:true, plugins:{legend:{position:'bottom',labels:{color:'#94a3b8',padding:12}}}, cutout:'65%' }
    });
    // Depletion table
    document.getElementById('depletion-table').innerHTML = `<div class="overflow-x-auto"><table>
      <thead><tr><th>Blood Group</th><th>Stock</th><th>Daily Use</th><th>Days Left</th><th>Risk</th></tr></thead>
      <tbody>${shortage.map(s=>`<tr>
        <td class="font-bold text-blood-400">${s.blood_group}</td>
        <td>${s.currentStock} u</td>
        <td>${s.dailyUsage} u/day</td>
        <td class="font-bold ${s.daysUntilDepletion<7?'text-red-400':s.daysUntilDepletion<14?'text-orange-400':'text-green-400'}">${s.daysUntilDepletion}d</td>
        <td><span class="badge badge-${s.riskLevel==='Critical'?'critical':s.riskLevel==='High'?'high':s.riskLevel==='Medium'?'medium':'low'}">${s.riskLevel}</span></td>
      </tr>`).join('')}</tbody></table></div>`;
    // Heatmap
    document.getElementById('heatmap-list').innerHTML = heatmap.sort((a,b)=>b.demandScore-a.demandScore).map(a=>`
      <div class="flex items-center justify-between py-2 border-b border-white/5">
        <div class="text-sm font-medium text-white">${a.area}</div>
        <div class="flex items-center gap-3">
          <div class="score-bar w-20"><div class="score-fill" style="width:${a.demandScore*100}%"></div></div>
          <span class="text-xs text-slate-400 w-6 text-right">${(a.demandScore*100).toFixed(0)}%</span>
          <span class="badge badge-${a.riskLevel.toLowerCase()}">${a.riskLevel}</span>
        </div>
      </div>`).join('');
  } catch(e) { container.innerHTML = `<div class="glass-card p-6 text-red-400">Error: ${e.message}</div>`; }
};

// ── Camps Page ───────────────────────────────────────────────────────
Pages.camps = async function() {
  const container = document.getElementById('page-container');
  container.innerHTML = `<div class="animate-in">
    <div class="glass-card p-6 mb-6">
      <div class="flex items-center justify-between mb-4">
        <div><h3 class="font-bold text-white">AI Camp Recommendations</h3><p class="text-slate-400 text-sm">Ranked by demand, donor density, inventory & historical shortage</p></div>
      </div>
      <div id="camp-recs" class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"></div>
    </div>
    <div class="glass-card p-6">
      <div class="flex items-center justify-between mb-4">
        <h3 class="font-bold text-white">Scheduled Camps</h3>
        <button onclick="Pages.campForm()" class="btn-primary text-sm">+ Schedule Camp</button>
      </div>
      <div id="camps-list">Loading...</div>
    </div></div>`;
  try {
    const [recs, camps] = await Promise.all([API.getCampRecommendations(), API.getCamps()]);
    document.getElementById('camp-recs').innerHTML = recs.recommendations.slice(0,6).map((r,i)=>`
      <div class="glass-card p-5 ${i===0?'glow-red':''} border ${i===0?'border-blood-500/40':'border-white/10'}">
        ${i===0?'<div class="badge badge-critical mb-2 text-xs">🏆 Top Pick</div>':''}
        <div class="flex items-center justify-between mb-3">
          <div class="font-bold text-white text-lg">${r.area}</div>
          <div class="text-2xl font-black text-orange-400">${(r.campScore*100).toFixed(0)}</div>
        </div>
        <div class="score-bar mb-3"><div class="score-fill" style="width:${r.campScore*100}%"></div></div>
        <div class="grid grid-cols-2 gap-2 text-xs text-slate-400 mb-3">
          <div>Demand: <span class="text-white">${(r.demandScore*100).toFixed(0)}%</span></div>
          <div>Donors: <span class="text-white">${r.donorCount}</span></div>
          <div>Requests: <span class="text-white">${r.pendingRequests}</span></div>
          <div>Priority: <span class="badge badge-${r.priority==='High'?'critical':r.priority==='Medium'?'medium':'low'} text-xs">${r.priority}</span></div>
        </div>
        <div class="text-xs text-slate-500 mb-3">${r.reasoning}</div>
        <div class="text-xs text-slate-400">Suggested: <span class="text-white">${r.recommendedDate}</span></div>
      </div>`).join('');
    document.getElementById('camps-list').innerHTML = camps.length === 0
      ? '<p class="text-slate-400 text-center py-8">No camps scheduled yet. Create one using the AI recommendations above!</p>'
      : `<div class="overflow-x-auto"><table><thead><tr><th>Name</th><th>Area</th><th>Date</th><th>Venue</th><th>Target</th><th>Status</th></tr></thead>
          <tbody>${camps.map(c=>`<tr><td class="font-medium text-white">${c.name}</td><td class="text-slate-400">${c.area}</td><td>${c.date}</td><td class="text-slate-400 text-sm">${c.venue}</td><td>${c.target_donors}</td><td><span class="badge badge-${c.status==='Completed'?'fulfilled':c.status==='Active'?'active':'medium'}">${c.status}</span></td></tr>`).join('')}
          </tbody></table></div>`;
  } catch(e) { container.innerHTML = `<div class="glass-card p-6 text-red-400">Error: ${e.message}</div>`; }
};

// ── Admin Page ───────────────────────────────────────────────────────
Pages.admin = async function() {
  const container = document.getElementById('page-container');
  container.innerHTML = `<div class="animate-in">
    <div class="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
      <div class="stat-card"><div class="text-slate-400 text-sm mb-1">Demo Accounts</div><div class="text-white text-sm mt-2 space-y-1">
        <div>👤 <span class="text-slate-300">admin@bloodplatform.com</span></div>
        <div>🩸 <span class="text-slate-300">donor@test.com</span></div>
        <div>🏥 <span class="text-slate-300">hospital@test.com</span></div>
        <div>🏦 <span class="text-slate-300">bank@test.com</span></div>
        <div class="text-slate-500 text-xs mt-2">Password: password123</div>
      </div></div>
      <div class="stat-card"><div class="text-slate-400 text-sm mb-1">System Health</div>
        <div id="health-status" class="text-slate-400 text-sm mt-2">Checking...</div></div>
      <div class="stat-card"><div class="text-slate-400 text-sm mb-1">API Endpoints</div>
        <div class="text-white text-sm mt-2 space-y-1 font-mono">
          <div class="text-green-400">GET /api/health</div>
          <div class="text-blue-400">POST /api/auth/login</div>
          <div class="text-blue-400">GET /api/donors</div>
          <div class="text-blue-400">GET /api/requests</div>
          <div class="text-blue-400">GET /api/inventory</div>
          <div class="text-blue-400">GET /api/camps/recommendations</div>
          <div class="text-blue-400">GET /api/analytics/overview</div>
        </div>
      </div>
    </div>
    <div class="glass-card p-6">
      <h3 class="font-bold text-white mb-4">Platform Architecture</h3>
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="bg-blue-500/10 border border-blue-500/20 rounded-xl p-4"><div class="font-bold text-blue-400 mb-2">🖥️ Frontend</div><div class="text-slate-400 text-sm space-y-1"><div>HTML5 + Tailwind CSS</div><div>Leaflet.js Maps</div><div>Chart.js Analytics</div><div>Vanilla JS SPA</div></div></div>
        <div class="bg-green-500/10 border border-green-500/20 rounded-xl p-4"><div class="font-bold text-green-400 mb-2">⚙️ Backend</div><div class="text-slate-400 text-sm space-y-1"><div>Node.js + Express</div><div>JWT Authentication</div><div>JSON File Database</div><div>CSV Data Import</div></div></div>
        <div class="bg-purple-500/10 border border-purple-500/20 rounded-xl p-4"><div class="font-bold text-purple-400 mb-2">🤖 AI/ML Service</div><div class="text-slate-400 text-sm space-y-1"><div>Python Flask API</div><div>XGBoost Donor Ranking</div><div>Demand Forecasting</div><div>Inventory Prediction</div></div></div>
      </div>
    </div></div>`;
  try {
    const h = await API.health();
    document.getElementById('health-status').innerHTML = `<span class="text-green-400 font-bold">● Online</span><br>
      Donors: ${h.db.donors} | Banks: ${h.db.bloodBanks}<br>Requests: ${h.db.requests} | Camps: ${h.db.camps}`;
  } catch(e) {
    document.getElementById('health-status').innerHTML = `<span class="text-red-400 font-bold">● Offline</span><br><span class="text-xs">Start: node backend/server.js</span>`;
  }
};

// ── Donor Self Dashboard ─────────────────────────────────────────────
Pages.myprofile = async function() {
  const container = document.getElementById('page-container');
  const user = window.currentUser;
  container.innerHTML = `<div class="animate-in max-w-2xl">
    <div class="glass-card p-8 mb-6">
      <div class="flex items-center gap-6 mb-6">
        <div class="w-20 h-20 rounded-full flex items-center justify-center text-3xl font-black" style="background:linear-gradient(135deg,#e11d48,#be123c)">${user.name?.[0]||'?'}</div>
        <div><div class="text-2xl font-bold text-white">${user.name}</div>
          <div class="text-slate-400 capitalize">${user.role}</div>
          ${user.donorProfile?`<div class="badge badge-critical mt-2 text-sm">${user.donorProfile.blood_group}</div>`:''}
        </div>
      </div>
      ${user.donorProfile ? `
      <div class="grid grid-cols-2 md:grid-cols-4 gap-4">
        <div class="stat-card text-center"><div class="text-3xl font-black text-white">${user.donorProfile.total_donations||0}</div><div class="text-slate-400 text-xs mt-1">Total Donations</div></div>
        <div class="stat-card text-center"><div class="text-3xl font-black ${user.donorProfile.is_available==1?'text-green-400':'text-red-400'}">${user.donorProfile.is_available==1?'✓':'✗'}</div><div class="text-slate-400 text-xs mt-1">Available</div></div>
        <div class="stat-card text-center"><div class="text-3xl font-black text-white">${((parseFloat(user.donorProfile.response_rate)||0.7)*100).toFixed(0)}%</div><div class="text-slate-400 text-xs mt-1">Response Rate</div></div>
        <div class="stat-card text-center"><div class="text-xl font-black text-white">${user.donorProfile.area||'Chennai'}</div><div class="text-slate-400 text-xs mt-1">Area</div></div>
      </div>
      <div class="mt-6 pt-6 border-t border-white/10 flex gap-3">
        <button onclick="toggleAvailability()" class="btn-primary">Toggle Availability</button>
      </div>` : '<p class="text-slate-400">No donor profile linked.</p>'}
    </div></div>`;
};

window.toggleAvailability = async function() {
  const user = window.currentUser;
  if (!user?.donorProfile) return;
  try {
    const newVal = user.donorProfile.is_available == 1 ? 0 : 1;
    await API.updateDonor(user.donorProfile._id || user.donorProfile.donor_id, { is_available: newVal });
    user.donorProfile.is_available = newVal;
    Pages.myprofile();
  } catch(e) { alert('Error: ' + e.message); }
};

window.showDonorModal = function(donor) {
  document.getElementById('donor-modal-content').innerHTML = `
    <div class="glass-card p-4 mb-4"><div class="grid grid-cols-2 gap-3 text-sm">
      <div><span class="text-slate-400">Name</span><div class="font-bold text-white">${donor.name}</div></div>
      <div><span class="text-slate-400">Blood Group</span><div class="font-bold text-blood-400 text-xl">${donor.blood_group}</div></div>
      <div><span class="text-slate-400">Area</span><div class="text-white">${donor.area}</div></div>
      <div><span class="text-slate-400">Phone</span><div class="text-white">${donor.phone||'N/A'}</div></div>
      <div><span class="text-slate-400">Total Donations</span><div class="text-white font-bold">${donor.total_donations||0}</div></div>
      <div><span class="text-slate-400">Status</span><div><span class="badge badge-${donor.is_available==1?'fulfilled':'high'}">${donor.is_available==1?'Available':'Unavailable'}</span></div></div>
      <div><span class="text-slate-400">Last Donation</span><div class="text-white">${donor.last_donation_date||'Never'}</div></div>
      <div><span class="text-slate-400">Response Rate</span><div class="text-white">${((parseFloat(donor.response_rate)||0.7)*100).toFixed(0)}%</div></div>
    </div></div>
    <a href="tel:${donor.phone}" class="btn-primary w-full text-center block py-3">📞 Contact Donor</a>`;
  openModal('donor-modal');
};

Pages.campForm = function() {
  const container = document.getElementById('page-container');
  container.innerHTML = `<div class="animate-in max-w-xl mx-auto glass-card p-8">
    <h3 class="text-xl font-bold text-white mb-6">⛺ Schedule Blood Donation Camp</h3>
    <div class="space-y-4">
      <div>
        <label class="text-sm text-slate-400 mb-1 block">Camp Name</label>
        <input id="camp-name" class="input-field" placeholder="e.g. Chennai Central Blood Drive" />
      </div>
      <div class="grid grid-cols-2 gap-4">
        <div>
          <label class="text-sm text-slate-400 mb-1 block">Area (Chennai)</label>
          <select id="camp-area" class="input-field">
            ${['Anna Nagar','Adyar','Velachery','T Nagar','Guindy','Tambaram','Porur','OMR','Sholinganallur','Chromepet','Medavakkam','Perungudi'].map(a=>`<option>${a}</option>`).join('')}
          </select>
        </div>
        <div>
          <label class="text-sm text-slate-400 mb-1 block">Date</label>
          <input id="camp-date" type="date" class="input-field" />
        </div>
      </div>
      <div>
        <label class="text-sm text-slate-400 mb-1 block">Venue</label>
        <input id="camp-venue" class="input-field" placeholder="e.g. YMCA Ground, Nandanam" />
      </div>
      <div class="grid grid-cols-2 gap-4">
        <div>
          <label class="text-sm text-slate-400 mb-1 block">Target Donors</label>
          <input id="camp-target" type="number" min="10" class="input-field" value="50" />
        </div>
        <div>
          <label class="text-sm text-slate-400 mb-1 block">Blood Groups Needed</label>
          <select id="camp-groups" class="input-field">
            <option value="All">All Groups</option>
            <option value="Critical">Critical Groups (O-, A-, B-)</option>
            <option value="O+">O+ Only</option>
            <option value="O-">O- Only</option>
          </select>
        </div>
      </div>
      <div>
        <label class="text-sm text-slate-400 mb-1 block">Organizer</label>
        <input id="camp-organizer" class="input-field" placeholder="e.g. Rotary Club / Blood Bank Name" />
      </div>
      <div id="camp-error" class="text-blood-400 text-sm hidden"></div>
      <div class="flex gap-4 pt-4">
        <button onclick="submitCamp()" class="btn-primary flex-1 py-3">Schedule Camp</button>
        <button onclick="Pages.camps()" class="btn-secondary flex-1 py-3">Cancel</button>
      </div>
    </div>
  </div>`;
};

window.submitCamp = async function() {
  const errEl = document.getElementById('camp-error');
  errEl.classList.add('hidden');
  try {
    const name = document.getElementById('camp-name').value.trim();
    const area = document.getElementById('camp-area').value;
    const date = document.getElementById('camp-date').value;
    const venue = document.getElementById('camp-venue').value.trim();
    const target_donors = document.getElementById('camp-target').value;
    const blood_groups_needed = document.getElementById('camp-groups').value;
    const organizer = document.getElementById('camp-organizer').value.trim();

    if (!name || !venue || !date) {
      throw new Error('Please fill in name, venue, and date.');
    }

    const COORDS = {
      'Anna Nagar': [13.0850, 80.2101],
      'Adyar': [13.0067, 80.2571],
      'Velachery': [12.9788, 80.2206],
      'T Nagar': [13.0418, 80.2341],
      'Guindy': [13.0067, 80.2206],
      'Tambaram': [12.9249, 80.1000],
      'Porur': [13.0361, 80.1566],
      'OMR': [12.9600, 80.2450],
      'Sholinganallur': [12.8996, 80.2271],
      'Chromepet': [12.9516, 80.1462],
      'Medavakkam': [12.9172, 80.1980],
      'Perungudi': [12.9600, 80.2450]
    };
    const [lat, lon] = COORDS[area] || [13.0827, 80.2707];

    await API.createCamp({
      name, area, date, venue, target_donors, blood_groups_needed, organizer,
      latitude: lat, longitude: lon
    });
    Pages.camps();
  } catch(e) {
    errEl.textContent = e.message;
    errEl.classList.remove('hidden');
  }
};

