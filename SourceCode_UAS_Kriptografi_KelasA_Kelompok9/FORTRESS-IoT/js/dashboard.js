// @ts-nocheck
/**
 * FORTRESS IoT — Dashboard Logic & Charts
 * Shared utilities for all dashboard pages
 */

const FortressDashboard = (() => {
  'use strict';

  // ─── Sidebar & Nav ────────────────────────────────────────
  function initSidebar() {
    const user = FortressAuth.getUserInfo();
    if (!user) return;

    const nameEl = document.getElementById('sidebar-user-name');
    const roleEl = document.getElementById('sidebar-user-role');
    const avatarEl = document.getElementById('sidebar-user-avatar');

    if (nameEl) nameEl.textContent = user.name;
    if (roleEl) roleEl.textContent = user.role;
    if (avatarEl) avatarEl.textContent = FortressAuth.getInitials(user.name);

    // Highlight active nav
    const currentPage = window.location.pathname.split('/').pop();
    document.querySelectorAll('.nav-item').forEach(item => {
      const href = item.getAttribute('href');
      if (href === currentPage) item.classList.add('active');
      else item.classList.remove('active');
    });

    // Logout button
    const logoutBtn = document.getElementById('logout-btn');
    if (logoutBtn) logoutBtn.addEventListener('click', () => FortressAuth.logout());
  }

  // ─── Clock ────────────────────────────────────────────────
  function initClock() {
    const el = document.getElementById('topbar-clock');
    if (!el) return;

    function update() {
      const now = new Date();
      el.textContent = now.toLocaleTimeString('id-ID', {
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false
      });
    }
    update();
    setInterval(update, 1000);
  }

  // ─── Toast Notifications ──────────────────────────────────
  function showToast(message, type = 'info', duration = 4000) {
    let container = document.getElementById('toast-container');
    if (!container) {
      container = document.createElement('div');
      container.id = 'toast-container';
      container.className = 'toast-container';
      document.body.appendChild(container);
    }

    const icons = {
      success: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M20 6L9 17l-5-5"/></svg>`,
      warning: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><path d="M12 9v4m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"/></svg>`,
      error: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="12" cy="12" r="10"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/></svg>`,
      info: `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" width="16" height="16"><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="12"/><line x1="12" y1="16" x2="12.01" y2="16"/></svg>`,
    };

    const colors = { success: '#00ff88', warning: '#ffb800', error: '#ff3b5c', info: '#00d4ff' };

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;
    toast.style.cssText = `color: ${colors[type]}`;
    toast.innerHTML = `${icons[type] || ''}<span style="color: var(--text-primary); flex:1;">${message}</span>`;

    container.appendChild(toast);
    setTimeout(() => {
      toast.style.animation = 'fadeOut 0.3s ease forwards';
      setTimeout(() => toast.remove(), 300);
    }, duration);
  }

  // ─── Number Counter Animation ─────────────────────────────
  function animateCount(el, to, duration = 1000, decimals = 0) {
    if (!el) return;
    const from = parseFloat(el.textContent) || 0;
    const start = performance.now();

    function update(time) {
      const progress = Math.min((time - start) / duration, 1);
      const ease = 1 - Math.pow(1 - progress, 3);
      const current = from + (to - from) * ease;
      el.textContent = decimals > 0 ? current.toFixed(decimals) : Math.round(current).toLocaleString();
      if (progress < 1) requestAnimationFrame(update);
    }
    requestAnimationFrame(update);
  }

  // ─── Chart.js Default Config ──────────────────────────────
  function getChartDefaults() {
    return {
      responsive: true,
      maintainAspectRatio: false,
      animation: { duration: 300 },
      plugins: {
        legend: { display: false },
        tooltip: {
          backgroundColor: 'rgba(8,13,24,0.95)',
          borderColor: 'rgba(0,212,255,0.3)',
          borderWidth: 1,
          titleColor: '#e8f4ff',
          bodyColor: '#8baac4',
          padding: 10,
          cornerRadius: 8,
        },
      },
      scales: {
        x: {
          grid: { color: 'rgba(255,255,255,0.04)', drawBorder: false },
          ticks: { color: '#4a6280', font: { size: 10, family: 'JetBrains Mono' }, maxTicksLimit: 6 },
          border: { display: false },
        },
        y: {
          grid: { color: 'rgba(255,255,255,0.04)', drawBorder: false },
          ticks: { color: '#4a6280', font: { size: 10, family: 'JetBrains Mono' } },
          border: { display: false },
        },
      },
    };
  }

  // ─── Mini Sparkline Chart ─────────────────────────────────
  function createSparkline(canvas, color, data = []) {
    if (!canvas || !window.Chart) return null;

    const labels = data.map((_, i) => i);
    const gradient = canvas.getContext('2d').createLinearGradient(0, 0, 0, canvas.offsetHeight || 50);
    gradient.addColorStop(0, color + '40');
    gradient.addColorStop(1, color + '00');

    return new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          data,
          borderColor: color,
          borderWidth: 1.5,
          pointRadius: 0,
          fill: true,
          backgroundColor: gradient,
          tension: 0.4,
        }],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        animation: { duration: 200 },
        plugins: { legend: { display: false }, tooltip: { enabled: false } },
        scales: {
          x: { display: false },
          y: { display: false },
        },
      },
    });
  }

  // ─── Full Sensor Chart ────────────────────────────────────
  function createSensorChart(canvas, color, label, unit, history = []) {
    if (!canvas || !window.Chart) return null;

    const ctx = canvas.getContext('2d');
    const gradient = ctx.createLinearGradient(0, 0, 0, 200);
    gradient.addColorStop(0, color + '30');
    gradient.addColorStop(1, color + '00');

    const labels = history.map(h => {
      const d = new Date(h.timestamp);
      return `${d.getHours().toString().padStart(2,'0')}:${d.getMinutes().toString().padStart(2,'0')}:${d.getSeconds().toString().padStart(2,'0')}`;
    });

    return new Chart(canvas, {
      type: 'line',
      data: {
        labels,
        datasets: [{
          label,
          data: history.map(h => h.value),
          borderColor: color,
          borderWidth: 2,
          pointRadius: 2,
          pointHoverRadius: 5,
          pointBackgroundColor: color,
          fill: true,
          backgroundColor: gradient,
          tension: 0.4,
        }],
      },
      options: {
        ...getChartDefaults(),
        plugins: {
          ...getChartDefaults().plugins,
          tooltip: {
            ...getChartDefaults().plugins.tooltip,
            callbacks: {
              label: ctx => `${ctx.formattedValue} ${unit}`,
            },
          },
        },
      },
    });
  }

  function updateSensorChart(chart, history, color) {
    if (!chart) return;

    const labels = history.map(h => {
      const d = new Date(h.timestamp);
      return `${d.getHours().toString().padStart(2,'0')}:${d.getSeconds().toString().padStart(2,'0')}`;
    });

    chart.data.labels = labels;
    chart.data.datasets[0].data = history.map(h => h.value);
    chart.update('none');
  }

  // ─── Format Timestamp ─────────────────────────────────────
  function formatTime(isoStr) {
    if (!isoStr) return '—';
    const d = new Date(isoStr);
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function formatDateTime(isoStr) {
    if (!isoStr) return '—';
    const d = new Date(isoStr);
    return d.toLocaleDateString('id-ID') + ' ' + d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
  }

  function timeAgo(isoStr) {
    const diff = (Date.now() - new Date(isoStr)) / 1000;
    if (diff < 5) return 'baru saja';
    if (diff < 60) return `${Math.floor(diff)}d lalu`;
    if (diff < 3600) return `${Math.floor(diff / 60)}m lalu`;
    return `${Math.floor(diff / 3600)}j lalu`;
  }

  // ─── Status Color ─────────────────────────────────────────
  function statusColor(status) {
    return { normal: 'accent', warning: 'warning', critical: 'danger' }[status] || 'info';
  }

  function statusBadge(status) {
    const map = {
      normal: '<span class="badge badge-success"><span class="dot dot-success"></span> Normal</span>',
      warning: '<span class="badge badge-warning"><span class="dot dot-warning"></span> Warning</span>',
      critical: '<span class="badge badge-danger"><span class="dot dot-danger"></span> Critical</span>',
      encrypted: '<span class="badge badge-info">🔒 Encrypted</span>',
    };
    return map[status] || `<span class="badge badge-info">${status}</span>`;
  }

  // ─── Truncate hex ─────────────────────────────────────────
  function truncHex(hex, len = 8) {
    if (!hex) return '—';
    return hex.substring(0, len * 2) + '…';
  }

  // ─── Security Score ───────────────────────────────────────
  function drawSecurityRing(svgEl, score) {
    if (!svgEl) return;
    const r = 55;
    const circumference = 2 * Math.PI * r;
    const offset = circumference - (score / 100) * circumference;

    const progressEl = svgEl.querySelector('.ring-progress');
    if (progressEl) {
      progressEl.style.strokeDasharray = circumference;
      progressEl.style.strokeDashoffset = offset;
    }

    const numberEl = svgEl.parentElement ? svgEl.parentElement.querySelector('.ring-number') : null;
    if (numberEl) numberEl.textContent = score;
  }

  return {
    initSidebar,
    initClock,
    showToast,
    animateCount,
    createSparkline,
    createSensorChart,
    updateSensorChart,
    formatTime,
    formatDateTime,
    timeAgo,
    statusColor,
    statusBadge,
    truncHex,
    drawSecurityRing,
    getChartDefaults,
  };
})();

window.FortressDashboard = FortressDashboard;
