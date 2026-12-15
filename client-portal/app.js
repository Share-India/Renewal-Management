/**
 * Share India Insurance — Official Client Policy Portal SPA
 * Connects to /api/client/* on the shared Spring Boot backend with strict Bearer token auth.
 */
(function () {
  'use strict';

  const STORAGE_TOKEN_KEY = 'si_client_portal_token';
  const STORAGE_CLIENT_KEY = 'si_client_portal_account';

  // Resolve API base URL cleanly for local dev (localhost:4201 -> localhost:8080) & production Nginx (/api/client)
  function resolveApiBase() {
    if (window.CLIENT_PORTAL_API_BASE) {
      return window.CLIENT_PORTAL_API_BASE.replace(/\/+$/, '');
    }
    const host = window.location.hostname;
    const port = window.location.port;
    if ((host === 'localhost' || host === '127.0.0.1') && port !== '8080' && port !== '8081' && port !== '' && port !== '80') {
      return 'http://localhost:8080/api/client';
    }
    return '/api/client';
  }

  const API_BASE = resolveApiBase();

  const CATEGORIES = [
    { key: 'All', label: 'All Policies' },
    { key: 'Health Insurance', label: 'Health Insurance' },
    { key: 'Life Insurance', label: 'Life Insurance' },
    { key: 'Motor Insurance', label: 'Motor Insurance' },
    { key: 'GMC Insurance', label: 'GMC' },
    { key: 'GPA Insurance', label: 'GPA' },
    { key: 'GTL Insurance', label: 'GTL' },
    { key: 'Marine Insurance', label: 'Marine' },
    { key: 'Commercial Insurance', label: 'Commercial' }
  ];

  const state = {
    token: localStorage.getItem(STORAGE_TOKEN_KEY) || '',
    account: safeJsonParse(localStorage.getItem(STORAGE_CLIENT_KEY)),
    view: 'login', // 'login' | 'dashboard' | 'details'
    loading: false,
    loginError: '',
    dashboardError: '',
    summary: null,
    policies: [],
    activeCategory: 'All',
    statusFilter: 'All',
    kpiQuickFilter: 'ALL', // 'ALL' | 'ACTIVE' | 'UPCOMING' | 'EXPIRED'
    searchQuery: '',
    currentPage: 1,
    pageSize: 25,
    selectedPolicyId: null,
    selectedPolicyDetail: null,
    detailLoading: false,
    detailError: ''
  };

  const appEl = document.getElementById('app');

  // ---------- Utility Helpers ----------

  function safeJsonParse(raw) {
    if (!raw) return null;
    try {
      return JSON.parse(raw);
    } catch {
      return null;
    }
  }

  function esc(val) {
    if (val === null || val === undefined) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function formatINR(val, decimals = 0) {
    if (val === null || val === undefined || val === '' || isNaN(Number(val))) {
      return '—';
    }
    const num = Number(val);
    return '₹' + num.toLocaleString('en-IN', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals
    });
  }

  function formatCompactINR(val) {
    if (val === null || val === undefined || val === '' || isNaN(Number(val))) return '';
    const num = Math.abs(Number(val));
    if (num >= 10000000) {
      return `₹${(Number(val) / 10000000).toFixed(2)} Cr`;
    }
    if (num >= 100000) {
      return `₹${(Number(val) / 100000).toFixed(2)} Lakh`;
    }
    return '';
  }

  function formatDate(dateStr) {
    if (!dateStr) return '—';
    try {
      const cleaned = String(dateStr).split('T')[0];
      const parts = cleaned.split('-');
      if (parts.length === 3) {
        const d = new Date(Number(parts[0]), Number(parts[1]) - 1, Number(parts[2]));
        if (!isNaN(d.getTime())) {
          return d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
        }
      }
      const d2 = new Date(dateStr);
      if (!isNaN(d2.getTime())) {
        return d2.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
      }
    } catch {}
    return String(dateStr);
  }

  function getInitials(name) {
    if (!name || !name.trim()) return 'SI';
    const parts = name.trim().split(/\s+/);
    if (parts.length === 1) return parts[0].substring(0, 2).toUpperCase();
    return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
  }

  let toastTimer = null;
  function showToast(message, isError = false) {
    const toast = document.getElementById('portal-toast');
    const icon = document.getElementById('portal-toast-icon');
    const text = document.getElementById('portal-toast-text');
    if (!toast || !text) return;

    text.textContent = message;
    icon.textContent = isError ? 'error' : 'check_circle';
    icon.className = isError
      ? 'material-symbols-outlined text-[18px] text-error-container'
      : 'material-symbols-outlined text-[18px] text-secondary-fixed';

    toast.classList.remove('hidden');
    toast.classList.add('flex');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toast.classList.add('hidden');
      toast.classList.remove('flex');
    }, 3200);
  }

  function saveSession(token, account) {
    state.token = token;
    state.account = account;
    localStorage.setItem(STORAGE_TOKEN_KEY, token);
    localStorage.setItem(STORAGE_CLIENT_KEY, JSON.stringify(account));
  }

  function clearSession(reasonMessage) {
    state.token = '';
    state.account = null;
    state.policies = [];
    state.summary = null;
    state.selectedPolicyDetail = null;
    state.selectedPolicyId = null;
    state.loginError = reasonMessage || '';
    localStorage.removeItem(STORAGE_TOKEN_KEY);
    localStorage.removeItem(STORAGE_CLIENT_KEY);
    state.view = 'login';
    if (window.location.hash) {
      history.replaceState(null, '', window.location.pathname);
    }
    render();
  }

  async function apiFetch(path, options = {}) {
    const headers = Object.assign({ 'Accept': 'application/json' }, options.headers || {});
    if (state.token) {
      headers['Authorization'] = 'Bearer ' + state.token;
    }
    if (options.body && !(options.body instanceof FormData) && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(API_BASE + path, Object.assign({}, options, { headers }));
    if (res.status === 401 && path !== '/auth/login') {
      clearSession('Your session has expired. Please sign in again.');
      throw new Error('Unauthorized');
    }
    return res;
  }

  // ---------- Status & Badge Styling ----------

  function getStatusPillHtml(liveStatus, tone, pulse = false) {
    let pillClasses = 'bg-secondary-fixed text-on-secondary-fixed-variant';
    let dotClasses = 'bg-secondary';

    if (tone === 'success') {
      pillClasses = 'bg-emerald-50 text-emerald-800 border border-emerald-200/80';
      dotClasses = 'bg-emerald-600';
    } else if (tone === 'warning') {
      pillClasses = 'bg-amber-50 text-amber-800 border border-amber-200/80';
      dotClasses = 'bg-amber-500';
    } else if (tone === 'purple') {
      pillClasses = 'bg-tertiary-fixed text-on-tertiary-fixed-variant border border-tertiary-fixed-dim/60';
      dotClasses = 'bg-on-tertiary-fixed-variant';
    } else if (tone === 'danger') {
      pillClasses = 'bg-error-container text-on-error-container border border-error/20';
      dotClasses = 'bg-error';
    } else if (tone === 'info') {
      pillClasses = 'bg-secondary-fixed text-on-secondary-fixed-variant border border-secondary-fixed-dim/60';
      dotClasses = 'bg-secondary';
    }

    return `
      <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-label-sm font-label-sm ${pillClasses}">
        <span class="w-1.5 h-1.5 circle-round ${dotClasses} ${pulse ? 'animate-pulse' : ''}"></span>
        ${esc(liveStatus || 'Active')}
      </span>
    `;
  }

  function getDaysBadgeHtml(daysToExpiry, liveStatus) {
    if (daysToExpiry === null || daysToExpiry === undefined) return '';
    if (liveStatus === 'Renewed') {
      return `<span class="inline-block mt-1.5 px-2 py-0.5 rounded-lg bg-emerald-50 text-emerald-700 text-label-sm font-label-sm tabular-nums">Renewed</span>`;
    }
    if (daysToExpiry < 0) {
      return `<span class="inline-block mt-1.5 px-2 py-0.5 rounded-lg bg-error-container text-on-error-container text-label-sm font-label-sm tabular-nums">Expired ${Math.abs(daysToExpiry)}d ago</span>`;
    }
    if (daysToExpiry === 0) {
      return `<span class="inline-block mt-1.5 px-2 py-0.5 rounded-lg bg-error-container text-on-error-container text-label-sm font-label-sm tabular-nums">Expires Today</span>`;
    }
    if (daysToExpiry <= 60) {
      return `<span class="inline-block mt-1.5 px-2 py-0.5 rounded-lg bg-amber-50 text-amber-800 border border-amber-200/70 text-label-sm font-label-sm tabular-nums">${daysToExpiry} days left</span>`;
    }
    return `<span class="inline-block mt-1.5 px-2 py-0.5 rounded-lg bg-surface-container-high text-on-surface-variant text-label-sm font-label-sm tabular-nums">${daysToExpiry} days left</span>`;
  }

  function getCategoryBadgeClasses(category) {
    switch (category) {
      case 'Health Insurance':
      case 'GMC Insurance':
        return 'bg-primary-fixed text-on-primary-fixed-variant';
      case 'Life Insurance':
      case 'GTL Insurance':
      case 'GPA Insurance':
        return 'bg-tertiary-fixed text-on-tertiary-fixed-variant';
      case 'Marine Insurance':
        return 'bg-sky-100 text-sky-900';
      case 'Motor Insurance':
        return 'bg-surface-container-high text-primary';
      default:
        return 'bg-slate-100 text-slate-700';
    }
  }

  // ---------- Data Loading ----------

  async function loadDashboardData() {
    state.loading = true;
    state.dashboardError = '';
    render();
    try {
      const res = await apiFetch('/policies');
      const data = await res.json();
      if (!res.ok) {
        state.dashboardError = data?.message || 'Unable to load your policy portfolio.';
        state.loading = false;
        render();
        return;
      }
      if (data.client) {
        state.account = data.client;
        localStorage.setItem(STORAGE_CLIENT_KEY, JSON.stringify(data.client));
      }
      state.summary = data.summary || {
        totalPolicies: 0,
        activePolicies: 0,
        upcomingRenewals60Days: 0,
        expiredPolicies: 0,
        totalAnnualPremium: 0
      };
      state.policies = Array.isArray(data.policies) ? data.policies : [];
      state.loading = false;
      render();
    } catch (err) {
      if (err && err.message === 'Unauthorized') return;
      state.dashboardError = 'Unable to connect to the server. Please try again in a moment.';
      state.loading = false;
      render();
    }
  }

  async function openPolicyDetail(policyId, pushHistory = true) {
    if (pushHistory) {
      const targetHash = '#policy/' + encodeURIComponent(policyId);
      if (window.location.hash !== targetHash) {
        if (!window.location.hash || window.location.hash === '#') {
          history.replaceState({ view: 'dashboard' }, '', '#policies');
        }
        history.pushState({ view: 'details', policyId: String(policyId) }, '', targetHash);
      }
      state.openedFromDashboard = true;
    }
    state.view = 'details';
    state.selectedPolicyId = policyId;
    state.selectedPolicyDetail = null;
    state.detailLoading = true;
    state.detailError = '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
    render();

    try {
      const res = await apiFetch('/policies/' + encodeURIComponent(policyId));
      const data = await res.json();
      if (!res.ok) {
        state.detailError = data?.message || 'Unable to load policy details.';
        state.detailLoading = false;
        render();
        return;
      }
      state.selectedPolicyDetail = data;
      state.detailLoading = false;
      render();
    } catch (err) {
      if (err && err.message === 'Unauthorized') return;
      state.detailError = 'Failed to fetch policy details. Please try again.';
      state.detailLoading = false;
      render();
    }
  }

  async function downloadDocument(policyId, docType, policyNumber) {
    const label = docType === 'payment' ? 'Payment Receipt' : 'Policy Copy';
    showToast(`Downloading ${label}...`);
    try {
      const res = await apiFetch(`/policies/${encodeURIComponent(policyId)}/document?type=${encodeURIComponent(docType)}`, {
        headers: { 'Accept': '*/*' }
      });
      if (!res.ok) {
        showToast(`${label} is not available for download yet.`, true);
        return;
      }
      const blob = await res.blob();
      let filename = `${label.replace(/\s+/g, '_')}_${(policyNumber || policyId).toString().replace(/[^a-zA-Z0-9._-]/g, '_')}.pdf`;
      const disp = res.headers.get('Content-Disposition');
      if (disp) {
        const match = disp.match(/filename="([^"]+)"/i);
        if (match && match[1]) filename = match[1];
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      showToast(`Downloaded ${filename}`);
    } catch (err) {
      if (err && err.message === 'Unauthorized') return;
      showToast(`Failed to download ${label}.`, true);
    }
  }

  function downloadPortfolioCsv() {
    const policies = getFilteredPolicies();
    if (!policies.length) {
      showToast('No policies match the current filters to export.', true);
      return;
    }
    const headers = [
      'Policy Number',
      'Customer Code',
      'Policy Holder',
      'Category',
      'Insurance Type',
      'Insurance Company',
      'Product Name',
      'Policy Start Date',
      'Policy Expiry Date',
      'Days To Expiry',
      'Latest Premium (INR)',
      'Sum Insured (INR)',
      'Live Status',
      'Endorsements Count',
      'Relationship Manager',
      'RM Email',
      'Vehicle Reg No'
    ];
    const csvEscape = (v) => {
      if (v === null || v === undefined) return '""';
      const s = String(v).replace(/"/g, '""');
      return `"${s}"`;
    };
    const rows = [headers.map(csvEscape).join(',')];
    for (const p of policies) {
      rows.push([
        p.policyNumber,
        p.customerCode,
        p.policyHolderName,
        p.category,
        p.type,
        p.insuranceName,
        p.productName,
        p.policyStartDate || '',
        p.expiryDate || '',
        p.daysToExpiry ?? '',
        p.premium ?? '',
        p.sumInsured ?? '',
        p.liveStatus || '',
        p.endorsementCount ?? 0,
        p.rmName || '',
        p.rmEmail || '',
        p.vehicleRegNo || ''
      ].map(csvEscape).join(','));
    }
    const csvContent = '\uFEFF' + rows.join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const code = (state.account?.customerCode || 'Portfolio').replace(/[^a-zA-Z0-9_-]/g, '');
    const fileName = `${code}_Insurance_Portfolio.csv`;
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`Exported ${policies.length} policies to ${fileName}`);
  }

  function getFilteredPolicies() {
    const q = (state.searchQuery || '').trim().toLowerCase();
    return (state.policies || []).filter((p) => {
      if (state.kpiQuickFilter === 'ACTIVE' && p.liveStatus === 'Expired') return false;
      if (state.kpiQuickFilter === 'UPCOMING') {
        const d = p.daysToExpiry;
        if (p.liveStatus === 'Expired' || p.liveStatus === 'Renewed' || d === null || d === undefined || d < 0 || d > 60) {
          return false;
        }
      }
      if (state.kpiQuickFilter === 'EXPIRED' && p.liveStatus !== 'Expired') return false;

      if (state.activeCategory !== 'All' && p.category !== state.activeCategory) {
        return false;
      }
      if (state.statusFilter !== 'All' && p.liveStatus !== state.statusFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          p.policyNumber,
          p.insuranceName,
          p.productName,
          p.type,
          p.category,
          p.policyHolderName,
          p.vehicleRegNo,
          p.vehicleModel,
          p.branch,
          p.liveStatus
        ].filter(Boolean).join(' ').toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }

  // ---------- Shared Navbar & Footer ----------

  function renderTopNavbar() {
    const clientName = state.account?.clientName || 'Client Account';
    const customerCode = state.account?.customerCode || '';
    const initials = getInitials(clientName);
    return `
      <header class="sticky top-0 z-30 w-full backdrop-blur-md border-b border-[#dbe4f3]" style="background: linear-gradient(90deg, rgba(255,255,255,0.98) 0%, rgba(246,249,255,0.97) 60%, rgba(239,245,255,0.98) 100%); box-shadow: 0 2px 14px rgba(0, 21, 61, 0.05);">
        <div class="h-[3px] w-full" style="background: linear-gradient(90deg, #003b8e 0%, #0051d5 55%, #d9383e 100%);"></div>
        <div class="flex flex-wrap justify-between items-center w-full max-w-7xl mx-auto px-4 sm:px-8 py-3 gap-4">
          <!-- Brand Lockup with White Logo Tile, Subtitle + Divider & Client Portal Pill -->
          <button type="button" id="brand-home-btn" class="inline-flex items-center gap-3 text-left focus:outline-none group">
            <div class="w-11 h-11 rounded-xl bg-white border border-outline-variant/60 p-0.5 overflow-hidden flex items-center justify-center shadow-sm shrink-0">
              <img src="shareindia-logo.png" alt="Share India Insurance" class="w-full h-full object-contain scale-110 transition-transform duration-150 group-hover:scale-115" />
            </div>
            <div class="flex items-center gap-3">
              <div class="flex flex-col">
                <span class="font-display-lg text-[21px] sm:text-[23px] font-extrabold tracking-tight leading-tight">
                  <span style="color: #003b8e;">Share</span> <span style="color: #d9383e;">India</span> <span style="color: #003b8e;">Insurance</span>
                </span>
                <span class="text-label-md font-label-md text-on-surface-variant">Official Client Policy Portal</span>
              </div>
              <span class="hidden sm:inline-block h-7 w-px bg-outline-variant/80"></span>
              <span class="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1 pill-round bg-[#eef4ff] text-[#003b8e] border border-[#d0e0ff] text-[11px] font-bold tracking-wider uppercase">
                <span class="w-1.5 h-1.5 circle-round bg-[#0051d5]"></span>
                Client Portal
              </span>
            </div>
          </button>

          <!-- Clean Executive Account Controls -->
          <div class="flex items-center gap-3 sm:gap-4">
            <div class="hidden md:flex items-center gap-2.5" title="${esc(clientName)} (${esc(customerCode)})">
              <div class="w-9 h-9 circle-round text-white font-display-lg text-[13px] font-bold flex items-center justify-center shadow-sm shrink-0" style="background: linear-gradient(135deg, #003b8e 0%, #0051d5 100%);">
                ${esc(initials)}
              </div>
              <div class="flex flex-col leading-tight">
                <span class="text-[13.5px] font-bold text-primary max-w-[200px] truncate">${esc(clientName)}</span>
                ${customerCode ? `<span class="text-[11px] font-semibold text-secondary tabular-nums tracking-wide">${esc(customerCode)}</span>` : ''}
              </div>
            </div>

            <span class="hidden md:inline-block h-7 w-px bg-outline-variant/70"></span>

            <div class="flex items-center gap-2">
              <button type="button" id="open-change-pwd-btn"
                      class="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-[13px] font-semibold text-[#243b6b] hover:bg-[#e8f0fe] hover:text-[#003b8e] transition-colors duration-150">
                <span class="material-symbols-outlined text-[18px]">lock_reset</span>
                <span class="hidden sm:inline">Change Password</span>
              </button>
              <button type="button" id="sign-out-btn"
                      class="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#fff1f2] text-[#c81e2b] border border-[#fecdd3] hover:bg-[#d9383e] hover:border-[#d9383e] hover:text-white text-[13px] font-semibold transition-all duration-150">
                <span class="material-symbols-outlined text-[17px]">logout</span>
                <span>Sign Out</span>
              </button>
            </div>
          </div>
        </div>
      </header>
    `;
  }

  function renderFooter() {
    return `
      <footer class="bg-surface-container-lowest border-t border-outline-variant/70 mt-auto">
        <div class="flex flex-col sm:flex-row justify-between items-center w-full max-w-7xl mx-auto px-4 sm:px-8 py-6 gap-4">
          <span class="text-body-sm font-body-sm text-on-surface-variant">© Share India Insurance Brokers Pvt. Ltd. All rights reserved.</span>
          <div class="flex flex-wrap items-center gap-6">
            <a class="text-label-md font-label-md text-primary hover:text-secondary transition-colors duration-150" href="mailto:communication.renewal@shareindia.co.in">communication.renewal@shareindia.co.in</a>
            <span class="text-label-sm font-label-sm text-on-surface-variant">client.shareindiainsurance.com</span>
          </div>
        </div>
      </footer>
    `;
  }

  // ---------- Screen 1: Stitch Login Screen ----------

  function renderLoginView() {
    document.title = 'Client Sign In — Share India Insurance Brokers Pvt. Ltd.';
    const premiumDisplay = state.loading ? '…' : formatINR(summary.totalAnnualPremium, 0);
    const premiumCompact = state.loading ? '' : formatCompactINR(summary.totalAnnualPremium);
    const premiumSizeCls = premiumDisplay.length >= 14
      ? 'text-[19px] xl:text-[21px] leading-tight'
      : (premiumDisplay.length >= 11 ? 'text-[22px] xl:text-[24px] leading-tight' : 'text-[26px] xl:text-[28px] leading-tight');

    appEl.innerHTML = `
      <div class="min-h-screen flex flex-col lg:flex-row w-full fade-in">
        <!-- Left Hero Panel -->
        <section class="relative w-full lg:w-1/2 bg-gradient-to-br from-primary-container via-primary-container to-primary text-on-primary flex flex-col justify-between p-8 sm:p-12 lg:p-16 overflow-hidden">
          <div class="pointer-events-none absolute -top-24 -right-24 opacity-5 select-none">
            <span class="material-symbols-outlined text-[380px]">shield</span>
          </div>
          <div class="pointer-events-none absolute -bottom-28 -left-20 opacity-5 select-none">
            <span class="material-symbols-outlined text-[320px]">verified_user</span>
          </div>

          <div class="relative z-10 flex flex-wrap items-center justify-between gap-4">
            <div class="inline-flex items-center gap-3 bg-white px-4 py-2.5 rounded-xl shadow-md">
              <div class="w-11 h-11 rounded-lg bg-white overflow-hidden flex items-center justify-center shrink-0">
                <img src="shareindia-logo.png" alt="Share India Insurance" class="w-full h-full object-contain scale-110" />
              </div>
              <div>
                <span class="font-display-lg text-[21px] sm:text-[23px] font-extrabold tracking-tight block leading-tight">
                  <span style="color: #003b8e;">Share</span> <span style="color: #d9383e;">India</span> <span style="color: #003b8e;">Insurance</span>
                </span>
                <span class="font-label-sm text-label-sm text-on-surface-variant block mt-0.5">Brokers Pvt. Ltd.</span>
              </div>
            </div>
            <span class="inline-flex items-center gap-1.5 px-3 py-1 pill-round bg-on-primary/10 border border-on-primary/15 font-label-sm text-label-sm text-primary-fixed">
              <span class="w-1.5 h-1.5 circle-round bg-secondary-fixed"></span>
              Official Client Portal
            </span>
          </div>

          <div class="relative z-10 my-12 lg:my-auto max-w-xl">
            <h1 class="font-display-lg-mobile text-display-lg-mobile lg:font-display-lg lg:text-display-lg text-on-primary mb-5">
              Manage All Your Insurance Policies in One Place
            </h1>
            <p class="font-body-lg text-body-lg text-primary-fixed mb-10">
              Access real-time policy status, renewal progress, endorsement history, and official policy documents using the credentials provided by your Share India account team.
            </p>
            <div class="space-y-5">
              <div class="flex items-start gap-4">
                <div class="w-10 h-10 rounded-xl bg-on-primary/10 border border-on-primary/15 flex items-center justify-center shrink-0">
                  <span class="material-symbols-outlined text-primary-fixed">layers</span>
                </div>
                <div>
                  <h2 class="font-title-md text-title-md text-on-primary">Multi-Policy Portfolio View</h2>
                  <p class="font-body-sm text-body-sm text-primary-fixed-dim mt-0.5">All corporate &amp; group policies linked under your single Customer Code</p>
                </div>
              </div>
              <div class="flex items-start gap-4">
                <div class="w-10 h-10 rounded-xl bg-on-primary/10 border border-on-primary/15 flex items-center justify-center shrink-0">
                  <span class="material-symbols-outlined text-primary-fixed">update</span>
                </div>
                <div>
                  <h2 class="font-title-md text-title-md text-on-primary">Real-Time Renewal &amp; Endorsement Updates</h2>
                  <p class="font-body-sm text-body-sm text-primary-fixed-dim mt-0.5">Track active coverage, live renewal progress, and mid-term endorsements</p>
                </div>
              </div>
              <div class="flex items-start gap-4">
                <div class="w-10 h-10 rounded-xl bg-on-primary/10 border border-on-primary/15 flex items-center justify-center shrink-0">
                  <span class="material-symbols-outlined text-primary-fixed">download</span>
                </div>
                <div>
                  <h2 class="font-title-md text-title-md text-on-primary">Instant Policy Document Downloads</h2>
                  <p class="font-body-sm text-body-sm text-primary-fixed-dim mt-0.5">Retrieve official policy copies, schedules, and payment receipts anytime</p>
                </div>
              </div>
            </div>
          </div>

          <div class="relative z-10 pt-6 border-t border-on-primary/10 flex items-center justify-between">
            <span class="font-label-md text-label-md text-primary-fixed-dim">client.shareindiainsurance.com</span>
            <span class="font-label-sm text-label-sm text-primary-fixed-dim">IRDAI Licensed Broker</span>
          </div>
        </section>

        <!-- Right Sign-In Card Panel -->
        <main class="w-full lg:w-1/2 bg-background flex items-center justify-center p-6 sm:p-12 lg:p-16">
          <div class="w-full max-w-md bg-surface-container-lowest border border-outline-variant rounded-full p-8 sm:p-10 shadow-sm">
            <div class="mb-7">
              <h2 class="font-headline-lg text-headline-lg text-primary mb-2">Client Sign In</h2>
              <p class="font-body-md text-body-md text-on-surface-variant">
                Enter the Login ID and Password provided by your Share India Insurance administrator
              </p>
            </div>

            ${state.loginError ? `
              <div class="mb-5 flex items-start gap-2.5 rounded-xl bg-error-container text-on-error-container px-4 py-3 font-body-sm text-body-sm border border-error/20">
                <span class="material-symbols-outlined text-[18px] shrink-0 mt-0.5">error</span>
                <span>${esc(state.loginError)}</span>
              </div>
            ` : ''}

            <form class="space-y-5" id="loginForm">
              <div>
                <label class="block font-label-lg text-label-lg text-on-surface mb-2" for="loginId">Client Login ID</label>
                <div class="relative">
                  <span class="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px] pointer-events-none">person</span>
                  <input autocomplete="username" id="loginId" name="loginId" type="text" required
                         class="w-full bg-surface-container-lowest border border-outline-variant rounded-xl pl-11 pr-4 py-2.5 font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 transition-colors"
                         placeholder="e.g. SIIBPL08839 or assigned Login ID" />
                </div>
              </div>

              <div>
                <label class="block font-label-lg text-label-lg text-on-surface mb-2" for="password">Password</label>
                <div class="relative">
                  <span class="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px] pointer-events-none">lock</span>
                  <input autocomplete="current-password" id="password" name="password" type="password" required
                         class="w-full bg-surface-container-lowest border border-outline-variant rounded-xl pl-11 pr-11 py-2.5 font-body-md text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:border-secondary focus:ring-2 focus:ring-secondary/20 transition-colors"
                         placeholder="Enter your password" />
                  <button aria-label="Show password" id="togglePassword" type="button"
                          class="absolute right-3 top-1/2 -translate-y-1/2 text-on-surface-variant hover:text-primary p-1 rounded-lg transition-colors">
                    <span class="material-symbols-outlined text-[20px]" id="toggleIcon">visibility</span>
                  </button>
                </div>
              </div>

              <div class="pt-2">
                <button id="loginSubmitBtn" type="submit"
                        class="w-full bg-secondary hover:bg-secondary-container text-on-secondary font-title-md text-title-md py-3 px-4 rounded-xl transition-colors focus:outline-none focus:ring-2 focus:ring-secondary focus:ring-offset-2 flex items-center justify-center gap-2 disabled:opacity-60">
                  <span>Sign In to Client Portal</span>
                  <span class="material-symbols-outlined text-[18px]">arrow_forward</span>
                </button>
              </div>
            </form>

            <div class="mt-6 flex items-center justify-center gap-2 text-on-surface-variant">
              <span class="material-symbols-outlined text-[16px] text-secondary">verified_user</span>
              <span class="font-label-md text-label-md">Protected Portal • Read-Only Policy Access</span>
            </div>

            <div class="mt-8 pt-6 border-t border-outline-variant text-center">
              <p class="font-body-sm text-body-sm text-on-surface-variant">
                Need login credentials or help? Contact
                <a class="text-secondary hover:text-on-secondary-fixed-variant font-medium underline underline-offset-2 transition-colors" href="mailto:communication.renewal@shareindia.co.in">
                  communication.renewal@shareindia.co.in
                </a>
              </p>
            </div>
          </div>
        </main>
      </div>
    `;

    // Wire Login Events
    const toggleBtn = document.getElementById('togglePassword');
    const pwdInput = document.getElementById('password');
    const toggleIcon = document.getElementById('toggleIcon');
    toggleBtn?.addEventListener('click', () => {
      const isPwd = pwdInput.type === 'password';
      pwdInput.type = isPwd ? 'text' : 'password';
      toggleIcon.textContent = isPwd ? 'visibility_off' : 'visibility';
    });

    const form = document.getElementById('loginForm');
    form?.addEventListener('submit', async (e) => {
      e.preventDefault();
      const loginId = (document.getElementById('loginId').value || '').trim();
      const password = document.getElementById('password').value || '';
      if (!loginId || !password) {
        state.loginError = 'Please enter both Login ID and Password.';
        render();
        return;
      }

      const btn = document.getElementById('loginSubmitBtn');
      btn.disabled = true;
      btn.innerHTML = `<span>Signing In...</span>`;
      state.loginError = '';

      try {
        const res = await fetch(API_BASE + '/auth/login', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
          body: JSON.stringify({ loginId, password })
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          state.loginError = data?.message || 'Invalid Login ID or Password.';
          render();
          return;
        }
        saveSession(data.token, data.account);
        state.view = 'dashboard';
        state.activeCategory = 'All';
        state.statusFilter = 'All';
        state.kpiQuickFilter = 'ALL';
        state.searchQuery = '';
        state.currentPage = 1;
        history.replaceState({ view: 'dashboard' }, '', '#policies');
        if (data.portfolio && Array.isArray(data.portfolio.policies)) {
          state.summary = data.portfolio.summary || null;
          state.policies = data.portfolio.policies;
          state.loading = false;
          state.dashboardError = '';
          render();
        } else {
          await loadDashboardData();
        }
      } catch {
        state.loginError = 'Could not reach the portal server. Please check your connection and try again.';
        render();
      }
    });
  }

  // ---------- Screen 2: Stitch Client Portfolio Dashboard ----------

  function renderDashboardView() {
    const clientName = state.account?.clientName || 'Valued Client';
    const customerCode = state.account?.customerCode || '';
    document.title = `${clientName} — Share India Insurance Client Portal`;

    const summary = state.summary || {
      totalPolicies: 0,
      activePolicies: 0,
      upcomingRenewals60Days: 0,
      expiredPolicies: 0,
      totalAnnualPremium: 0
    };

    // Count policies per category for pill badges
    const catCounts = {};
    for (const p of state.policies || []) {
      const cat = p.category || 'Commercial Insurance';
      catCounts[cat] = (catCounts[cat] || 0) + 1;
    }

    const filtered = getFilteredPolicies();
    const totalFiltered = filtered.length;
    const totalPages = Math.max(1, Math.ceil(totalFiltered / state.pageSize));
    if (state.currentPage > totalPages) state.currentPage = totalPages;
    if (state.currentPage < 1) state.currentPage = 1;
    const startIdx = (state.currentPage - 1) * state.pageSize;
    const pageRows = filtered.slice(startIdx, startIdx + state.pageSize);
    const showingStart = totalFiltered === 0 ? 0 : startIdx + 1;
    const showingEnd = Math.min(startIdx + state.pageSize, totalFiltered);

    const categoryPillsHtml = CATEGORIES.map((c) => {
      const count = c.key === 'All' ? (state.policies || []).length : (catCounts[c.key] || 0);
      const isActive = state.activeCategory === c.key;
      const cls = isActive
        ? 'bg-primary-container text-on-primary shadow-sm'
        : 'bg-surface-container-low text-on-surface-variant hover:bg-surface-container-high hover:text-primary';
      return `
        <button type="button" data-category="${esc(c.key)}"
                class="category-pill inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-label-lg font-label-lg transition-colors duration-150 ${cls}">
          <span>${esc(c.label)}</span>
          <span class="text-label-sm font-label-sm px-1.5 py-0.25 rounded-lg ${isActive ? 'bg-on-primary/15 text-on-primary' : 'bg-surface-container-high text-on-surface-variant'} tabular-nums">${count}</span>
        </button>
      `;
    }).join('');

    let tableBodyHtml = '';
    if (state.loading) {
      tableBodyHtml = `
        <tr>
          <td colspan="6" class="px-6 py-16 text-center">
            <div class="inline-flex flex-col items-center gap-3 text-on-surface-variant">
              <div class="spinner-ring"></div>
              <span class="font-body-md text-body-md">Loading your policy portfolio...</span>
            </div>
          </td>
        </tr>
      `;
    } else if (state.dashboardError) {
      tableBodyHtml = `
        <tr>
          <td colspan="6" class="px-6 py-12 text-center">
            <div class="inline-flex flex-col items-center gap-3 text-error">
              <span class="material-symbols-outlined text-[36px]">cloud_off</span>
              <p class="font-title-md text-title-md">${esc(state.dashboardError)}</p>
              <button type="button" id="retry-dashboard-btn" class="px-4 py-2 rounded-xl bg-secondary text-on-secondary font-label-lg text-label-lg">Retry</button>
            </div>
          </td>
        </tr>
      `;
    } else if (filtered.length === 0) {
      tableBodyHtml = `
        <tr>
          <td colspan="6" class="px-6 py-14 text-center">
            <div class="inline-flex flex-col items-center gap-2 text-on-surface-variant">
              <span class="material-symbols-outlined text-[40px] opacity-50">folder_off</span>
              <p class="font-title-md text-title-md text-primary">No matching policies found</p>
              <p class="font-body-sm text-body-sm">Try clearing your search query or selecting "All Policies".</p>
              ${(state.activeCategory !== 'All' || state.statusFilter !== 'All' || state.searchQuery || state.kpiQuickFilter !== 'ALL') ? `
                <button type="button" id="reset-filters-btn" class="mt-2 px-4 py-1.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-secondary font-label-lg text-label-lg hover:bg-surface-container-low">
                  Reset Filters
                </button>
              ` : ''}
            </div>
          </td>
        </tr>
      `;
    } else {
      tableBodyHtml = pageRows.map((p) => {
        const startStr = p.policyStartDate ? formatDate(p.policyStartDate) : '—';
        const endStr = p.expiryDate ? formatDate(p.expiryDate) : '—';
        const catBadgeCls = getCategoryBadgeClasses(p.category);
        const vehicleMeta = p.vehicleRegNo ? ` • ${p.vehicleRegNo}` : '';
        const showHolderSub = p.policyHolderName
          && p.policyHolderName.trim().toLowerCase() !== (clientName || '').trim().toLowerCase();
        return `
          <tr class="policy-row hover:bg-surface-container-low/60 transition-colors duration-150 cursor-pointer" data-policy-id="${p.id}">
            <td class="px-6 py-4 align-top">
              <div class="text-title-md font-title-md text-primary tabular-nums">${esc(p.policyNumber)}</div>
              ${showHolderSub ? `
                <div class="text-body-sm font-body-sm text-on-surface-variant mt-0.5 truncate max-w-[230px]" title="${esc(p.policyHolderName)}">
                  Insured: ${esc(p.policyHolderName)}
                </div>
              ` : ''}
              ${p.endorsementCount > 0 ? `
                <span class="inline-flex items-center gap-1 mt-1.5 px-2 py-0.5 rounded-lg bg-secondary-fixed text-on-secondary-fixed-variant text-label-sm font-label-sm">
                  <span class="material-symbols-outlined text-[13px]">edit_document</span>
                  ${p.endorsementCount} ${p.endorsementCount === 1 ? 'Endorsement' : 'Endorsements'}
                </span>
              ` : ''}
            </td>
            <td class="px-6 py-4 align-top">
              <span class="inline-block px-2 py-0.5 rounded-lg ${catBadgeCls} text-label-sm font-label-sm mb-1.5">${esc(p.type || p.category)}</span>
              <div class="text-title-md font-title-md text-on-surface">${esc(p.insuranceName || 'Insurer Pending')}</div>
              <div class="text-body-sm font-body-sm text-on-surface-variant">${esc((p.productName || p.type || '') + vehicleMeta)}</div>
            </td>
            <td class="px-6 py-4 align-top whitespace-nowrap">
              <div class="text-body-md font-body-md text-on-surface tabular-nums">${esc(startStr)} → ${esc(endStr)}</div>
              ${getDaysBadgeHtml(p.daysToExpiry, p.liveStatus)}
            </td>
            <td class="px-6 py-4 align-top text-right tabular-nums whitespace-nowrap">
              <div class="text-title-md font-title-md text-primary">${formatINR(p.premium, 0)}</div>
              <div class="text-body-sm font-body-sm text-on-surface-variant">${p.sumInsured ? 'SI: ' + formatINR(p.sumInsured, 0) : (p.idv ? 'IDV: ' + formatINR(p.idv, 0) : 'Annual Premium')}</div>
            </td>
            <td class="px-6 py-4 align-top whitespace-nowrap">
              ${getStatusPillHtml(p.liveStatus, p.liveStatusTone, p.liveStatus === 'Renewal In Progress' || p.liveStatus === 'Payment & Issuance')}
            </td>
            <td class="px-6 py-4 align-top text-right whitespace-nowrap">
              <div class="inline-flex items-center justify-end gap-2">
                <button type="button" data-view-id="${p.id}"
                        class="view-detail-btn px-3 py-1.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-primary text-label-md font-label-md hover:bg-surface-container-low hover:border-secondary transition-colors duration-150">
                  View Details
                </button>
                ${p.hasPolicyDocument ? `
                  <button type="button" data-download-id="${p.id}" data-policy-no="${esc(p.policyNumber)}"
                          class="download-pdf-btn p-1.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-secondary hover:bg-secondary-fixed transition-colors duration-150"
                          title="Download Official Policy Copy">
                    <span class="material-symbols-outlined text-[18px]">picture_as_pdf</span>
                  </button>
                ` : ''}
              </div>
            </td>
          </tr>
        `;
      }).join('');
    }

    const premiumDisplay = state.loading ? '…' : formatINR(summary.totalAnnualPremium, 0);
    const premiumCompact = state.loading ? '' : formatCompactINR(summary.totalAnnualPremium);
    const premiumSizeCls = premiumDisplay.length >= 14
      ? 'text-[19px] xl:text-[21px] leading-tight'
      : (premiumDisplay.length >= 11 ? 'text-[22px] xl:text-[24px] leading-tight' : 'text-[26px] xl:text-[28px] leading-tight');

    appEl.innerHTML = `
      ${renderTopNavbar()}
      <main class="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-8 space-y-6 fade-in">
        <!-- Welcome Hero Strip -->
        <section class="relative overflow-hidden flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5 rounded-full p-6 sm:p-7 shadow-md text-white" style="background: linear-gradient(115deg, #001946 0%, #0f295c 55%, #0b3c8a 100%);">
          <div class="pointer-events-none absolute -right-12 -top-12 opacity-[0.07] select-none">
            <span class="material-symbols-outlined text-[200px]">shield</span>
          </div>
          <div class="relative z-10 space-y-1.5">
            <div class="flex flex-wrap items-center gap-2.5">
              <span class="inline-flex items-center gap-1.5 px-2.5 py-0.5 pill-round bg-white/15 border border-white/20 text-primary-fixed text-[11px] font-semibold tracking-wide uppercase">
                Portfolio Overview
              </span>
              ${customerCode ? `<span class="px-2.5 py-0.5 pill-round bg-[#316bf3]/40 border border-white/25 text-white text-[11px] font-bold tabular-nums">${esc(customerCode)}</span>` : ''}
            </div>
            <h1 class="text-headline-lg font-headline-lg text-white">Welcome, ${esc(clientName)}</h1>
            <p class="text-body-md font-body-md text-primary-fixed/90 max-w-2xl">
              Track all your insurance policies, live renewal progress, endorsement history, and official policy copies in one place.
            </p>
          </div>
          <div class="relative z-10 flex flex-wrap items-center gap-2.5 flex-shrink-0">
            <button type="button" id="refresh-portfolio-btn"
                    class="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-white/25 bg-white/10 text-white text-label-lg font-label-lg hover:bg-white/20 transition-colors duration-150">
              <span class="material-symbols-outlined text-[18px]">refresh</span>
              <span>Refresh</span>
            </button>
          </div>
        </section>

        <!-- Five KPI Summary Cards -->
        <section class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_1fr_1.45fr] gap-4">
          <button type="button" data-kpi="ALL"
                  class="kpi-card-interactive text-left bg-surface-container-lowest border border-outline-variant/60 rounded-full p-5 shadow-sm flex flex-col justify-between gap-3 ${state.kpiQuickFilter === 'ALL' ? 'kpi-card-active' : ''}">
            <div class="flex items-center justify-between w-full">
              <span class="text-label-sm font-label-sm text-on-surface-variant uppercase">Total Policies</span>
              <span class="w-8 h-8 rounded-xl bg-surface-container-low text-primary flex items-center justify-center">
                <span class="material-symbols-outlined text-[18px]">folder_managed</span>
              </span>
            </div>
            <div class="text-display-lg font-display-lg text-primary-container tabular-nums">${state.loading ? '…' : summary.totalPolicies}</div>
          </button>

          <button type="button" data-kpi="ACTIVE"
                  class="kpi-card-interactive text-left bg-surface-container-lowest border border-outline-variant/60 rounded-full p-5 shadow-sm flex flex-col justify-between gap-3 ${state.kpiQuickFilter === 'ACTIVE' ? 'kpi-card-active' : ''}">
            <div class="flex items-center justify-between w-full">
              <span class="text-label-sm font-label-sm text-on-surface-variant uppercase">Active Policies</span>
              <span class="w-8 h-8 rounded-xl bg-secondary-fixed text-on-secondary-fixed-variant flex items-center justify-center">
                <span class="material-symbols-outlined text-[18px]">check_circle</span>
              </span>
            </div>
            <div class="text-display-lg font-display-lg text-secondary tabular-nums">${state.loading ? '…' : summary.activePolicies}</div>
          </button>

          <button type="button" data-kpi="UPCOMING"
                  class="kpi-card-interactive text-left bg-surface-container-lowest border border-outline-variant/60 rounded-full p-5 shadow-sm flex flex-col justify-between gap-3 ${state.kpiQuickFilter === 'UPCOMING' ? 'kpi-card-active' : ''}">
            <div class="flex items-center justify-between w-full">
              <span class="text-label-sm font-label-sm text-on-surface-variant uppercase">Renewals in 60 Days</span>
              <span class="w-8 h-8 rounded-xl bg-tertiary-fixed text-on-tertiary-fixed-variant flex items-center justify-center">
                <span class="material-symbols-outlined text-[18px]">schedule</span>
              </span>
            </div>
            <div class="text-display-lg font-display-lg text-on-tertiary-fixed-variant tabular-nums">${state.loading ? '…' : summary.upcomingRenewals60Days}</div>
          </button>

          <button type="button" data-kpi="EXPIRED"
                  class="kpi-card-interactive text-left bg-surface-container-lowest border border-outline-variant/60 rounded-full p-5 shadow-sm flex flex-col justify-between gap-3 ${state.kpiQuickFilter === 'EXPIRED' ? 'kpi-card-active' : ''}">
            <div class="flex items-center justify-between w-full">
              <span class="text-label-sm font-label-sm text-on-surface-variant uppercase">Expired / Action Needed</span>
              <span class="w-8 h-8 rounded-xl bg-error-container text-on-error-container flex items-center justify-center">
                <span class="material-symbols-outlined text-[18px]">warning</span>
              </span>
            </div>
            <div class="text-display-lg font-display-lg text-error tabular-nums">${state.loading ? '…' : summary.expiredPolicies}</div>
          </button>

          <div class="bg-surface-container-lowest border border-outline-variant/60 rounded-full p-5 shadow-sm flex flex-col justify-between gap-2.5 sm:col-span-2 lg:col-span-1">
            <div class="flex items-center justify-between gap-2">
              <span class="text-label-sm font-label-sm text-on-surface-variant uppercase">Total Annual Premium</span>
              <span class="w-8 h-8 rounded-xl bg-primary-fixed text-on-primary-fixed-variant flex items-center justify-center shrink-0">
                <span class="material-symbols-outlined text-[18px]">account_balance_wallet</span>
              </span>
            </div>
            <div>
              <div class="${premiumSizeCls} font-display-lg font-bold tracking-tight text-on-tertiary-fixed-variant tabular-nums whitespace-nowrap" title="${formatINR(summary.totalAnnualPremium, 2)}">${premiumDisplay}</div>
              ${premiumCompact ? `<div class="text-label-md font-label-md text-on-surface-variant mt-0.5 tabular-nums">${premiumCompact}</div>` : ''}
            </div>
          </div>
        </section>

        <!-- Filter & Search Toolbar Card -->
        <section class="bg-surface-container-lowest border border-outline-variant/60 rounded-full p-5 shadow-sm space-y-4">
          <div class="flex flex-wrap items-center gap-2" id="category-filters">
            ${categoryPillsHtml}
          </div>

          <div class="flex flex-col md:flex-row gap-3">
            <div class="relative flex-1">
              <span class="material-symbols-outlined absolute left-3.5 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]">search</span>
              <input id="policy-search" type="text" value="${esc(state.searchQuery)}"
                     class="w-full pl-10 pr-4 py-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-body-md font-body-md text-on-surface placeholder:text-on-surface-variant focus:border-secondary focus:ring-2 focus:ring-secondary/20 focus:outline-none"
                     placeholder="Search by Policy #, Insurer, Product, Vehicle Reg #..." />
            </div>
            <div class="w-full md:w-64">
              <select id="status-filter"
                      class="w-full px-3.5 py-2.5 rounded-xl border border-outline-variant bg-surface-container-lowest text-body-md font-body-md text-on-surface focus:border-secondary focus:ring-2 focus:ring-secondary/20 focus:outline-none">
                <option value="All" ${state.statusFilter === 'All' ? 'selected' : ''}>All Statuses</option>
                <option value="Active" ${state.statusFilter === 'Active' ? 'selected' : ''}>Active</option>
                <option value="Renewal Window Open" ${state.statusFilter === 'Renewal Window Open' ? 'selected' : ''}>Renewal Window Open</option>
                <option value="Renewal Due Soon" ${state.statusFilter === 'Renewal Due Soon' ? 'selected' : ''}>Renewal Due Soon</option>
                <option value="Renewal In Progress" ${state.statusFilter === 'Renewal In Progress' ? 'selected' : ''}>Renewal In Progress</option>
                <option value="Payment & Issuance" ${state.statusFilter === 'Payment & Issuance' ? 'selected' : ''}>Payment &amp; Issuance</option>
                <option value="Renewed" ${state.statusFilter === 'Renewed' ? 'selected' : ''}>Renewed</option>
                <option value="Expired" ${state.statusFilter === 'Expired' ? 'selected' : ''}>Expired</option>
              </select>
            </div>
          </div>
        </section>

        <!-- Main Policies Table Card -->
        <section class="bg-surface-container-lowest border border-outline-variant/60 rounded-full shadow-sm overflow-hidden">
          <div class="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 bg-surface-container-low/50 border-b border-outline-variant/50">
            <span class="font-label-lg text-label-lg text-on-surface-variant">
              Showing <strong class="text-primary tabular-nums">${showingStart}–${showingEnd}</strong> of <strong class="text-primary tabular-nums">${totalFiltered}</strong> policies${totalFiltered !== (state.policies || []).length ? ` <span class="text-on-surface-variant">(filtered from ${(state.policies || []).length})</span>` : ''}
            </span>
            <div class="flex items-center gap-3">
              ${(state.kpiQuickFilter !== 'ALL' || state.activeCategory !== 'All' || state.statusFilter !== 'All' || state.searchQuery) ? `
                <button type="button" id="clear-all-filters-inline" class="text-label-md font-label-md text-secondary hover:underline">Clear active filters</button>
              ` : ''}
              <div class="flex items-center gap-1.5 text-label-md font-label-md text-on-surface-variant">
                <span>Rows:</span>
                <select id="page-size-select" class="px-2 py-1 rounded-lg border border-outline-variant bg-surface-container-lowest text-primary text-label-md font-label-md focus:border-secondary focus:outline-none">
                  <option value="25" ${state.pageSize === 25 ? 'selected' : ''}>25</option>
                  <option value="50" ${state.pageSize === 50 ? 'selected' : ''}>50</option>
                  <option value="100" ${state.pageSize === 100 ? 'selected' : ''}>100</option>
                </select>
              </div>
            </div>
          </div>
          <div class="overflow-x-auto">
            <table class="w-full text-left border-collapse">
              <thead>
                <tr class="bg-surface-container-low border-b border-outline-variant/70">
                  <th class="px-6 py-3.5 text-label-sm font-label-sm text-on-surface-variant uppercase">Policy #</th>
                  <th class="px-6 py-3.5 text-label-sm font-label-sm text-on-surface-variant uppercase">Insurance Type &amp; Product</th>
                  <th class="px-6 py-3.5 text-label-sm font-label-sm text-on-surface-variant uppercase">Policy Period</th>
                  <th class="px-6 py-3.5 text-label-sm font-label-sm text-on-surface-variant uppercase text-right">Latest Premium &amp; Sum Insured</th>
                  <th class="px-6 py-3.5 text-label-sm font-label-sm text-on-surface-variant uppercase">Live Renewal Status</th>
                  <th class="px-6 py-3.5 text-label-sm font-label-sm text-on-surface-variant uppercase text-right">Actions</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-outline-variant/50">
                ${tableBodyHtml}
              </tbody>
            </table>
          </div>
          ${(!state.loading && totalPages > 1) ? `
            <div class="flex flex-wrap items-center justify-between gap-3 px-6 py-3.5 bg-surface-container-low/50 border-t border-outline-variant/50">
              <span class="font-label-md text-label-md text-on-surface-variant tabular-nums">
                Page <strong class="text-primary">${state.currentPage}</strong> of <strong class="text-primary">${totalPages}</strong>
              </span>
              <div class="inline-flex items-center gap-1.5">
                <button type="button" id="page-first-btn" ${state.currentPage <= 1 ? 'disabled' : ''}
                        class="px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-primary text-label-md font-label-md hover:bg-surface-container-low disabled:opacity-40 disabled:cursor-not-allowed">
                  First
                </button>
                <button type="button" id="page-prev-btn" ${state.currentPage <= 1 ? 'disabled' : ''}
                        class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-primary text-label-md font-label-md hover:bg-surface-container-low disabled:opacity-40 disabled:cursor-not-allowed">
                  <span class="material-symbols-outlined text-[16px]">chevron_left</span> Prev
                </button>
                <button type="button" id="page-next-btn" ${state.currentPage >= totalPages ? 'disabled' : ''}
                        class="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-primary text-label-md font-label-md hover:bg-surface-container-low disabled:opacity-40 disabled:cursor-not-allowed">
                  Next <span class="material-symbols-outlined text-[16px]">chevron_right</span>
                </button>
                <button type="button" id="page-last-btn" ${state.currentPage >= totalPages ? 'disabled' : ''}
                        class="px-2.5 py-1.5 rounded-lg border border-outline-variant bg-surface-container-lowest text-primary text-label-md font-label-md hover:bg-surface-container-low disabled:opacity-40 disabled:cursor-not-allowed">
                  Last
                </button>
              </div>
            </div>
          ` : ''}
        </section>
      </main>
      ${renderFooter()}
    `;

    bindCommonNavEvents();

    // Dashboard-specific events
    document.getElementById('refresh-portfolio-btn')?.addEventListener('click', () => loadDashboardData());
    document.getElementById('retry-dashboard-btn')?.addEventListener('click', () => loadDashboardData());

    const clearFilters = () => {
      state.activeCategory = 'All';
      state.statusFilter = 'All';
      state.kpiQuickFilter = 'ALL';
      state.searchQuery = '';
      state.currentPage = 1;
      render();
    };
    document.getElementById('reset-filters-btn')?.addEventListener('click', clearFilters);
    document.getElementById('clear-all-filters-inline')?.addEventListener('click', clearFilters);

    document.querySelectorAll('[data-kpi]').forEach((card) => {
      card.addEventListener('click', () => {
        const val = card.getAttribute('data-kpi');
        state.kpiQuickFilter = state.kpiQuickFilter === val ? 'ALL' : val;
        state.currentPage = 1;
        render();
      });
    });

    document.querySelectorAll('.category-pill').forEach((pill) => {
      pill.addEventListener('click', () => {
        state.activeCategory = pill.getAttribute('data-category');
        state.currentPage = 1;
        render();
      });
    });

    const searchInput = document.getElementById('policy-search');
    if (searchInput) {
      searchInput.addEventListener('input', (e) => {
        const pos = e.target.selectionStart;
        state.searchQuery = e.target.value;
        state.currentPage = 1;
        render();
        const nextInput = document.getElementById('policy-search');
        if (nextInput) {
          nextInput.focus();
          try { nextInput.setSelectionRange(pos, pos); } catch {}
        }
      });
    }

    document.getElementById('status-filter')?.addEventListener('change', (e) => {
      state.statusFilter = e.target.value;
      state.currentPage = 1;
      render();
    });

    document.getElementById('page-size-select')?.addEventListener('change', (e) => {
      state.pageSize = Number(e.target.value) || 25;
      state.currentPage = 1;
      render();
    });
    document.getElementById('page-first-btn')?.addEventListener('click', () => { state.currentPage = 1; render(); });
    document.getElementById('page-prev-btn')?.addEventListener('click', () => { if (state.currentPage > 1) { state.currentPage--; render(); } });
    document.getElementById('page-next-btn')?.addEventListener('click', () => { if (state.currentPage < totalPages) { state.currentPage++; render(); } });
    document.getElementById('page-last-btn')?.addEventListener('click', () => { state.currentPage = totalPages; render(); });

    document.querySelectorAll('.policy-row').forEach((row) => {
      row.addEventListener('click', (e) => {
        if (e.target.closest('.download-pdf-btn')) return;
        const id = row.getAttribute('data-policy-id');
        if (id) openPolicyDetail(id);
      });
    });

    document.querySelectorAll('.download-pdf-btn').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = btn.getAttribute('data-download-id');
        const no = btn.getAttribute('data-policy-no');
        downloadDocument(id, 'policy', no);
      });
    });
  }

  // ---------- Screen 3: Stitch Policy Details, Live Progress & Endorsement History ----------

  function renderDetailsView() {
    const p = state.selectedPolicyDetail;
    document.title = p ? `Policy ${p.policyNumber} | Share India Insurance Client Portal` : 'Policy Details | Share India Insurance';

    let contentHtml = '';
    if (state.detailLoading) {
      contentHtml = `
        <div class="bg-surface-container-lowest border border-outline-variant rounded-full p-16 text-center shadow-sm">
          <div class="inline-flex flex-col items-center gap-3 text-on-surface-variant">
            <div class="spinner-ring"></div>
            <span class="font-body-md text-body-md">Loading policy details and endorsement history...</span>
          </div>
        </div>
      `;
    } else if (state.detailError || !p) {
      contentHtml = `
        <div class="bg-surface-container-lowest border border-outline-variant rounded-full p-12 text-center shadow-sm space-y-3">
          <span class="material-symbols-outlined text-[40px] text-error">error_outline</span>
          <p class="font-title-lg text-title-lg text-primary">${esc(state.detailError || 'Policy not found.')}</p>
          <button type="button" id="error-back-btn" class="px-5 py-2.5 rounded-xl bg-secondary text-on-secondary font-title-md text-title-md">Back to All Policies</button>
        </div>
      `;
    } else {
      const steps = Array.isArray(p.progressSteps) ? p.progressSteps : [];
      const stepsHtml = steps.map((step, idx) => {
        const isLast = idx === steps.length - 1;
        const connectorCls = step.state === 'completed' ? 'bg-secondary' : 'bg-outline-variant';

        let circleHtml = '';
        let titleCls = 'text-on-surface-variant';
        let statusTagHtml = `<p class="font-label-sm text-label-sm text-on-surface-variant mt-0.5">Upcoming</p>`;
        let wrapperOpacity = 'opacity-75';

        if (step.state === 'completed') {
          wrapperOpacity = '';
          titleCls = 'text-primary';
          circleHtml = `
            <div class="relative z-10 w-8 h-8 circle-round bg-secondary text-on-secondary flex items-center justify-center shrink-0 shadow-sm">
              <span class="material-symbols-outlined text-[18px]">check</span>
            </div>
          `;
          statusTagHtml = `<p class="font-label-sm text-label-sm text-secondary mt-0.5">Completed ✓</p>`;
        } else if (step.state === 'current') {
          wrapperOpacity = '';
          titleCls = 'text-secondary';
          circleHtml = `
            <div class="relative z-10 w-8 h-8 circle-round bg-secondary-fixed text-secondary border-2 border-secondary flex items-center justify-center shrink-0 shadow-sm">
              <span class="w-2.5 h-2.5 circle-round bg-secondary"></span>
            </div>
          `;
          statusTagHtml = `<p class="font-label-sm text-label-sm text-on-secondary-fixed-variant mt-0.5">Current Stage</p>`;
        } else {
          circleHtml = `
            <div class="relative z-10 w-8 h-8 circle-round bg-surface-container-low border border-outline-variant text-on-surface-variant flex items-center justify-center shrink-0">
              <span class="font-label-md text-label-md">${step.stepNumber}</span>
            </div>
          `;
        }

        return `
          <div class="relative flex md:flex-col items-start md:items-center gap-3 md:gap-2.5 text-left md:text-center ${wrapperOpacity}">
            ${!isLast ? `<div class="hidden md:block absolute top-4 left-1/2 w-full h-0.5 ${connectorCls}"></div>` : ''}
            ${circleHtml}
            <div class="${step.state === 'current' ? 'bg-surface-container-low md:bg-transparent p-2.5 md:p-0 rounded-xl w-full' : ''}">
              <p class="font-title-md text-title-md ${titleCls}">${step.stepNumber}. ${esc(step.title)}</p>
              ${statusTagHtml}
              <p class="font-body-sm text-body-sm text-on-surface-variant mt-1">${esc(step.subtitle || '')}</p>
            </div>
          </div>
        `;
      }).join('');

      const hasMotorDetails = Boolean(p.vehicleRegNo || p.vehicleModel || p.vehicleType || p.mfgYear || p.idv || p.odAmount || p.tpAmount);
      const motorHtml = hasMotorDetails ? `
        <div class="mt-5 pt-4 border-t border-outline-variant">
          <div class="flex items-center gap-2 mb-3">
            <span class="material-symbols-outlined text-[18px] text-secondary">directions_car</span>
            <h3 class="font-title-md text-title-md text-primary">Motor Vehicle Coverage Details</h3>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-surface-container-low rounded-xl p-4">
            ${p.vehicleRegNo ? `<div><span class="block font-label-sm text-label-sm text-on-surface-variant uppercase">Registration #</span><span class="font-title-md text-title-md text-primary tabular-nums">${esc(p.vehicleRegNo)}</span></div>` : ''}
            ${p.vehicleModel ? `<div><span class="block font-label-sm text-label-sm text-on-surface-variant uppercase">Vehicle Model</span><span class="font-title-md text-title-md text-on-surface">${esc(p.vehicleModel)}</span></div>` : ''}
            ${p.vehicleType ? `<div><span class="block font-label-sm text-label-sm text-on-surface-variant uppercase">Vehicle Type</span><span class="font-title-md text-title-md text-on-surface">${esc(p.vehicleType)}</span></div>` : ''}
            ${p.mfgYear ? `<div><span class="block font-label-sm text-label-sm text-on-surface-variant uppercase">Mfg Year</span><span class="font-title-md text-title-md text-on-surface tabular-nums">${esc(p.mfgYear)}</span></div>` : ''}
            ${p.idv ? `<div><span class="block font-label-sm text-label-sm text-on-surface-variant uppercase">IDV</span><span class="font-title-md text-title-md text-primary tabular-nums">${formatINR(p.idv, 0)}</span></div>` : ''}
            ${p.odAmount ? `<div><span class="block font-label-sm text-label-sm text-on-surface-variant uppercase">OD Premium</span><span class="font-title-md text-title-md text-on-surface tabular-nums">${formatINR(p.odAmount, 2)}</span></div>` : ''}
            ${p.tpAmount ? `<div><span class="block font-label-sm text-label-sm text-on-surface-variant uppercase">TP Premium</span><span class="font-title-md text-title-md text-on-surface tabular-nums">${formatINR(p.tpAmount, 2)}</span></div>` : ''}
          </div>
        </div>
      ` : '';

      const paymentHtml = p.paymentSummary ? `
        <div class="mt-5 pt-4 border-t border-outline-variant">
          <div class="flex items-center gap-2 mb-3">
            <span class="material-symbols-outlined text-[18px] text-secondary">payments</span>
            <h3 class="font-title-md text-title-md text-primary">Recorded Payment Confirmation</h3>
          </div>
          <div class="grid grid-cols-1 sm:grid-cols-2 gap-3 bg-surface-container-low rounded-xl p-4">
            ${p.paymentSummary.mode ? `<div><span class="block font-label-sm text-label-sm text-on-surface-variant uppercase">Payment Mode</span><span class="font-title-md text-title-md text-on-surface">${esc(p.paymentSummary.mode)}</span></div>` : ''}
            ${p.paymentSummary.date ? `<div><span class="block font-label-sm text-label-sm text-on-surface-variant uppercase">Payment Date</span><span class="font-title-md text-title-md text-on-surface tabular-nums">${formatDate(p.paymentSummary.date)}</span></div>` : ''}
            ${p.paymentSummary.amount ? `<div><span class="block font-label-sm text-label-sm text-on-surface-variant uppercase">Amount Paid</span><span class="font-title-md text-title-md text-primary tabular-nums">${formatINR(p.paymentSummary.amount, 2)}</span></div>` : ''}
            ${p.paymentSummary.reference ? `<div><span class="block font-label-sm text-label-sm text-on-surface-variant uppercase">Reference / UTR</span><span class="font-title-md text-title-md text-on-surface tabular-nums">${esc(p.paymentSummary.reference)}</span></div>` : ''}
          </div>
        </div>
      ` : '';

      const endData = p.endorsements || { count: 0, history: [] };
      const endHistory = Array.isArray(endData.history) ? endData.history : [];
      const endorsementsTableHtml = endHistory.length > 0 ? `
        <div class="overflow-x-auto mt-4">
          <table class="w-full text-left border-collapse">
            <thead>
              <tr class="bg-surface-container-low border-b border-outline-variant">
                <th class="py-3 px-4 font-label-sm text-label-sm text-on-surface-variant uppercase">Endorsement Date</th>
                <th class="py-3 px-4 font-label-sm text-label-sm text-on-surface-variant uppercase text-right">Previous Premium → Updated Premium</th>
                <th class="py-3 px-4 font-label-sm text-label-sm text-on-surface-variant uppercase text-right">Previous Amount → Updated Amount</th>
                <th class="py-3 px-4 font-label-sm text-label-sm text-on-surface-variant uppercase">Remarks</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-outline-variant/60">
              ${endHistory.map((e) => `
                <tr class="hover:bg-surface-container-low/60 transition-colors duration-150">
                  <td class="py-3.5 px-4 font-title-md text-title-md text-on-surface tabular-nums whitespace-nowrap">${formatDate(e.endorsementDate)}</td>
                  <td class="py-3.5 px-4 font-body-md text-body-md text-on-surface text-right tabular-nums whitespace-nowrap">
                    <span class="text-on-surface-variant">${formatINR(e.previousPremium, 2)}</span>
                    <span class="mx-1.5 text-secondary">→</span>
                    <span class="font-title-md text-primary">${formatINR(e.newPremium, 2)}</span>
                  </td>
                  <td class="py-3.5 px-4 font-body-md text-body-md text-on-surface text-right tabular-nums whitespace-nowrap">
                    <span class="text-on-surface-variant">${formatINR(e.previousAmount, 2)}</span>
                    <span class="mx-1.5 text-secondary">→</span>
                    <span class="font-title-md text-primary">${formatINR(e.newAmount, 2)}</span>
                  </td>
                  <td class="py-3.5 px-4 font-body-md text-body-md text-on-surface-variant">${esc(e.remarks || 'Policy premium / coverage endorsement')}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      ` : `
        <div class="mt-4 rounded-xl bg-surface-container-low/70 border border-outline-variant/50 p-6 text-center text-on-surface-variant">
          <span class="material-symbols-outlined text-[28px] opacity-60 mb-1 block">history_edu</span>
          <p class="font-body-md text-body-md">No mid-term endorsements have been recorded for this policy.</p>
        </div>
      `;

      const rmDisplay = p.rmName || 'Share India Servicing Team';
      const rmInitials = getInitials(rmDisplay);

      contentHtml = `
        <!-- Header Card -->
        <section class="bg-surface-container-lowest border border-outline-variant rounded-full p-6 shadow-sm">
          <div class="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
            <div class="space-y-2.5">
              <div class="flex flex-wrap items-center gap-2.5">
                <h1 class="font-headline-lg text-headline-lg text-primary tracking-tight tabular-nums">${esc(p.policyNumber)}</h1>
                <span class="inline-flex items-center px-2.5 py-1 rounded-lg ${getCategoryBadgeClasses(p.category)} font-label-sm text-label-sm">
                  ${esc(p.type || p.category)}
                </span>
                ${getStatusPillHtml(p.liveStatus, p.liveStatusTone, p.liveStatus === 'Renewal In Progress' || p.liveStatus === 'Payment & Issuance')}
                <span class="inline-flex items-center px-2.5 py-1 rounded-lg bg-surface-container-low text-on-surface-variant font-label-sm text-label-sm tabular-nums">
                  ${esc(p.customerCode)}
                </span>
              </div>
              <p class="font-body-md text-body-md text-on-surface-variant">
                ${esc([p.policyHolderName, p.insuranceName, p.productName].filter(Boolean).join(' • '))}
              </p>
            </div>
            <div class="flex flex-wrap items-center gap-3">
              ${p.hasPolicyDocument ? `
                <button type="button" id="hero-download-policy-btn"
                        class="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-secondary text-on-secondary font-title-md text-title-md hover:bg-on-secondary-fixed-variant focus:outline-none focus:ring-2 focus:ring-secondary focus:ring-offset-2 transition-colors duration-150 shadow-sm">
                  <span class="material-symbols-outlined text-[18px]">download</span>
                  <span>Download Policy Copy (PDF)</span>
                </button>
              ` : `
                <span class="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-surface-container-low border border-outline-variant/70 text-on-surface-variant font-label-md text-label-md">
                  <span class="material-symbols-outlined text-[18px]">description</span>
                  <span>Policy Copy Pending Upload</span>
                </span>
              `}
            </div>
          </div>
        </section>

        <!-- Section 1: 5-Step Live Renewal & Policy Progress Tracker -->
        <section class="bg-surface-container-lowest border border-outline-variant rounded-full p-6 shadow-sm">
          <div class="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 mb-6">
            <div>
              <h2 class="font-headline-sm text-headline-sm text-primary">Live Renewal &amp; Policy Progress</h2>
              <p class="font-body-sm text-body-sm text-on-surface-variant mt-0.5">${esc(p.progressMessage || 'Real-time milestone tracking for your policy coverage and renewal cycle')}</p>
            </div>
            ${getDaysBadgeHtml(p.daysToExpiry, p.liveStatus)}
          </div>
          <div class="relative">
            <div class="grid grid-cols-1 md:grid-cols-5 gap-4 md:gap-3">
              ${stepsHtml}
            </div>
          </div>
        </section>

        <!-- Section 2: Two-Column Details Grid -->
        <section class="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <!-- Left Card: Policy & Coverage Summary -->
          <div class="lg:col-span-7 bg-surface-container-lowest border border-outline-variant rounded-full p-6 shadow-sm flex flex-col justify-between">
            <div>
              <div class="flex items-center justify-between pb-4 border-b border-outline-variant">
                <h2 class="font-headline-sm text-headline-sm text-primary">Policy &amp; Coverage Summary</h2>
                <span class="font-label-sm text-label-sm text-on-surface-variant uppercase">Verified Record</span>
              </div>
              <dl class="divide-y divide-outline-variant/60 mt-2">
                <div class="py-3 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
                  <dt class="font-label-md text-label-md text-on-surface-variant">Insured / Company Name</dt>
                  <dd class="font-title-md text-title-md text-on-surface">${esc(p.policyHolderName || '—')}</dd>
                </div>
                <div class="py-3 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
                  <dt class="font-label-md text-label-md text-on-surface-variant">Customer Code</dt>
                  <dd class="font-title-md text-title-md text-on-surface tabular-nums">${esc(p.customerCode || '—')}</dd>
                </div>
                <div class="py-3 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
                  <dt class="font-label-md text-label-md text-on-surface-variant">Insurance Company</dt>
                  <dd class="font-title-md text-title-md text-on-surface">${esc(p.insuranceName || '—')}</dd>
                </div>
                <div class="py-3 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
                  <dt class="font-label-md text-label-md text-on-surface-variant">Product Name</dt>
                  <dd class="font-title-md text-title-md text-on-surface">${esc(p.productName || '—')}</dd>
                </div>
                <div class="py-3 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
                  <dt class="font-label-md text-label-md text-on-surface-variant">Insurance Type</dt>
                  <dd class="font-title-md text-title-md text-on-surface">${esc(p.type || p.category || '—')}</dd>
                </div>
                ${p.businessType ? `
                  <div class="py-3 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
                    <dt class="font-label-md text-label-md text-on-surface-variant">Business Type</dt>
                    <dd class="font-title-md text-title-md text-on-surface">${esc(p.businessType)}</dd>
                  </div>
                ` : ''}
                <div class="py-3 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
                  <dt class="font-label-md text-label-md text-on-surface-variant">Servicing Branch</dt>
                  <dd class="font-title-md text-title-md text-on-surface">${esc(p.branch || '—')}</dd>
                </div>
                <div class="py-3 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
                  <dt class="font-label-md text-label-md text-on-surface-variant">Policy Start Date</dt>
                  <dd class="font-title-md text-title-md text-on-surface tabular-nums">${formatDate(p.policyStartDate)}</dd>
                </div>
                <div class="py-3 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
                  <dt class="font-label-md text-label-md text-on-surface-variant">Policy End / Expiry Date</dt>
                  <dd class="font-title-md text-title-md text-on-surface tabular-nums">${formatDate(p.policyEndDate || p.expiryDate)}</dd>
                </div>
                ${p.policyIssueDate ? `
                  <div class="py-3 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
                    <dt class="font-label-md text-label-md text-on-surface-variant">Policy Issue Date</dt>
                    <dd class="font-title-md text-title-md text-on-surface tabular-nums">${formatDate(p.policyIssueDate)}</dd>
                  </div>
                ` : ''}
                ${p.previousPolicyNumber ? `
                  <div class="py-3 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
                    <dt class="font-label-md text-label-md text-on-surface-variant">Previous Policy #</dt>
                    <dd class="font-title-md text-title-md text-on-surface tabular-nums">${esc(p.previousPolicyNumber)}</dd>
                  </div>
                ` : ''}
                <div class="py-3 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
                  <dt class="font-label-md text-label-md text-on-surface-variant">Sum Insured</dt>
                  <dd class="font-headline-sm text-headline-sm text-primary tabular-nums">${formatINR(p.sumInsured, 0)}</dd>
                </div>
                <div class="py-3 flex flex-col sm:flex-row sm:justify-between sm:items-center gap-1">
                  <dt class="font-label-md text-label-md text-on-surface-variant">Latest Premium</dt>
                  <dd class="font-headline-sm text-headline-sm text-secondary tabular-nums">${formatINR(p.premium, 2)}</dd>
                </div>
              </dl>
              ${motorHtml}
              ${paymentHtml}
            </div>
          </div>

          <!-- Right Column: Account Support & Documents -->
          <div class="lg:col-span-5 space-y-6">
            <div class="bg-surface-container-lowest border border-outline-variant rounded-full p-6 shadow-sm">
              <div class="flex items-center justify-between pb-4 border-b border-outline-variant">
                <h2 class="font-headline-sm text-headline-sm text-primary">Account Support</h2>
                <span class="material-symbols-outlined text-[20px] text-secondary">support_agent</span>
              </div>
              <div class="mt-4 space-y-4">
                <div class="flex items-center gap-3.5">
                  <div class="w-11 h-11 circle-round bg-primary-fixed text-on-primary-fixed flex items-center justify-center font-headline-sm text-headline-sm shrink-0">
                    ${esc(rmInitials)}
                  </div>
                  <div>
                    <p class="font-title-md text-title-md text-primary">${esc(rmDisplay)}</p>
                    <p class="font-body-sm text-body-sm text-on-surface-variant">Dedicated Relationship Manager${p.branch ? ' • ' + esc(p.branch) : ''}</p>
                  </div>
                </div>
                <div class="bg-surface-container-low rounded-xl p-4 space-y-2.5">
                  ${p.rmEmail ? `
                    <div class="flex items-center justify-between gap-2">
                      <span class="font-label-md text-label-md text-on-surface-variant">RM Email</span>
                      <a class="font-body-sm text-body-sm text-secondary hover:underline truncate" href="mailto:${esc(p.rmEmail)}">${esc(p.rmEmail)}</a>
                    </div>
                  ` : ''}
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-label-md text-label-md text-on-surface-variant">Branch</span>
                    <span class="font-body-sm text-body-sm text-on-surface">${esc(p.branch || 'Head Office')}</span>
                  </div>
                  <div class="flex items-center justify-between gap-2">
                    <span class="font-label-md text-label-md text-on-surface-variant">Renewal Desk</span>
                    <a class="font-body-sm text-body-sm text-secondary hover:underline truncate" href="mailto:communication.renewal@shareindia.co.in">communication.renewal@shareindia.co.in</a>
                  </div>
                </div>
              </div>
            </div>

            <!-- Official Policy Documents Card -->
            <div class="bg-surface-container-lowest border border-outline-variant rounded-full p-6 shadow-sm">
              <div class="flex items-center justify-between pb-4 border-b border-outline-variant">
                <h2 class="font-headline-sm text-headline-sm text-primary">Official Policy Documents</h2>
                <span class="material-symbols-outlined text-[20px] text-primary">folder_open</span>
              </div>
              <div class="mt-4 space-y-3">
                ${p.hasPolicyDocument ? `
                  <div class="flex items-center justify-between p-3.5 rounded-xl border border-outline-variant bg-surface-container-low/50 hover:bg-surface-container-low transition-colors duration-150">
                    <div class="flex items-center gap-3 min-w-0">
                      <div class="w-9 h-9 rounded-lg bg-error-container text-on-error-container flex items-center justify-center shrink-0">
                        <span class="material-symbols-outlined text-[20px]">picture_as_pdf</span>
                      </div>
                      <div class="min-w-0">
                        <p class="font-title-md text-title-md text-on-surface truncate">Official Policy Copy</p>
                        <p class="font-label-sm text-label-sm text-on-surface-variant">Policy Schedule &amp; Certificate</p>
                      </div>
                    </div>
                    <button type="button" id="card-download-policy-btn" aria-label="Download Policy Copy"
                            class="p-2 rounded-lg text-secondary hover:bg-secondary-fixed transition-colors duration-150 shrink-0">
                      <span class="material-symbols-outlined text-[20px]">download</span>
                    </button>
                  </div>
                ` : ''}

                ${p.hasPaymentDocument ? `
                  <div class="flex items-center justify-between p-3.5 rounded-xl border border-outline-variant bg-surface-container-low/50 hover:bg-surface-container-low transition-colors duration-150">
                    <div class="flex items-center gap-3 min-w-0">
                      <div class="w-9 h-9 rounded-lg bg-primary-fixed text-on-primary-fixed flex items-center justify-center shrink-0">
                        <span class="material-symbols-outlined text-[20px]">receipt_long</span>
                      </div>
                      <div class="min-w-0">
                        <p class="font-title-md text-title-md text-on-surface truncate">Payment Receipt</p>
                        <p class="font-label-sm text-label-sm text-on-surface-variant">Official Payment Acknowledgement</p>
                      </div>
                    </div>
                    <button type="button" id="card-download-payment-btn" aria-label="Download Payment Receipt"
                            class="p-2 rounded-lg text-secondary hover:bg-secondary-fixed transition-colors duration-150 shrink-0">
                      <span class="material-symbols-outlined text-[20px]">download</span>
                    </button>
                  </div>
                ` : ''}

                ${(!p.hasPolicyDocument && !p.hasPaymentDocument) ? `
                  <div class="rounded-xl bg-surface-container-low/70 border border-outline-variant/60 p-4 text-center text-on-surface-variant">
                    <span class="material-symbols-outlined text-[24px] opacity-60 block mb-1">cloud_queue</span>
                    <p class="font-body-sm text-body-sm">Official policy copy has not been uploaded yet. Please reach out to your Relationship Manager if you need an urgent copy.</p>
                  </div>
                ` : ''}
              </div>
            </div>
          </div>
        </section>

        <!-- Section 3: Endorsement History & Premium Revisions -->
        <section class="bg-surface-container-lowest border border-outline-variant rounded-full p-6 shadow-sm">
          <div class="flex flex-col md:flex-row md:items-center md:justify-between gap-4 pb-5 border-b border-outline-variant">
            <div>
              <h2 class="font-headline-sm text-headline-sm text-primary">Endorsement History &amp; Premium Revisions</h2>
              <p class="font-body-sm text-body-sm text-on-surface-variant mt-0.5">Chronological record of mid-term policy endorsements and premium updates</p>
            </div>
            <div class="flex flex-wrap items-center gap-4 bg-surface-container-low px-4 py-2.5 rounded-xl border border-outline-variant/60">
              <div>
                <p class="font-label-sm text-label-sm text-on-surface-variant uppercase">Original Base</p>
                <p class="font-title-md text-title-md text-on-surface tabular-nums">
                  ${formatINR(endData.originalBasePremium, 2)}
                  ${endData.originalBaseAmount != null ? `<span class="text-on-surface-variant font-body-sm"> / ${formatINR(endData.originalBaseAmount, 0)}</span>` : ''}
                </p>
              </div>
              <span class="material-symbols-outlined text-[18px] text-secondary">arrow_forward</span>
              <div>
                <p class="font-label-sm text-label-sm text-secondary uppercase">Latest Current</p>
                <p class="font-title-md text-title-md text-primary tabular-nums">
                  ${formatINR(endData.latestPremium, 2)}
                  ${endData.latestAmount != null ? `<span class="text-on-surface-variant font-body-sm"> / ${formatINR(endData.latestAmount, 0)}</span>` : ''}
                </p>
              </div>
            </div>
          </div>
          ${endorsementsTableHtml}
        </section>
      `;
    }

    const premiumDisplay = state.loading ? '…' : formatINR(summary.totalAnnualPremium, 0);
    const premiumCompact = state.loading ? '' : formatCompactINR(summary.totalAnnualPremium);
    const premiumSizeCls = premiumDisplay.length >= 14
      ? 'text-[19px] xl:text-[21px] leading-tight'
      : (premiumDisplay.length >= 11 ? 'text-[22px] xl:text-[24px] leading-tight' : 'text-[26px] xl:text-[28px] leading-tight');

    appEl.innerHTML = `
      ${renderTopNavbar()}
      <main class="flex-1 w-full max-w-7xl mx-auto px-4 sm:px-8 py-6 sm:py-8 space-y-6 fade-in">
        <div>
          <button type="button" id="back-to-policies-btn"
                  class="inline-flex items-center gap-1.5 text-label-lg font-label-lg text-secondary hover:text-on-secondary-fixed-variant transition-colors duration-150">
            <span>← Back to All Policies</span>
          </button>
        </div>
        ${contentHtml}
      </main>
      ${renderFooter()}
    `;

    bindCommonNavEvents();

    const goBack = () => {
      if (state.openedFromDashboard && window.history.length > 1) {
        state.openedFromDashboard = false;
        window.history.back();
        return;
      }
      history.replaceState({ view: 'dashboard' }, '', '#policies');
      state.view = 'dashboard';
      state.selectedPolicyDetail = null;
      state.selectedPolicyId = null;
      if (!state.policies.length && !state.loading) {
        loadDashboardData();
      } else {
        render();
      }
    };
    document.getElementById('back-to-policies-btn')?.addEventListener('click', goBack);
    document.getElementById('error-back-btn')?.addEventListener('click', goBack);

    if (p) {
      document.getElementById('hero-download-policy-btn')?.addEventListener('click', () => downloadDocument(p.id, 'policy', p.policyNumber));
      document.getElementById('card-download-policy-btn')?.addEventListener('click', () => downloadDocument(p.id, 'policy', p.policyNumber));
      document.getElementById('card-download-payment-btn')?.addEventListener('click', () => downloadDocument(p.id, 'payment', p.policyNumber));
    }
  }

  // ---------- Common Events & Change Password Modal ----------

  function bindCommonNavEvents() {
    document.getElementById('brand-home-btn')?.addEventListener('click', () => {
      if (state.view !== 'dashboard') {
        if (state.openedFromDashboard && window.history.length > 1) {
          state.openedFromDashboard = false;
          window.history.back();
        } else {
          history.replaceState({ view: 'dashboard' }, '', '#policies');
          state.view = 'dashboard';
          state.selectedPolicyDetail = null;
          state.selectedPolicyId = null;
          render();
        }
      }
    });

    document.getElementById('sign-out-btn')?.addEventListener('click', () => {
      clearSession('');
      showToast('Signed out securely.');
    });

    document.getElementById('open-change-pwd-btn')?.addEventListener('click', () => {
      openPasswordModal();
    });
  }

  const pwdModal = document.getElementById('password-modal');
  const pwdForm = document.getElementById('change-pwd-form');
  const pwdError = document.getElementById('cp-error');

  function openPasswordModal() {
    if (!pwdModal) return;
    pwdForm?.reset();
    pwdError?.classList.add('hidden');
    pwdModal.classList.remove('hidden');
    pwdModal.classList.add('flex');
  }

  function closePasswordModal() {
    if (!pwdModal) return;
    pwdModal.classList.add('hidden');
    pwdModal.classList.remove('flex');
  }

  document.getElementById('close-pwd-modal')?.addEventListener('click', closePasswordModal);
  document.getElementById('cancel-pwd-modal')?.addEventListener('click', closePasswordModal);
  pwdModal?.addEventListener('click', closePasswordModal);

  pwdForm?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const currentPassword = document.getElementById('cp-current').value || '';
    const newPassword = (document.getElementById('cp-new').value || '').trim();
    const confirmPassword = (document.getElementById('cp-confirm').value || '').trim();

    if (newPassword.length < 6) {
      pwdError.textContent = 'New password must be at least 6 characters long.';
      pwdError.classList.remove('hidden');
      return;
    }
    if (newPassword !== confirmPassword) {
      pwdError.textContent = 'New password and confirmation do not match.';
      pwdError.classList.remove('hidden');
      return;
    }

    pwdError.classList.add('hidden');
    const btn = document.getElementById('submit-pwd-btn');
    btn.disabled = true;
    btn.textContent = 'Updating...';

    try {
      const res = await apiFetch('/auth/change-password', {
        method: 'POST',
        body: JSON.stringify({ currentPassword, newPassword })
      });
      const data = await res.json().catch(() => ({}));
      btn.disabled = false;
      btn.textContent = 'Update Password';
      if (!res.ok) {
        pwdError.textContent = data?.message || 'Failed to update password.';
        pwdError.classList.remove('hidden');
        return;
      }
      closePasswordModal();
      showToast('Password updated successfully.');
    } catch (err) {
      btn.disabled = false;
      btn.textContent = 'Update Password';
      if (err && err.message === 'Unauthorized') {
        closePasswordModal();
        return;
      }
      pwdError.textContent = 'Network error. Please try again.';
      pwdError.classList.remove('hidden');
    }
  });

  // ---------- Browser History & Hash Routing ----------

  function parsePolicyIdFromHash() {
    const h = window.location.hash || '';
    const match = h.match(/^#policy\/([^/?#]+)/i);
    return match ? decodeURIComponent(match[1]) : null;
  }

  function handleBrowserNavigation() {
    if (!state.token) {
      state.view = 'login';
      render();
      return;
    }
    const policyId = parsePolicyIdFromHash();
    if (policyId) {
      if (state.view !== 'details' || String(state.selectedPolicyId) !== String(policyId)) {
        openPolicyDetail(policyId, false);
      }
    } else {
      state.openedFromDashboard = false;
      state.view = 'dashboard';
      state.selectedPolicyDetail = null;
      state.selectedPolicyId = null;
      if (!state.policies.length && !state.loading) {
        loadDashboardData();
      } else {
        render();
      }
    }
  }

  window.addEventListener('popstate', handleBrowserNavigation);
  window.addEventListener('hashchange', handleBrowserNavigation);

  // ---------- Main Render & Bootstrap ----------

  function render() {
    if (!state.token) {
      renderLoginView();
      return;
    }
    if (state.view === 'details') {
      renderDetailsView();
      return;
    }
    renderDashboardView();
  }

  function init() {
    if (state.token) {
      const initialPolicyId = parsePolicyIdFromHash();
      if (initialPolicyId) {
        loadDashboardData();
        openPolicyDetail(initialPolicyId, false);
      } else {
        history.replaceState({ view: 'dashboard' }, '', '#policies');
        state.view = 'dashboard';
        loadDashboardData();
      }
    } else {
      state.view = 'login';
      render();
    }
  }

  init();
})();
