/**
 * Admin panel for the Brewery Tap Display.
 * Manual leaderboard reset for the screens only — customer purchases in
 * bodenbar-kunder-rework are never touched.
 */

const resetBtn = document.getElementById('resetBtn');
const restoreBtn = document.getElementById('restoreBtn');
const snowBtn = document.getElementById('snowBtn');
const statusEl = document.getElementById('adminStatus');
const periodEl = document.getElementById('leaderboardPeriod');
const listEl = document.getElementById('leaderboardList');
const connectionStatus = document.getElementById('connectionStatus');
const statusText = connectionStatus.querySelector('.status-text');

let ws = null;
let reconnectTimer = null;

document.addEventListener('DOMContentLoaded', () => {
  resetBtn.addEventListener('click', () => adminRequest('/api/admin/leaderboard/reset', 'Ledertavla er nullstilt på skjermene.'));
  restoreBtn.addEventListener('click', () => adminRequest('/api/admin/leaderboard/restore', 'Ledertavla er gjenopprettet.'));
  snowBtn.addEventListener('click', toggleSnow);
  connectWebSocket();
});

function connectWebSocket() {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  const wsUrl = `${protocol}//${window.location.host}/ws`;

  updateConnectionStatus('connecting');

  ws = new WebSocket(wsUrl);

  ws.onopen = () => {
    updateConnectionStatus('connected');
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
  };

  ws.onmessage = (event) => {
    try {
      const message = JSON.parse(event.data);
      if (message?.type === 'snow') {
        snowBtn.textContent = message.enabled ? 'Snø: på' : 'Snø: av';
        return;
      }
      if (message?.type === 'leaderboard') renderLeaderboard(message);
    } catch { /* Ignore malformed messages. */ }
  };

  ws.onerror = () => updateConnectionStatus('disconnected');

  ws.onclose = () => {
    updateConnectionStatus('disconnected');
    scheduleReconnect();
  };
}

function scheduleReconnect() {
  if (reconnectTimer) return;
  reconnectTimer = setTimeout(() => {
    reconnectTimer = null;
    connectWebSocket();
  }, 3000);
}

function renderLeaderboard(data) {
  periodEl.textContent = data?.period ? `Periode: ${escapeHtml(data.period)}` : 'Periode: —';
  listEl.innerHTML = '';
  const rows = data?.byDrinks || [];
  if (rows.length === 0) {
    listEl.innerHTML = '<li class="empty">Ledertavla er tømt</li>';
    return;
  }
  rows.forEach((row, index) => {
    const li = document.createElement('li');
    li.textContent = `${row.rank || index + 1}. ${escapeHtml(row.name)} — ${row.value} enheter`;
    listEl.appendChild(li);
  });
}

function setStatus(text, kind) {
  statusEl.textContent = text;
  statusEl.className = 'admin-status ' + (kind || '');
}

async function adminRequest(path, okText) {
  resetBtn.disabled = restoreBtn.disabled = true;
  try {
    const response = await fetch(path, { method: 'POST' });
    if (response.ok) setStatus(okText, 'ok');
    else setStatus(`Feil ${response.status}.`, 'error');
  } catch {
    setStatus('Kunne ikke koble til serveren.', 'error');
  } finally {
    resetBtn.disabled = restoreBtn.disabled = false;
  }
}

async function toggleSnow() {
  snowBtn.disabled = true;
  try {
    const response = await fetch('/api/admin/snow', { method: 'POST' });
    if (response.ok) {
      const data = await response.json();
      setStatus(data.enabled ? 'Snø skruet på skjermene.' : 'Snø skruet av på skjermene.', 'ok');
    } else {
      setStatus(`Feil ${response.status}.`, 'error');
    }
  } catch {
    setStatus('Kunne ikke koble til serveren.', 'error');
  } finally {
    snowBtn.disabled = false;
  }
}

function updateConnectionStatus(status) {
  connectionStatus.className = 'status-indicator ' + status;
  switch (status) {
    case 'connected': statusText.textContent = 'Live'; break;
    case 'connecting': statusText.textContent = 'Kobler til...'; break;
    case 'disconnected': statusText.textContent = 'Kobling tapt'; break;
  }
}

// Escape HTML to prevent XSS
function escapeHtml(text) {
  const div = document.createElement('div');
  div.textContent = text;
  return div.innerHTML;
}

document.addEventListener('visibilitychange', () => {
  if (!document.hidden && (!ws || ws.readyState === WebSocket.CLOSED)) {
    connectWebSocket();
  }
});
