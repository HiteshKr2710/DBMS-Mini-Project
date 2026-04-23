const API = 'http://localhost:3000/api';

// ==================== NAV ====================
const navItems = document.querySelectorAll('.nav-item');
const pageTitle = document.getElementById('pageTitle');
const pageTitles = { dashboard: 'Dashboard', track: 'Track Shipment', create: 'New Shipment', transitions: 'State Machine' };

navItems.forEach(item => {
  item.addEventListener('click', e => {
    e.preventDefault();
    switchTab(item.dataset.tab);
  });
});

function switchTab(tab) {
  navItems.forEach(n => n.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(s => s.classList.remove('active'));
  document.querySelector(`.nav-item[data-tab="${tab}"]`).classList.add('active');
  document.getElementById(tab).classList.add('active');
  pageTitle.textContent = pageTitles[tab];
  // close mobile sidebar
  document.getElementById('sidebar').classList.remove('open');

  if (tab === 'dashboard') loadDashboard();
  if (tab === 'transitions') loadTransitions();
  if (tab === 'create') loadCustomers();
}

// Mobile menu toggle
document.getElementById('menuToggle').addEventListener('click', () => {
  document.getElementById('sidebar').classList.toggle('open');
});

// ==================== HELPERS ====================
async function getJSON(url) {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Server error: ${res.status}`);
  return res.json();
}

async function postJSON(url, body) {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.error || data.message || 'Request failed');
  return data;
}

async function putJSON(url, body) {
  const res = await fetch(url, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!res.ok || !data.success) throw new Error(data.error || data.message || 'Request failed');
  return data;
}

function formatDate(d) {
  if (!d) return '-';
  return new Date(d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });
}

// ==================== DASHBOARD ====================
async function loadDashboard() {
  try {
    const result = await getJSON(`${API}/shipments`);
    const shipments = result.data;

    // Stats
    const counts = {};
    shipments.forEach(s => { counts[s.status] = (counts[s.status] || 0) + 1; });
    const statsRow = document.getElementById('statsRow');
    const statDefs = [
      { key: 'TOTAL', label: 'Total', color: 'var(--primary)', val: shipments.length },
      { key: 'PENDING', label: 'Pending', color: 'var(--warning)', val: counts['PENDING'] || 0 },
      { key: 'IN_TRANSIT', label: 'In Transit', color: '#3730a3', val: counts['IN_TRANSIT'] || 0 },
      { key: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', color: '#9a3412', val: counts['OUT_FOR_DELIVERY'] || 0 },
      { key: 'DELIVERED', label: 'Delivered', color: 'var(--success)', val: counts['DELIVERED'] || 0 },
      { key: 'FAILED_ATTEMPT', label: 'Failed', color: 'var(--danger)', val: counts['FAILED_ATTEMPT'] || 0 },
    ];
    statsRow.innerHTML = statDefs.map(s => `
      <div class="stat-card">
        <div class="stat-label"><span class="stat-dot" style="background:${s.color}"></span>${s.label}</div>
        <div class="stat-value">${s.val}</div>
      </div>
    `).join('');

    // Table
    const tbody = document.getElementById('shipmentsBody');
    tbody.innerHTML = shipments.map(s => `
      <tr>
        <td><a class="track-link" onclick="viewShipment(${s.shipment_id})">${s.tracking_number}</a></td>
        <td>${s.sender_name}</td>
        <td>${s.receiver_name}</td>
        <td style="max-width:180px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${s.receiver_address}</td>
        <td>${s.weight_kg} kg</td>
        <td><span class="status-badge status-${s.status}">${s.status_name || s.status}</span></td>
        <td style="white-space:nowrap">${formatDate(s.created_at)}</td>
        <td><button class="btn-primary" style="padding:5px 12px;font-size:0.78rem" onclick="viewShipment(${s.shipment_id})">View</button></td>
      </tr>
    `).join('');
  } catch (err) {
    document.getElementById('shipmentsBody').innerHTML = `<tr><td colspan="8" class="empty-state"><p>Error: ${err.message}</p></td></tr>`;
  }
}

// ==================== VIEW SHIPMENT ====================
async function viewShipment(id) {
  switchTab('track');
  const resultDiv = document.getElementById('trackResult');
  resultDiv.innerHTML = '<div class="empty-state"><p>Loading...</p></div>';
  try {
    const result = await getJSON(`${API}/shipments/${id}`);
    renderTracking(result.data);
  } catch (err) {
    resultDiv.innerHTML = `<div class="alert alert-error">${err.message}</div>`;
  }
}

// Track by number
document.getElementById('trackBtn').addEventListener('click', async () => {
  const num = document.getElementById('trackingInput').value.trim();
  if (!num) return;
  const resultDiv = document.getElementById('trackResult');
  resultDiv.innerHTML = '<div class="empty-state"><p>Loading...</p></div>';
  try {
    const result = await getJSON(`${API}/shipments/track/${num}`);
    renderTracking(result.data);
  } catch (err) {
    resultDiv.innerHTML = `<div class="alert alert-error">Shipment not found. Check tracking number and try again.</div>`;
  }
});

function renderTracking(data) {
  const { shipment, history, validNextTransitions } = data;
  const resultDiv = document.getElementById('trackResult');

  const timelineHTML = history.map((h, i) => {
    const isCurrent = i === history.length - 1;
    const isCompleted = !isCurrent;
    return `
      <div class="timeline-item ${isCurrent ? 'current' : ''} ${isCompleted ? 'completed' : ''}">
        <div class="timeline-time">${formatDate(h.changed_at)}</div>
        <div class="timeline-status">${h.to_status_name}</div>
        <div class="timeline-remarks">${h.remarks}${h.changed_by ? ' &mdash; ' + h.changed_by : ''}</div>
      </div>
    `;
  }).join('');

  const transitionsHTML = validNextTransitions.length
    ? validNextTransitions.map(t => `
        <button onclick="updateStatus(${shipment.shipment_id}, '${t.to_status}')">${t.status_name}</button>
      `).join('')
    : '<span style="color:var(--gray-400);font-size:0.85rem">No further transitions available (terminal state)</span>';

  resultDiv.innerHTML = `
    <div class="tracking-result">
      <div class="tracking-header">
        <h2>${shipment.tracking_number}</h2>
        <span class="status-badge status-${shipment.status}">${shipment.status_name}</span>
      </div>
      <div class="detail-grid">
        <div class="detail-item">
          <div class="detail-label">Sender</div>
          <div class="detail-value">${shipment.sender_name}</div>
        </div>
        <div class="detail-item">
          <div class="detail-label">Receiver</div>
          <div class="detail-value">${shipment.receiver_name}</div>
        </div>
        <div class="detail-item">
          <div class="detail-label">Phone</div>
          <div class="detail-value">${shipment.receiver_phone || '-'}</div>
        </div>
        <div class="detail-item">
          <div class="detail-label">Address</div>
          <div class="detail-value">${shipment.receiver_address}</div>
        </div>
        <div class="detail-item">
          <div class="detail-label">Weight</div>
          <div class="detail-value">${shipment.weight_kg} kg</div>
        </div>
        <div class="detail-item">
          <div class="detail-label">Created</div>
          <div class="detail-value">${formatDate(shipment.created_at)}</div>
        </div>
      </div>
      <div class="transition-controls">
        <h4>Update Status</h4>
        <div class="transition-btns">${transitionsHTML}</div>
      </div>
      <div class="timeline-section">
        <h3>Shipment Timeline</h3>
        <div class="timeline">${timelineHTML}</div>
      </div>
    </div>
  `;
}

async function updateStatus(id, newStatus) {
  const remarks = prompt('Enter remarks for this update (optional):') || 'Status updated via UI';
  try {
    await putJSON(`${API}/shipments/${id}/status`, { new_status: newStatus, changed_by: 'Admin_UI', remarks });
    alert('Status updated successfully!');
    viewShipment(id);
  } catch (err) {
    alert('Error: ' + err.message);
  }
}

// ==================== CREATE SHIPMENT ====================
document.getElementById('createForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const body = {
    tracking_number: document.getElementById('cTracking').value.trim(),
    sender_id: parseInt(document.getElementById('cSender').value),
    receiver_name: document.getElementById('cReceiver').value.trim(),
    receiver_phone: document.getElementById('cPhone').value.trim(),
    receiver_address: document.getElementById('cAddress').value.trim(),
    weight_kg: parseFloat(document.getElementById('cWeight').value)
  };
  try {
    await postJSON(`${API}/shipments`, body);
    alert('Shipment created successfully!');
    e.target.reset();
    document.getElementById('cTracking').value = generateTracking();
  } catch (err) {
    alert('Error: ' + err.message);
  }
});

async function loadCustomers() {
  try {
    const result = await getJSON(`${API}/shipments/customers/list`);
    const sel = document.getElementById('cSender');
    sel.innerHTML = result.data.map(c => `<option value="${c.customer_id}">${c.full_name} (${c.email})</option>`).join('');
  } catch (err) {
    console.error(err);
  }
}

function generateTracking() {
  return 'TRK' + Math.floor(100000 + Math.random() * 900000);
}

// ==================== TRANSITIONS ====================
async function loadTransitions() {
  try {
    const result = await getJSON(`${API}/shipments/meta/transitions`);
    const container = document.getElementById('transitionsGraph');
    const grouped = {};
    result.data.forEach(t => {
      if (!grouped[t.from_status]) grouped[t.from_status] = [];
      grouped[t.from_status].push(t);
    });

    container.innerHTML = Object.entries(grouped).map(([from, items]) => `
      <div class="transition-group">
        <h4>${items[0].from_name}</h4>
        <div class="transition-arrows">
          ${items.map(i => `<span class="arrow-pill">${i.to_name}</span>`).join('')}
        </div>
      </div>
    `).join('');
  } catch (err) {
    document.getElementById('transitionsGraph').innerHTML = `<div class="alert alert-error">${err.message}</div>`;
  }
}

// ==================== INIT ====================
document.getElementById('cTracking').value = generateTracking();
loadDashboard();
