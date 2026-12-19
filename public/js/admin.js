/**
 * BDU Müraciət Sistemi — Admin Panel
 * ------------------------------------------------------------------
 * Giriş: istifadəçi adı "torrent", şifrə "0618" (SHA-256 heşləri config.js-də).
 * Bütün məlumatlar Supabase Storage-dan brauzerdən birbaşa oxunur/yazılır.
 */
import { CONFIG } from './config.js';
import {
  CATEGORIES, STATUSES, STATUS_ORDER, DIRECTIONS, HISTORY_TYPE_LABELS
} from './constants.js';
import {
  escapeHtml, sha256Hex, formatDate, timeAgo, formatBytes, getCategory,
  filterAppeals, sortAppeals, computeStats, dailyCounts, toCsv, truncate, normalizeText
} from './utils.js';
import {
  getAllAppeals, getAppeal, saveAppeal, updateAppealStatus, appendToAppeal,
  deleteAppeal, listAttachments, getAttachmentUrl
} from './store.js';
import { $, $$, showToast, setLoading, openModal, closeModal } from './ui.js';

/* ------------------------------------------------------------------ */
/* Vəziyyət                                                            */
/* ------------------------------------------------------------------ */

const state = {
  authed: false,
  view: 'dashboard',
  appeals: [],
  loadedAt: null,
  loading: false,
  failed: [],
  filters: {
    query: '', status: 'all', category: 'all', priority: 'all',
    anonymous: 'all', from: '', to: '', sort: 'newest'
  },
  page: 1,
  perPage: 25,
  detailCode: null,
  detail: null,
  detailAttachments: []
};

/* ------------------------------------------------------------------ */
/* Giriş / sessiya                                                     */
/* ------------------------------------------------------------------ */

function readSession() {
  try {
    const raw = sessionStorage.getItem(CONFIG.storageKeys.adminSession);
    if (!raw) return null;
    const s = JSON.parse(raw);
    if (!s || !s.expires || Date.now() > s.expires) return null;
    return s;
  } catch {
    return null;
  }
}

function writeSession(username) {
  const session = { username, issued: Date.now(), expires: Date.now() + CONFIG.admin.sessionTtlMs };
  try {
    sessionStorage.setItem(CONFIG.storageKeys.adminSession, JSON.stringify(session));
  } catch { /* */ }
  return session;
}

function clearSession() {
  try {
    sessionStorage.removeItem(CONFIG.storageKeys.adminSession);
  } catch { /* */ }
}

function getLock() {
  try {
    const raw = localStorage.getItem(CONFIG.storageKeys.adminLock);
    if (!raw) return { attempts: 0, until: 0 };
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { attempts: 0, until: 0 };
    if (parsed.until && Date.now() > parsed.until) return { attempts: 0, until: 0 };
    return parsed;
  } catch {
    return { attempts: 0, until: 0 };
  }
}

function setLock(lock) {
  try {
    localStorage.setItem(CONFIG.storageKeys.adminLock, JSON.stringify(lock));
  } catch { /* */ }
}

async function doLogin(username, password) {
  const lock = getLock();
  if (lock.until && Date.now() < lock.until) {
    const left = Math.ceil((lock.until - Date.now()) / 1000);
    return { ok: false, message: `Çox sayda yanlış cəhd. ${left} saniyə sonra yenidən yoxlayın.` };
  }

  const uHash = await sha256Hex(String(username ?? '').trim().toLowerCase());
  const pHash = await sha256Hex(String(password ?? ''));

  if (uHash === CONFIG.admin.usernameHash && pHash === CONFIG.admin.passwordHash) {
    setLock({ attempts: 0, until: 0 });
    writeSession(String(username).trim().toLowerCase());
    return { ok: true };
  }

  const attempts = (lock.attempts || 0) + 1;
  if (attempts >= CONFIG.admin.maxAttempts) {
    setLock({ attempts: 0, until: Date.now() + CONFIG.admin.lockoutMs });
    return { ok: false, message: 'Çox sayda yanlış cəhd. 30 saniyə sonra yenidən yoxlayın.' };
  }
  setLock({ attempts, until: 0 });
  return { ok: false, message: 'İstifadəçi adı və ya şifrə yanlışdır.' };
}

function initLogin() {
  const form = $('#login-form');
  if (!form) return;

  $('#login-pass-toggle')?.addEventListener('click', () => {
    const input = $('#login-password');
    const icon = $('#login-pass-toggle i');
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    icon?.classList.toggle('fa-eye', !show);
    icon?.classList.toggle('fa-eye-slash', show);
  });

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const errEl = $('#login-error');
    const btn = $('#login-submit');
    if (errEl) errEl.textContent = '';
    const username = $('#login-username')?.value || '';
    const password = $('#login-password')?.value || '';
    if (!username || !password) {
      if (errEl) errEl.textContent = 'İstifadəçi adı və şifrəni daxil edin.';
      return;
    }
    setLoading(btn, true);
    try {
      const res = await doLogin(username, password);
      if (!res.ok) {
        if (errEl) errEl.textContent = res.message;
        $('#login-password')?.focus();
        return;
      }
      const session = readSession();
      form.reset();
      enterAdmin(session);
    } finally {
      setLoading(btn, false);
    }
  });
}

function enterAdmin(session) {
  state.authed = true;
  const login = $('#login-screen');
  const app = $('#admin-app');
  if (login) login.hidden = true;
  if (app) app.hidden = false;
  const userLabel = $('#admin-user-label');
  if (userLabel && session) userLabel.textContent = `Giriş: ${session.username}`;
  const sAdminUser = $('#s-admin-user');
  if (sAdminUser && session) sAdminUser.textContent = session.username;

  initAdminUI();
  loadAllAppeals();
}

function logout() {
  clearSession();
  state.authed = false;
  state.appeals = [];
  const login = $('#login-screen');
  const app = $('#admin-app');
  if (app) app.hidden = true;
  if (login) login.hidden = false;
  $('#login-username')?.focus();
}

/* ------------------------------------------------------------------ */
/* Məlumat yükləmə                                                     */
/* ------------------------------------------------------------------ */

async function loadAllAppeals(silent = false) {
  if (state.loading) return;
  state.loading = true;
  const refreshBtn = $('#refresh-btn');
  if (refreshBtn) refreshBtn.disabled = true;
  if (!silent) {
    const tb = $('#appeals-tbody');
    if (tb) tb.innerHTML = '<tr><td colspan="6" class="muted">Yüklənir…</td></tr>';
  }

  try {
    const { appeals, failed, listed } = await getAllAppeals();
    state.appeals = appeals;
    state.failed = failed || [];
    state.loadedAt = new Date();
    if (failed && failed.length) {
      showToast(`${failed.length} müraciət oxunmadı (${listed} mövcud).`, 'info', 5000);
    } else if (!silent) {
      showToast(`${appeals.length} müraciət yükləndi.`, 'success', 2200);
    }
    renderCurrentView();
  } catch (err) {
    showToast(err?.message || 'Müraciətlər yüklənmədi.', 'error', 6000);
    const tb = $('#appeals-tbody');
    if (tb) tb.innerHTML = `<tr><td colspan="6" class="muted">Yükləmə xətası: ${escapeHtml(err?.message || '')}</td></tr>`;
  } finally {
    state.loading = false;
    if (refreshBtn) refreshBtn.disabled = false;
  }
}

/* ------------------------------------------------------------------ */
/* Naviqasiya                                                          */
/* ------------------------------------------------------------------ */

const VIEW_TITLES = {
  dashboard: 'İdarə lövhəsi',
  appeals: 'Müraciətlər',
  settings: 'Ayarlar'
};

function setView(view) {
  state.view = view;
  $$('.admin-nav button').forEach((btn) => {
    const active = btn.dataset.adminNav === view;
    btn.classList.toggle('active', active);
    if (active) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  $$('[data-admin-view]').forEach((sec) => {
    sec.hidden = sec.dataset.adminView !== view;
  });
  const title = $('#admin-view-title');
  if (title) title.textContent = VIEW_TITLES[view] || 'Admin';
  renderCurrentView();
}

function renderCurrentView() {
  if (state.view === 'dashboard') renderDashboard();
  if (state.view === 'appeals') renderAppeals();
  if (state.view === 'settings') renderSettings();
}

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

function renderDashboard() {
  const stats = computeStats(state.appeals);
  const grid = $('#kpi-grid');
  if (grid) {
    const kpis = [
      { label: 'Ümumi müraciət', value: stats.total, icon: 'fa-inbox', sub: `Son 7 gün: ${stats.last7}` },
      { label: 'Yeni', value: stats.byStatus.new, icon: 'fa-sparkles', sub: 'Baxılması gözlənilir' },
      { label: 'Baxılır / yönləndirildi', value: stats.byStatus.in_review + stats.byStatus.forwarded, icon: 'fa-person-walking-arrow-right', sub: 'İşlənən müraciətlər' },
      { label: 'Həll olundu', value: stats.byStatus.resolved, icon: 'fa-circle-check', sub: `${stats.resolvedRate}% həll nisbəti` },
      { label: 'İmtina edildi', value: stats.byStatus.rejected, icon: 'fa-circle-xmark', sub: 'Əsaslı imtina' },
      { label: 'Anonim', value: stats.anonymous, icon: 'fa-user-secret', sub: `Adlı: ${stats.named}` },
      { label: 'Son 30 gün', value: stats.last30, icon: 'fa-calendar-days', sub: 'Yeni müraciətlər' },
      { label: 'Orta cavab müddəti', value: stats.avgResponseHours === null ? '—' : `${stats.avgResponseHours} s`, icon: 'fa-clock', sub: 'Həll olunan üzrə' }
    ];
    grid.innerHTML = kpis.map((k) => `
      <div class="kpi">
        <span><i class="fa-solid ${k.icon}" aria-hidden="true"></i> ${escapeHtml(k.label)}</span>
        <strong>${escapeHtml(String(k.value))}</strong>
        <small>${escapeHtml(k.sub)}</small>
      </div>
    `).join('');
  }

  // Gündəlik qrafik
  const dailyWrap = $('#chart-daily');
  if (dailyWrap) {
    const days = dailyCounts(state.appeals, 14);
    const max = Math.max(1, ...days.map((d) => d.count));
    dailyWrap.innerHTML = days.map((d) => {
      const date = new Date(d.start);
      const label = `${date.getDate()}.${String(date.getMonth() + 1).padStart(2, '0')}`;
      const h = Math.max(3, Math.round((d.count / max) * 100));
      return `
        <div class="chart-bar" title="${escapeHtml(formatDate(new Date(d.start).toISOString(), { withTime: false }))}: ${d.count}">
          <b>${d.count || ''}</b>
          <div class="bar" style="height:${h}%"></div>
          <span>${label}</span>
        </div>
      `;
    }).join('');
  }

  // Status bölgüsü
  const statusWrap = $('#chart-status');
  if (statusWrap) {
    const total = Math.max(1, stats.total);
    statusWrap.innerHTML = STATUS_ORDER.map((s) => {
      const count = stats.byStatus[s] || 0;
      const pct = Math.round((count / total) * 100);
      return `
        <div class="hbar">
          <div class="hbar-top"><strong>${escapeHtml(STATUSES[s].label)}</strong><span>${count} (${pct}%)</span></div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${pct}%;background:${statusColor(s)}"></div></div>
        </div>
      `;
    }).join('');
  }

  // Kateqoriya bölgüsü
  const catWrap = $('#chart-category');
  if (catWrap) {
    const entries = Object.entries(stats.byCategory).sort((a, b) => b[1] - a[1]).slice(0, 10);
    const max = Math.max(1, ...entries.map((e) => e[1]));
    catWrap.innerHTML = entries.length
      ? entries.map(([id, count]) => {
          const label = CATEGORIES.find((c) => c.id === id)?.label || id;
          const pct = Math.round((count / max) * 100);
          return `
            <div class="hbar">
              <div class="hbar-top"><strong>${escapeHtml(label)}</strong><span>${count}</span></div>
              <div class="hbar-track"><div class="hbar-fill" style="width:${pct}%"></div></div>
            </div>
          `;
        }).join('')
      : '<p class="muted">Hələ məlumat yoxdur.</p>';
  }

  // Prioritet
  const prioWrap = $('#chart-priority');
  if (prioWrap) {
    const total = Math.max(1, stats.total);
    const items = [
      ['critical', 'Təcili', '#c22f2f'],
      ['high', 'Vacib', '#a86a00'],
      ['normal', 'Adi', '#1f4fb0']
    ];
    prioWrap.innerHTML = items.map(([key, label, color]) => {
      const count = stats.byPriority[key] || 0;
      const pct = Math.round((count / total) * 100);
      return `
        <div class="hbar">
          <div class="hbar-top"><strong>${label}</strong><span>${count} (${pct}%)</span></div>
          <div class="hbar-track"><div class="hbar-fill" style="width:${pct}%;background:${color}"></div></div>
        </div>
      `;
    }).join('');
  }

  // Son müraciətlər
  const recent = $('#recent-list');
  if (recent) {
    const list = state.appeals.slice(0, 5);
    recent.innerHTML = list.length
      ? list.map((a) => `
          <button type="button" class="quick-card" data-open-appeal="${escapeHtml(a.code)}">
            <span class="quick-icon"><i class="fa-solid fa-file-lines" aria-hidden="true"></i></span>
            <span>
              <strong>${escapeHtml(truncate(a.subject, 44))}</strong>
              <small>${escapeHtml(a.code)} · ${escapeHtml(timeAgo(a.created_at))}</small>
            </span>
            <i class="fa-solid fa-chevron-right quick-arrow" aria-hidden="true"></i>
          </button>
        `).join('')
      : '<p class="muted">Müraciət yoxdur.</p>';
  }
}

function statusColor(status) {
  return {
    new: '#1f4fb0',
    in_review: '#e0a100',
    forwarded: '#5b4bd6',
    resolved: '#1a7f4b',
    rejected: '#c22f2f'
  }[status] || '#6a7385';
}

/* ------------------------------------------------------------------ */
/* Müraciətlər cədvəli                                                 */
/* ------------------------------------------------------------------ */

function fillFilterSelects() {
  const statusSel = $('#a-status');
  if (statusSel && statusSel.options.length <= 1) {
    statusSel.innerHTML = '<option value="all">Hamısı</option>' +
      STATUS_ORDER.map((s) => `<option value="${s}">${escapeHtml(STATUSES[s].label)}</option>`).join('');
  }
  const catSel = $('#a-category');
  if (catSel && catSel.options.length <= 1) {
    catSel.innerHTML = '<option value="all">Hamısı</option>' +
      CATEGORIES.map((c) => `<option value="${c.id}">${escapeHtml(c.label)}</option>`).join('');
  }
}

function getFiltered() {
  const filtered = filterAppeals(state.appeals, state.filters);
  return sortAppeals(filtered, state.filters.sort);
}

function renderAppeals() {
  fillFilterSelects();
  const list = getFiltered();
  const total = list.length;
  const perPage = state.perPage;
  const pages = Math.max(1, Math.ceil(total / perPage));
  if (state.page > pages) state.page = pages;

  const start = (state.page - 1) * perPage;
  const pageItems = list.slice(start, start + perPage);

  const countEl = $('#appeals-count');
  if (countEl) {
    countEl.textContent = total
      ? `${total} müraciətdən ${start + 1}–${Math.min(start + perPage, total)} göstərilir`
      : 'Müraciət tapılmadı';
  }

  const tbody = $('#appeals-tbody');
  const empty = $('#appeals-empty');
  if (tbody) {
    tbody.innerHTML = pageItems.map((a) => {
      const status = STATUSES[a.status] || STATUSES.new;
      const cat = getCategory(a.category);
      return `
        <tr tabindex="0" data-appeal-row="${escapeHtml(a.code)}">
          <td class="td-code">${escapeHtml(a.code)}${a.anonymous ? ' <span class="pill pill-anon">anonim</span>' : ''}</td>
          <td class="td-subject">
            <strong>${escapeHtml(truncate(a.subject, 70))}</strong>
            <small>${escapeHtml(cat.label)}</small>
          </td>
          <td><span class="badge ${status.cls}">${escapeHtml(status.label)}</span></td>
          <td><span class="pill pill-priority-${escapeHtml(a.priority || 'normal')}">${escapeHtml({ normal: 'Adi', high: 'Vacib', critical: 'Təcili' }[a.priority] || 'Adi')}</span></td>
          <td>${escapeHtml(cat.label)}</td>
          <td>${escapeHtml(formatDate(a.created_at))}</td>
        </tr>
      `;
    }).join('');
  }
  if (empty) empty.hidden = pageItems.length > 0;
  const table = $('#appeals-table');
  if (table) table.hidden = pageItems.length === 0;

  renderPagination(pages, total);
}

function renderPagination(pages, total) {
  const wrap = $('#appeals-pagination');
  if (!wrap) return;
  if (!total) { wrap.innerHTML = ''; return; }

  const cur = state.page;
  const numbers = [];
  const add = (n) => { if (n >= 1 && n <= pages && !numbers.includes(n)) numbers.push(n); };
  add(1);
  for (let i = cur - 1; i <= cur + 1; i += 1) add(i);
  add(pages);
  numbers.sort((a, b) => a - b);

  let html = `<span>${total} nəticə</span><div class="pages">`;
  html += `<button type="button" data-page="${cur - 1}" ${cur <= 1 ? 'disabled' : ''} aria-label="Əvvəlki səhifə"><i class="fa-solid fa-chevron-left" aria-hidden="true"></i></button>`;
  let prev = 0;
  for (const n of numbers) {
    if (prev && n - prev > 1) html += '<span>…</span>';
    html += `<button type="button" data-page="${n}" class="${n === cur ? 'active' : ''}">${n}</button>`;
    prev = n;
  }
  html += `<button type="button" data-page="${cur + 1}" ${cur >= pages ? 'disabled' : ''} aria-label="Növbəti səhifə"><i class="fa-solid fa-chevron-right" aria-hidden="true"></i></button>`;
  html += '</div>';
  wrap.innerHTML = html;
}

function initAppealsControls() {
  const bind = (id, key, eventName = 'change') => {
    const el = $(`#${id}`);
    if (!el) return;
    el.addEventListener(eventName, () => {
      state.filters[key] = el.value;
      state.page = 1;
      renderAppeals();
    });
  };
  bind('a-search', 'query', 'input');
  bind('a-status', 'status');
  bind('a-category', 'category');
  bind('a-priority', 'priority');
  bind('a-anon', 'anonymous');
  bind('a-from', 'from');
  bind('a-to', 'to');
  bind('a-sort', 'sort');

  $('#a-perpage')?.addEventListener('change', (e) => {
    state.perPage = Number(e.target.value) || 25;
    state.page = 1;
    renderAppeals();
  });

  $('#a-reset')?.addEventListener('click', () => {
    state.filters = { query: '', status: 'all', category: 'all', priority: 'all', anonymous: 'all', from: '', to: '', sort: 'newest' };
    state.page = 1;
    const setVal = (id, val) => { const el = $(`#${id}`); if (el) el.value = val; };
    setVal('a-search', '');
    setVal('a-status', 'all');
    setVal('a-category', 'all');
    setVal('a-priority', 'all');
    setVal('a-anon', 'all');
    setVal('a-from', '');
    setVal('a-to', '');
    setVal('a-sort', 'newest');
    setVal('a-perpage', String(state.perPage));
    renderAppeals();
  });

  $('#a-export-csv')?.addEventListener('click', () => {
    exportCsv(getFiltered(), 'bdu-muracietler');
  });

  $('#appeals-pagination')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-page]');
    if (!btn || btn.disabled) return;
    state.page = Number(btn.dataset.page);
    renderAppeals();
    $('#appeals-toolbar')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  });

  $('#appeals-tbody')?.addEventListener('click', (e) => {
    const row = e.target.closest('[data-appeal-row]');
    if (row) openAppealDetail(row.dataset.appealRow);
  });
  $('#appeals-tbody')?.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' && e.key !== ' ') return;
    const row = e.target.closest('[data-appeal-row]');
    if (row) { e.preventDefault(); openAppealDetail(row.dataset.appealRow); }
  });

  // Dashboard-dakı "son müraciətlər" düymələri
  $('#recent-list')?.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-open-appeal]');
    if (btn) openAppealDetail(btn.dataset.openAppeal);
  });
}

function downloadFile(filename, content, type = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function exportCsv(list, baseName) {
  if (!list.length) {
    showToast('İxrac üçün məlumat yoxdur.', 'info');
    return;
  }
  const stamp = new Date().toISOString().slice(0, 10);
  downloadFile(`${baseName}-${stamp}.csv`, toCsv(list, ';'), 'text/csv;charset=utf-8');
  showToast(`${list.length} müraciət CSV faylına ixrac olundu.`, 'success');
}

/* ------------------------------------------------------------------ */
/* Müraciət detalları modalı                                           */
/* ------------------------------------------------------------------ */

function openAppealDetail(code) {
  state.detailCode = code;
  state.detail = null;
  state.detailAttachments = [];
  const modal = $('#detail-modal');
  if (!modal) return;
  $('#detail-loading').hidden = false;
  $('#detail-content').hidden = true;
  $('#detail-title').textContent = 'Müraciət';
  $('#detail-code').textContent = code || '';
  const badge = $('#detail-status-badge');
  if (badge) { badge.textContent = '—'; badge.className = 'badge status-neutral'; }
  openModal('detail-modal');
  loadAppealDetail(code);
}

async function loadAppealDetail(code) {
  try {
    const appeal = await getAppeal(code);
    if (!appeal) {
      showToast('Müraciət tapılmadı.', 'error');
      closeModal('detail-modal');
      return;
    }
    state.detail = appeal;
    try {
      state.detailAttachments = await listAttachments(code);
    } catch {
      state.detailAttachments = [];
    }
    renderDetail();
    $('#detail-loading').hidden = true;
    $('#detail-content').hidden = false;
  } catch (err) {
    showToast(err?.message || 'Detallar yüklənmədi.', 'error');
    closeModal('detail-modal');
  }
}

function renderDetail() {
  const a = state.detail;
  if (!a) return;

  const status = STATUSES[a.status] || STATUSES.new;
  const cat = getCategory(a.category);

  $('#detail-title').textContent = a.subject || 'Müraciət';
  $('#detail-code').textContent = `${a.code} · ${formatDate(a.created_at)}`;
  const badge = $('#detail-status-badge');
  badge.textContent = status.label;
  badge.className = `badge ${status.cls}`;

  // Sahələr
  const fieldRows = [
    ['Kateqoriya', cat.label],
    ['Yönləndirilən bölmə', a.direction || cat.unit],
    ['Mövzu', a.subject],
    ['Məsələnin izahı', a.description],
    ['Prioritet', { normal: 'Adi', high: 'Vacib', critical: 'Təcili' }[a.priority] || 'Adi'],
    ['Fakültə / bölmə', a.faculty || '—'],
    ['Təhsil səviyyəsi', a.study_level || '—'],
    ['Tələbə ID', a.student_id || '—'],
    ['Müraciət növü', a.anonymous ? 'Anonim' : 'Adlı'],
    ['Ad və soyad', a.anonymous ? '— (gizli)' : (a.full_name || '—')],
    ['E-poçt', a.anonymous ? '— (gizli)' : (a.email || '—')],
    ['Telefon', a.anonymous ? '— (gizli)' : (a.phone || '—')],
    ['Qeydiyyat tarixi', formatDate(a.created_at)],
    ['Son yenilənmə', formatDate(a.updated_at || a.created_at)],
    ['Cavab sayı', String((a.history || []).filter((h) => h.type === 'reply').length)]
  ];
  $('#detail-fields').innerHTML = fieldRows.map(([label, value]) => `
    <div class="detail-row">
      <dt>${escapeHtml(label)}</dt>
      <dd>${escapeHtml(String(value))}</dd>
    </div>
  `).join('');

  // Əlavələr
  const attWrap = $('#detail-attachments');
  const atts = state.detailAttachments.length
    ? state.detailAttachments
    : (a.attachments || []).map((x) => ({ name: x.name, path: x.path, size: x.size }));
  attWrap.innerHTML = atts.length
    ? atts.map((f) => `
        <button type="button" class="file-chip" data-admin-attachment="${escapeHtml(f.path)}">
          <i class="fa-solid fa-paperclip" aria-hidden="true"></i>
          ${escapeHtml(String(f.name).replace(/^\d+-/, ''))}${f.size ? ` <small>(${escapeHtml(formatBytes(f.size))})</small>` : ''}
        </button>
      `).join('')
    : '<span class="muted small">Əlavə fayl yoxdur.</span>';

  // Tarixçə
  const timeline = $('#detail-timeline');
  const history = [...(a.history || [])].sort((x, y) => Date.parse(x.at) - Date.parse(y.at));
  timeline.innerHTML = history.map((h) => {
    const label = HISTORY_TYPE_LABELS[h.type] || 'Qeyd';
    const cls = h.type === 'reply' ? 'tl-reply' : h.type === 'status' ? 'tl-status' : h.type === 'user_message' ? 'tl-user' : 'tl-default';
    let body;
    if (h.type === 'status' && h.status) {
      body = `${escapeHtml(label)}: <strong>${escapeHtml(STATUSES[h.status]?.label || h.status)}</strong>${h.text ? ` — ${escapeHtml(h.text)}` : ''}`;
    } else if (h.text) {
      body = escapeHtml(h.text);
    } else {
      body = escapeHtml(label);
    }
    const who = h.by === 'admin' ? 'Admin' : h.by === 'user' ? 'Müraciətçi' : h.by === 'system' ? 'Sistem' : '';
    return `
      <li class="tl-item ${cls}">
        <span class="tl-dot" aria-hidden="true"></span>
        <div class="tl-body">
          <div class="tl-top">
            <span class="tl-type">${escapeHtml(label)}</span>
            <time datetime="${escapeHtml(h.at)}">${escapeHtml(formatDate(h.at))}</time>
          </div>
          <p>${body}</p>
          ${who ? `<span class="tl-by">${escapeHtml(who)}</span>` : ''}
        </div>
      </li>
    `;
  }).join('') || '<li class="tl-empty">Qeyd yoxdur.</li>';

  // Status seçimi
  const statusSel = $('#d-status');
  statusSel.innerHTML = STATUS_ORDER.map((s) => `<option value="${s}" ${s === a.status ? 'selected' : ''}>${escapeHtml(STATUSES[s].label)}</option>`).join('');
  const dirSel = $('#d-direction');
  const currentDir = a.direction || cat.unit;
  const directions = Array.from(new Set([currentDir, ...DIRECTIONS].filter(Boolean)));
  dirSel.innerHTML = directions.map((d) => `<option value="${escapeHtml(d)}" ${d === currentDir ? 'selected' : ''}>${escapeHtml(d)}</option>`).join('');
  $('#d-status-note').value = '';
}

function initDetailModal() {
  const modal = $('#detail-modal');
  if (!modal) return;

  modal.addEventListener('click', (e) => {
    if (e.target.closest('[data-close-detail]')) closeModal('detail-modal');
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !modal.hidden) closeModal('detail-modal');
  });

  $('#detail-attachments')?.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-admin-attachment]');
    if (!btn) return;
    try {
      const url = await getAttachmentUrl(btn.dataset.adminAttachment, 120);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      showToast(err?.message || 'Faylı açmaq mümkün olmadı.', 'error');
    }
  });

  $('#d-status-save')?.addEventListener('click', async () => {
    const a = state.detail;
    if (!a) return;
    const status = $('#d-status').value;
    const direction = $('#d-direction').value;
    const note = ($('#d-status-note').value || '').trim();
    const btn = $('#d-status-save');
    setLoading(btn, true);
    try {
      const updated = await updateAppealStatus(a.code, status, { note, by: 'admin', direction });
      state.detail = updated;
      replaceInList(updated);
      renderDetail();
      showToast('Status yeniləndi.', 'success');
    } catch (err) {
      showToast(err?.message || 'Status yenilənmədi.', 'error');
    } finally {
      setLoading(btn, false);
    }
  });

  $('#d-reply-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const a = state.detail;
    if (!a) return;
    const type = $('#d-reply-type').value;
    const text = ($('#d-reply-text').value || '').trim();
    if (text.length < 2) {
      showToast('Mətn yazın.', 'error');
      return;
    }
    const resolve = $('#d-reply-resolve').checked;
    const btn = $('#d-reply-submit');
    setLoading(btn, true);
    try {
      await appendToAppeal(a.code, { type, text, by: 'admin' });
      if (resolve && type === 'reply' && a.status !== 'resolved') {
        await updateAppealStatus(a.code, 'resolved', { note: 'Cavab göndərildi.', by: 'admin' });
      }
      const updated = await getAppeal(a.code);
      if (updated) {
        state.detail = updated;
        replaceInList(updated);
        renderDetail();
      }
      $('#d-reply-text').value = '';
      $('#d-reply-resolve').checked = false;
      showToast(type === 'reply' ? 'Cavab göndərildi.' : 'Qeyd əlavə olundu.', 'success');
    } catch (err) {
      showToast(err?.message || 'Yazı əlavə olunmadı.', 'error');
    } finally {
      setLoading(btn, false);
    }
  });

  $('#d-delete')?.addEventListener('click', async () => {
    const a = state.detail;
    if (!a) return;
    const confirmed = window.confirm(`«${a.code}» müraciətini silmək istədiyinizə əminmisiniz? Bu əməliyyat geri qaytarılmır.`);
    if (!confirmed) return;
    const btn = $('#d-delete');
    setLoading(btn, true);
    try {
      await deleteAppeal(a.code);
      state.appeals = state.appeals.filter((x) => x.code !== a.code);
      state.detail = null;
      closeModal('detail-modal');
      renderCurrentView();
      showToast('Müraciət silindi.', 'success');
    } catch (err) {
      showToast(err?.message || 'Silinmədi.', 'error');
    } finally {
      setLoading(btn, false);
    }
  });
}

function replaceInList(updated) {
  const idx = state.appeals.findIndex((x) => x.code === updated.code);
  if (idx >= 0) state.appeals[idx] = updated;
  else state.appeals.unshift(updated);
  renderCurrentView();
}

/* ------------------------------------------------------------------ */
/* Ayarlar                                                             */
/* ------------------------------------------------------------------ */

function renderSettings() {
  const keyInput = $('#s-gemini-key');
  const modelSel = $('#s-gemini-model');
  if (keyInput && !keyInput.value) {
    try { keyInput.value = localStorage.getItem(CONFIG.storageKeys.geminiKey) || CONFIG.gemini.apiKey || ''; } catch { /* */ }
  }
  if (modelSel) {
    try { modelSel.value = localStorage.getItem(CONFIG.storageKeys.geminiModel) || CONFIG.gemini.model; } catch { /* */ }
  }

  const info = $('#s-storage-info');
  if (info) {
    const total = state.appeals.length;
    const anon = state.appeals.filter((a) => a.anonymous).length;
    info.innerHTML = `
      <div class="detail-row"><dt>Supabase layihəsi</dt><dd>${escapeHtml(CONFIG.supabase.url.replace('https://', '').replace('.supabase.co', ''))}</dd></div>
      <div class="detail-row"><dt>Bucket</dt><dd><code>${escapeHtml(CONFIG.supabase.bucket)}</code></dd></div>
      <div class="detail-row"><dt>Yüklənmiş müraciət</dt><dd>${total} (anonim: ${anon})</dd></div>
      <div class="detail-row"><dt>Oxunmayan fayl</dt><dd>${state.failed.length}</dd></div>
    `;
  }

  const setText = (id, text) => { const el = $(`#${id}`); if (el) el.textContent = text; };
  setText('s-version', `${CONFIG.site.version} · ${CONFIG.site.name}`);
  setText('s-origin', location.origin);
  const session = readSession();
  if (session) setText('s-admin-user', session.username);
  setText('s-loaded-at', state.loadedAt ? formatDate(state.loadedAt.toISOString()) : '—');
}

function initSettingsControls() {
  $('#s-gemini-save')?.addEventListener('click', () => {
    const value = ($('#s-gemini-key')?.value || '').trim();
    const model = $('#s-gemini-model')?.value || CONFIG.gemini.model;
    if (value && !/^AIza[0-9A-Za-z_-]{20,}$/.test(value)) {
      showToast('Açar «AIza» ilə başlayan Google API açarı olmalıdır.', 'error');
      return;
    }
    try {
      if (value) localStorage.setItem(CONFIG.storageKeys.geminiKey, value);
      else localStorage.removeItem(CONFIG.storageKeys.geminiKey);
      localStorage.setItem(CONFIG.storageKeys.geminiModel, model);
    } catch {
      showToast('Brauzer yaddaşı əlçatan deyil.', 'error');
      return;
    }
    showToast(value ? 'Gemini açarı yadda saxlanıldı.' : 'Açar silindi.', 'success');
  });

  $('#s-gemini-clear')?.addEventListener('click', () => {
    try { localStorage.removeItem(CONFIG.storageKeys.geminiKey); } catch { /* */ }
    const input = $('#s-gemini-key');
    if (input) input.value = '';
    showToast('Gemini açarı silindi.', 'info');
  });

  $('#s-export-json')?.addEventListener('click', () => {
    if (!state.appeals.length) {
      showToast('İxrac üçün məlumat yoxdur.', 'info');
      return;
    }
    const stamp = new Date().toISOString().slice(0, 10);
    downloadFile(`bdu-muracietler-${stamp}.json`, JSON.stringify(state.appeals, null, 2), 'application/json');
    showToast(`${state.appeals.length} müraciət JSON faylına ixrac olundu.`, 'success');
  });

  $('#s-export-csv')?.addEventListener('click', () => {
    exportCsv(sortAppeals(state.appeals, 'newest'), 'bdu-muracietler-butun');
  });
}

/* ------------------------------------------------------------------ */
/* Başlanğıc                                                           */
/* ------------------------------------------------------------------ */

let adminUiReady = false;

function initAdminUI() {
  if (adminUiReady) return;
  adminUiReady = true;

  $$('.admin-nav button').forEach((btn) => {
    btn.addEventListener('click', () => setView(btn.dataset.adminNav));
  });
  $('#logout-btn')?.addEventListener('click', logout);
  $('#refresh-btn')?.addEventListener('click', () => loadAllAppeals());

  initAppealsControls();
  initDetailModal();
  initSettingsControls();

  // Sessiya vaxtı bitəndə avtomatik çıxış
  setInterval(() => {
    if (state.authed && !readSession()) logout();
  }, 30000);

  setView('dashboard');
}

function init() {
  initLogin();
  const session = readSession();
  if (session) {
    enterAdmin(session);
  } else {
    const login = $('#login-screen');
    if (login) login.hidden = false;
    const app = $('#admin-app');
    if (app) app.hidden = true;
    $('#login-username')?.focus();
  }
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
