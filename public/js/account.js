/**
 * BDU Müraciət Sistemi — İstifadəçi hesabı (#/account)
 * ------------------------------------------------------------------
 *   • Qeydiyyat (e-poçt + şifrə)
 *   • Giriş / çıxış / sessiya
 *   • Şifrə bərpası (e-poçt linki → yeni şifrə)
 *   • Profil (ad, e-poçt, telefon, fakültə, təhsil səviyyəsi, tələbə ID, bio)
 *   • «Müraciətlərim» siyahısı (user_appeals cədvəli + Storage JSON-lar)
 */
import { CONFIG } from './config.js';
import { FACULTY_OPTIONS, STUDY_LEVELS, STATUSES } from './constants.js';
import {
  initAuth, getAuthState, subscribeAuth, signIn, signUp, signOut,
  requestPasswordReset, updatePassword, updateProfile, clearRecovery,
  translateAuthError
} from './auth.js';
import { listUserAppeals } from './store.js';
import { escapeHtml, formatDate, truncate } from './utils.js';
import { $, showToast, setLoading } from './ui.js';

const MIN_PW = CONFIG.auth.minPasswordLength || 8;

const ui = {
  tab: 'login',
  busy: false,
  recoveryMsg: '',
  myAppeals: [],
  myAppealsLoading: false,
  loadedFor: null,
  /** Son çəkilmiş ekranın açarı — eyni ekranı təkrar-təkrar yenidən çəkməmək üçün */
  renderedKey: ''
};

/* ------------------------------------------------------------------ */
/* Köməkçilər                                                          */
/* ------------------------------------------------------------------ */

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value || '').trim());
}

export function passwordProblem(password, { confirm = null, email = '' } = {}) {
  const pw = String(password || '');
  if (pw.length < MIN_PW) return `Şifrə ən azı ${MIN_PW} simvol olmalıdır.`;
  if (!/[A-Za-zƏə]/.test(pw) || !/\d/.test(pw)) return 'Şifrədə hərflər və ən azı bir rəqəm olmalıdır.';
  if (email && pw.toLowerCase().includes(String(email).trim().toLowerCase())) return 'Şifrə e-poçt ünvanı ilə eyni ola bilməz.';
  if (confirm !== null && pw !== confirm) return 'Şifrələr uyğun gəlmir.';
  return '';
}

function pwField(id, name, label, autoComplete, placeholder = '') {
  return `
    <div class="field">
      <label for="${id}">${label}</label>
      <div class="password-field">
        <input type="password" id="${id}" name="${name}" autocomplete="${autoComplete}" placeholder="${placeholder}" autocapitalize="none" autocorrect="off" spellcheck="false" required>
        <button type="button" class="password-toggle" data-toggle-password="${id}" aria-label="Şifrəni göstər" aria-pressed="false" title="Şifrəni göstər" tabindex="-1">
          <i class="fa-regular fa-eye" aria-hidden="true"></i>
        </button>
      </div>
    </div>`;
}

function emailField(id, name, label, autoComplete, placeholder = 'ad@example.com', value = '') {
  return `
    <div class="field">
      <label for="${id}">${label}</label>
      <input type="email" id="${id}" name="${name}" autocomplete="${autoComplete}" inputmode="email" placeholder="${placeholder}" value="${escapeHtml(value)}" required>
    </div>`;
}

function alertBox(id) {
  return `<div class="form-alert" id="${id}" role="alert" hidden></div>`;
}

function showAlert(id, message, type = 'error') {
  const el = document.getElementById(id);
  if (!el) return;
  if (!message) {
    el.hidden = true;
    el.textContent = '';
    return;
  }
  el.hidden = false;
  el.className = `form-alert form-alert-${type}`;
  el.innerHTML = `<i class="fa-solid ${type === 'error' ? 'fa-circle-exclamation' : type === 'success' ? 'fa-circle-check' : 'fa-circle-info'}" aria-hidden="true"></i><span>${escapeHtml(message)}</span>`;
}

/* ------------------------------------------------------------------ */
/* Şablonlar                                                           */
/* ------------------------------------------------------------------ */

function renderTabs(active) {
  const tab = (id, label, icon) => `
    <button type="button" class="account-tab ${id === active ? 'active' : ''}" data-account-tab="${id}" role="tab" aria-selected="${id === active}">
      <i class="fa-solid ${icon}" aria-hidden="true"></i> ${label}
    </button>`;
  return `
    <div class="account-tabs" role="tablist" aria-label="Hesab bölmələri">
      ${tab('login', 'Giriş', 'fa-right-to-bracket')}
      ${tab('signup', 'Qeydiyyat', 'fa-user-plus')}
      ${tab('forgot', 'Şifrəni unutdum', 'fa-key')}
    </div>`;
}

function templateLogin() {
  return `
    <form class="form-card account-card" id="login-form-acc" novalidate autocomplete="on">
      <h2 class="step-title">Hesabınıza daxil olun</h2>
      <p class="muted small">E-poçt və şifrənizlə daxil olun. Sessiya bu cihazda saxlanılır.</p>
      ${emailField('login-email', 'email', 'E-poçt', 'username')}
      ${pwField('login-password', 'password', 'Şifrə', 'current-password')}
      ${alertBox('login-alert')}
      <div class="form-actions">
        <button type="button" class="btn btn-link" data-account-tab="forgot">Şifrəni unutmusunuz?</button>
        <button type="submit" class="btn btn-primary" id="login-acc-submit">
          <span class="btn-label"><i class="fa-solid fa-right-to-bracket" aria-hidden="true"></i> Daxil ol</span>
          <span class="btn-spinner" hidden><i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> Yoxlanılır…</span>
        </button>
      </div>
      <p class="account-alt">Hesabınız yoxdur? <button type="button" class="btn-link" data-account-tab="signup">Qeydiyyatdan keçin</button></p>
    </form>`;
}

function templateSignup() {
  return `
    <form class="form-card account-card" id="signup-form-acc" novalidate autocomplete="on">
      <h2 class="step-title">Yeni hesab yaradın</h2>
      <p class="muted small">Qeydiyyatdan sonra müraciətlərinizi şəxsi hesabınızdan izləyə biləcəksiniz.</p>
      <div class="field">
        <label for="signup-name">Ad və soyad</label>
        <input type="text" id="signup-name" name="display_name" autocomplete="name" maxlength="120" placeholder="Məsələn: Ayan Məmmədova" required>
      </div>
      ${emailField('signup-email', 'email', 'E-poçt', 'email')}
      ${pwField('signup-password', 'password', 'Şifrə', 'new-password', `Ən azı ${MIN_PW} simvol, hərf və rəqəm`)}
      ${pwField('signup-password2', 'password2', 'Şifrənin təkrarı', 'new-password')}
      ${alertBox('signup-alert')}
      <div class="form-actions">
        <button type="submit" class="btn btn-primary" id="signup-acc-submit">
          <span class="btn-label"><i class="fa-solid fa-user-plus" aria-hidden="true"></i> Qeydiyyatdan keç</span>
          <span class="btn-spinner" hidden><i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> Göndərilir…</span>
        </button>
      </div>
      <p class="account-alt">Artıq hesabınız var? <button type="button" class="btn-link" data-account-tab="login">Daxil olun</button></p>
    </form>`;
}

function templateForgot() {
  return `
    <form class="form-card account-card" id="forgot-form-acc" novalidate autocomplete="on">
      <h2 class="step-title">Şifrənizi bərpa edin</h2>
      <p class="muted small">E-poçt ünvanınızı yazın — şifrə yeniləmə linki göndəriləcək.</p>
      ${emailField('forgot-email', 'email', 'E-poçt', 'email')}
      ${alertBox('forgot-alert')}
      <div class="form-actions">
        <button type="button" class="btn btn-outline" data-account-tab="login"><i class="fa-solid fa-arrow-left" aria-hidden="true"></i> Geri</button>
        <button type="submit" class="btn btn-primary" id="forgot-acc-submit">
          <span class="btn-label"><i class="fa-solid fa-paper-plane" aria-hidden="true"></i> Link göndər</span>
          <span class="btn-spinner" hidden><i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> Göndərilir…</span>
        </button>
      </div>
    </form>`;
}

function templateRecovery() {
  return `
    <form class="form-card account-card" id="recovery-form" novalidate>
      <h2 class="step-title">Yeni şifrə təyin edin</h2>
      <p class="muted small">Bərpa linki təsdiqləndi. Yeni şifrənizi yazın.</p>
      ${pwField('recovery-password', 'password', 'Yeni şifrə', 'new-password', `Ən azı ${MIN_PW} simvol, hərf və rəqəm`)}
      ${pwField('recovery-password2', 'password2', 'Yeni şifrənin təkrarı', 'new-password')}
      ${alertBox('recovery-alert')}
      <div class="form-actions">
        <button type="submit" class="btn btn-primary" id="recovery-submit">
          <span class="btn-label"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Şifrəni yenilə</span>
          <span class="btn-spinner" hidden><i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> Yenilənir…</span>
        </button>
      </div>
    </form>`;
}

function templateProfile(auth) {
  const p = auth.profile || {};
  const user = auth.user || {};
  const facultyOptions = ['<option value="">Seçin (istəyə bağlı)</option>']
    .concat(FACULTY_OPTIONS.map((f) => `<option value="${escapeHtml(f)}" ${p.faculty === f ? 'selected' : ''}>${escapeHtml(f)}</option>`))
    .join('');
  const levelOptions = ['<option value="">Seçin (istəyə bağlı)</option>']
    .concat(STUDY_LEVELS.map((s) => `<option value="${escapeHtml(s.id)}" ${p.study_level === s.id ? 'selected' : ''}>${escapeHtml(s.label)}</option>`))
    .join('');

  const setupNote = auth.profileTableMissing
    ? `<div class="form-alert form-alert-info" role="status"><i class="fa-solid fa-circle-info" aria-hidden="true"></i><span>Profil cədvəli hələ yaradılmayıb. Supabase SQL Editor-də <code>supabase/schema.sql</code> skriptini işlədin — <a href="${escapeHtml(CONFIG.supabase.sqlEditorUrl)}" target="_blank" rel="noopener noreferrer">SQL Editor</a>.</span></div>`
    : '';

  return `
    <div class="account-grid">
      <section class="form-card account-card">
        <h2 class="step-title"><i class="fa-solid fa-id-card" aria-hidden="true"></i> Şəxsi hesab</h2>
        <p class="muted small">Hesab: <strong>${escapeHtml(user.email || p.email || '')}</strong></p>
        ${setupNote}
        <form id="profile-form" novalidate>
          <div class="field">
            <label for="profile-email">E-poçt</label>
            <input type="email" id="profile-email" value="${escapeHtml(user.email || p.email || '')}" readonly disabled>
            <p class="hint">E-poçt dəyişdirilə bilməz.</p>
          </div>
          <div class="field">
            <label for="profile-name">Ad və soyad</label>
            <input type="text" id="profile-name" name="full_name" maxlength="120" value="${escapeHtml(p.full_name || '')}" placeholder="Məsələn: Ayan Məmmədova">
          </div>
          <div class="field-row">
            <div class="field">
              <label for="profile-phone">Telefon</label>
              <input type="tel" id="profile-phone" name="phone" maxlength="30" value="${escapeHtml(p.phone || '')}" placeholder="+994 50 000 00 00">
            </div>
            <div class="field">
              <label for="profile-student-id">Tələbə / işçi ID</label>
              <input type="text" id="profile-student-id" name="student_id" maxlength="30" value="${escapeHtml(p.student_id || '')}">
            </div>
          </div>
          <div class="field-row">
            <div class="field">
              <label for="profile-faculty">Fakültə / bölmə</label>
              <select id="profile-faculty" name="faculty">${facultyOptions}</select>
            </div>
            <div class="field">
              <label for="profile-level">Təhsil səviyyəsi</label>
              <select id="profile-level" name="study_level">${levelOptions}</select>
            </div>
          </div>
          <div class="field">
            <label for="profile-bio">Haqqınızda (istəyə bağlı)</label>
            <textarea id="profile-bio" name="bio" rows="3" maxlength="1000" placeholder="Qısa məlumat…">${escapeHtml(p.bio || '')}</textarea>
          </div>
          ${alertBox('profile-alert')}
          <div class="form-actions">
            <button type="submit" class="btn btn-primary" id="profile-save">
              <span class="btn-label"><i class="fa-solid fa-floppy-disk" aria-hidden="true"></i> Yadda saxla</span>
              <span class="btn-spinner" hidden><i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> Saxlanılır…</span>
            </button>
          </div>
        </form>
      </section>

      <div class="account-side">
        <section class="form-card account-card">
          <h2 class="step-title"><i class="fa-solid fa-lock" aria-hidden="true"></i> Şifrəni dəyişdir</h2>
          <form id="change-password-form" novalidate>
            ${pwField('chg-password', 'password', 'Yeni şifrə', 'new-password', `Ən azı ${MIN_PW} simvol`)}
            ${pwField('chg-password2', 'password2', 'Yeni şifrənin təkrarı', 'new-password')}
            ${alertBox('chg-alert')}
            <div class="form-actions">
              <button type="submit" class="btn btn-outline" id="chg-submit">
                <span class="btn-label">Şifrəni yenilə</span>
                <span class="btn-spinner" hidden><i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> Yenilənir…</span>
              </button>
            </div>
          </form>
        </section>

        <section class="form-card account-card">
          <h2 class="step-title"><i class="fa-solid fa-file-lines" aria-hidden="true"></i> Müraciətlərim</h2>
          <p class="muted small">Hesabınıza bağlı müraciətlər.</p>
          <div id="my-appeals-list" class="my-appeals"><p class="muted small">Yüklənir…</p></div>
          <div class="form-actions">
            <button type="button" class="btn btn-outline btn-sm" id="my-appeals-refresh"><i class="fa-solid fa-rotate" aria-hidden="true"></i> Yenilə</button>
            <button type="button" class="btn btn-danger btn-sm" id="account-logout"><i class="fa-solid fa-right-from-bracket" aria-hidden="true"></i> Hesabdan çıxış</button>
          </div>
        </section>
      </div>
    </div>`;
}

/* ------------------------------------------------------------------ */
/* Render                                                              */
/* ------------------------------------------------------------------ */

function renderAccount(force = false) {
  const root = $('#account-content');
  if (!root) return;
  const auth = getAuthState();
  const stateEl = $('#account-status');
  if (stateEl) {
    stateEl.innerHTML = auth.user
      ? `<span class="account-chip is-in"><i class="fa-solid fa-circle-user" aria-hidden="true"></i> ${escapeHtml((auth.profile && auth.profile.full_name) || auth.user.email || 'Hesab')}</span>`
      : '<span class="account-chip"><i class="fa-solid fa-circle-user" aria-hidden="true"></i> Qonaq (giriş edilməyib)</span>';
  }

  /* Vacib: auth vəziyyəti hər dəyişəndə (token yenilənməsi, INITIAL_SESSION və s.)
     formu yenidən çəkmək istifadəçinin yazdığı şifrəni silir və fokusu itirir.
     Ona görə ekran açarı dəyişmədikcə DOM-a toxunmuruq. */
  const key = auth.recovery ? 'recovery' : auth.user ? `user:${auth.user.id}` : `guest:${ui.tab}`;
  if (!force && key === ui.renderedKey && root.querySelector('form, .account-grid, #idle-card')) {
    if (auth.user) bindProfileForm();
    return;
  }
  ui.renderedKey = key;

  if (auth.recovery) {
    root.innerHTML = templateRecovery();
    return;
  }

  if (auth.user) {
    root.innerHTML = templateProfile(auth);
    loadMyAppeals();
    return;
  }

  root.innerHTML = renderTabs(ui.tab) + (
    ui.tab === 'signup' ? templateSignup()
      : ui.tab === 'forgot' ? templateForgot()
        : templateLogin()
  );
}

function bindProfileForm() { /* profil formu hadisələri delegasiya ilə işləyir */ }

async function loadMyAppeals() {
  const auth = getAuthState();
  const box = $('#my-appeals-list');
  if (!box || !auth.user) return;
  if (ui.loadedFor === auth.user.id && !ui.myAppealsLoading && ui.myAppeals.length) {
    renderMyAppeals();
    return;
  }
  ui.myAppealsLoading = true;
  box.innerHTML = '<p class="muted small">Yüklənir…</p>';
  try {
    const res = await listUserAppeals(auth.user.id);
    ui.myAppeals = res.appeals || [];
    ui.loadedFor = auth.user.id;
    ui.myAppealsMissing = Boolean(res.missing);
  } catch (err) {
    ui.myAppeals = [];
    ui.myAppealsError = err?.message || '';
  } finally {
    ui.myAppealsLoading = false;
  }
  renderMyAppeals();
}

function renderMyAppeals() {
  const box = $('#my-appeals-list');
  if (!box) return;
  if (ui.myAppealsMissing) {
    box.innerHTML = '<p class="muted small">Müraciət əlaqəsi cədvəli (user_appeals) hələ yaradılmayıb — supabase/schema.sql skriptini işlədin.</p>';
    return;
  }
  if (!ui.myAppeals.length) {
    box.innerHTML = '<p class="muted small">Hesabınıza bağlı müraciət yoxdur. Giriş etdiyiniz halda göndərdiyiniz müraciətlər burada görünür.</p>';
    return;
  }
  box.innerHTML = ui.myAppeals.map((a) => {
    const st = STATUSES[a.status] || STATUSES.new;
    return `
      <article class="my-appeal" data-my-appeal="${escapeHtml(a.code)}">
        <div class="my-appeal-top">
          <strong>${escapeHtml(truncate(a.subject || 'Müraciət', 60))}</strong>
          <span class="badge ${st.cls}">${escapeHtml(st.label)}</span>
        </div>
        <small>${escapeHtml(a.code)} · ${escapeHtml(formatDate(a.created_at))}</small>
      </article>`;
  }).join('');
}

/* ------------------------------------------------------------------ */
/* Hadisələr                                                           */
/* ------------------------------------------------------------------ */

function setTab(tab) {
  ui.tab = tab;
  renderAccount();
}

function bindDelegated(root) {
  if (!root || root.dataset.bound === '1') return;
  root.dataset.bound = '1';

  // Tab keçidləri
  root.addEventListener('click', (e) => {
    const tabBtn = e.target.closest('[data-account-tab]');
    if (tabBtn) {
      setTab(tabBtn.dataset.accountTab);
      return;
    }
  });

  /* Göz düyməsi: pointerdown-da preventDefault edirik ki, input fokusu və
     kursor mövqeyi itməsin; düymə klikləndikdə şifrə yazmaq davam edir. */
  const applyToggle = (toggle) => {
    const input = document.getElementById(toggle.dataset.togglePassword);
    if (!input) return;
    const show = input.type === 'password';
    input.type = show ? 'text' : 'password';
    toggle.setAttribute('aria-pressed', String(show));
    toggle.setAttribute('aria-label', show ? 'Şifrəni gizlət' : 'Şifrəni göstər');
    toggle.title = show ? 'Şifrəni gizlət' : 'Şifrəni göstər';
    toggle.classList.toggle('is-active', show);
    const icon = toggle.querySelector('i');
    if (icon) {
      icon.classList.toggle('fa-eye', !show);
      icon.classList.toggle('fa-eye-slash', show);
    }
    try {
      input.focus({ preventScroll: true });
      const end = input.value.length;
      input.setSelectionRange(end, end);
    } catch { /* bəzi brauzerlərdə setSelectionRange olmaya bilər */ }
  };

  let lastPointerToggleAt = 0;

  root.addEventListener('pointerdown', (e) => {
    const toggle = e.target.closest('[data-toggle-password]');
    if (!toggle) return;
    e.preventDefault();
    lastPointerToggleAt = Date.now();
    applyToggle(toggle);
  });

  root.addEventListener('mousedown', (e) => {
    if (e.target.closest('[data-toggle-password]')) e.preventDefault();
  });

  root.addEventListener('click', (e) => {
    const toggle = e.target.closest('[data-toggle-password]');
    if (!toggle) return;
    // pointerdown artıq işləyib — təkrar toggle olmasın (klaviatura kliki üçün isə işləyir)
    if (Date.now() - lastPointerToggleAt < 600) return;
    applyToggle(toggle);
  });

  // Formalar (submit — delegasiya ilə)
  root.addEventListener('submit', async (e) => {
    const form = e.target;
    const id = form?.id;
    if (!id) return;
    if (['login-form-acc', 'signup-form-acc', 'forgot-form-acc', 'recovery-form', 'profile-form', 'change-password-form'].includes(id)) {
      e.preventDefault();
      await handleFormSubmit(id, form);
    }
  });

  root.addEventListener('click', (e) => {
    if (e.target.closest('#account-logout')) doLogout();
    if (e.target.closest('#my-appeals-refresh')) {
      ui.loadedFor = null;
      ui.myAppeals = [];
      loadMyAppeals();
    }
  });
}

async function handleFormSubmit(id, form) {
  if (id === 'login-form-acc') {
    const email = $('#login-email')?.value || '';
    const password = $('#login-password')?.value || '';
    showAlert('login-alert', '');
    if (!isValidEmail(email)) return showAlert('login-alert', 'E-poçt ünvanı düzgün deyil.');
    if (!password) return showAlert('login-alert', 'Şifrəni yazın.');
    const btn = $('#login-acc-submit');
    setLoading(btn, true);
    try {
      const res = await signIn({ email, password });
      if (!res.ok) return showAlert('login-alert', res.message);
      showToast('Hesabınıza daxil oldunuz.', 'success');
      ui.tab = 'login';
      renderAccount();
      // Səhifədəki digər hissələr (başlıq, müraciət forması) yenilənsin
      window.dispatchEvent(new CustomEvent('bdu:auth-changed'));
    } finally {
      setLoading(btn, false);
    }
    return;
  }

  if (id === 'signup-form-acc') {
    const displayName = ($('#signup-name')?.value || '').trim();
    const email = ($('#signup-email')?.value || '').trim();
    const password = $('#signup-password')?.value || '';
    const password2 = $('#signup-password2')?.value || '';
    showAlert('signup-alert', '');
    if (displayName.length < 2) return showAlert('signup-alert', 'Ad və soyadı yazın.');
    if (!isValidEmail(email)) return showAlert('signup-alert', 'E-poçt ünvanı düzgün deyil.');
    const problem = passwordProblem(password, { confirm: password2, email });
    if (problem) return showAlert('signup-alert', problem);
    const btn = $('#signup-acc-submit');
    setLoading(btn, true);
    try {
      const res = await signUp({ email, password, displayName });
      if (!res.ok) return showAlert('signup-alert', res.message);
      if (res.needsConfirmation) {
        showAlert('signup-alert', res.message, 'success');
        showToast('Qeydiyyat alındı — e-poçtunuzu təsdiqləyin.', 'success', 5000);
      } else {
        showToast('Qeydiyyat tamamlandı. Hesabınıza daxil oldunuz.', 'success');
        renderAccount();
        window.dispatchEvent(new CustomEvent('bdu:auth-changed'));
      }
    } finally {
      setLoading(btn, false);
    }
    return;
  }

  if (id === 'forgot-form-acc') {
    const email = ($('#forgot-email')?.value || '').trim();
    showAlert('forgot-alert', '');
    if (!isValidEmail(email)) return showAlert('forgot-alert', 'E-poçt ünvanı düzgün deyil.');
    const btn = $('#forgot-acc-submit');
    setLoading(btn, true);
    try {
      const res = await requestPasswordReset(email);
      if (!res.ok) return showAlert('forgot-alert', res.message);
      showAlert('forgot-alert', res.message, 'success');
    } finally {
      setLoading(btn, false);
    }
    return;
  }

  if (id === 'recovery-form') {
    const password = $('#recovery-password')?.value || '';
    const password2 = $('#recovery-password2')?.value || '';
    showAlert('recovery-alert', '');
    const problem = passwordProblem(password, { confirm: password2 });
    if (problem) return showAlert('recovery-alert', problem);
    const btn = $('#recovery-submit');
    setLoading(btn, true);
    try {
      const res = await updatePassword(password);
      if (!res.ok) return showAlert('recovery-alert', res.message);
      showToast('Şifrəniz yeniləndi.', 'success');
      clearRecovery();
      renderAccount();
    } finally {
      setLoading(btn, false);
    }
    return;
  }

  if (id === 'profile-form') {
    showAlert('profile-alert', '');
    const btn = $('#profile-save');
    setLoading(btn, true);
    try {
      const res = await updateProfile({
        full_name: $('#profile-name')?.value,
        phone: $('#profile-phone')?.value,
        faculty: $('#profile-faculty')?.value,
        study_level: $('#profile-level')?.value,
        student_id: $('#profile-student-id')?.value,
        bio: $('#profile-bio')?.value
      });
      if (!res.ok) {
        showAlert('profile-alert', res.message);
        return;
      }
      showAlert('profile-alert', 'Profil məlumatları yadda saxlanıldı.', 'success');
      showToast('Profil yeniləndi.', 'success');
      window.dispatchEvent(new CustomEvent('bdu:auth-changed'));
    } finally {
      setLoading(btn, false);
    }
    return;
  }

  if (id === 'change-password-form') {
    const password = $('#chg-password')?.value || '';
    const password2 = $('#chg-password2')?.value || '';
    showAlert('chg-alert', '');
    const problem = passwordProblem(password, { confirm: password2 });
    if (problem) return showAlert('chg-alert', problem);
    const btn = $('#chg-submit');
    setLoading(btn, true);
    try {
      const res = await updatePassword(password);
      if (!res.ok) return showAlert('chg-alert', res.message);
      $('#chg-password').value = '';
      $('#chg-password2').value = '';
      showAlert('chg-alert', 'Şifrə yeniləndi.', 'success');
      showToast('Şifrəniz yeniləndi.', 'success');
    } finally {
      setLoading(btn, false);
    }
    return;
  }
}

async function doLogout() {
  const res = await signOut();
  if (!res.ok) {
    showToast(res.message, 'error');
    return;
  }
  ui.loadedFor = null;
  ui.myAppeals = [];
  ui.tab = 'login';
  showToast('Hesabdan çıxdınız.', 'success');
  renderAccount();
  window.dispatchEvent(new CustomEvent('bdu:auth-changed'));
}

/* ------------------------------------------------------------------ */
/* Başlanğıc                                                           */
/* ------------------------------------------------------------------ */

let started = false;

export async function initAccount() {
  if (started) return;
  started = true;
  const root = $('#account-content');
  if (!root) return;
  bindDelegated(root);
  root.innerHTML = '<p class="muted">Yüklənir…</p>';
  await initAuth();
  subscribeAuth(() => {
    const section = $('#view-account');
    if (section && !section.hidden) renderAccount();
  });
  renderAccount();
}

/** #/account marşrutuna daxil olarkən çağırılır. */
export function openAccount() {
  const root = $('#account-content');
  if (!root) return;
  if (!started) {
    initAccount();
    return;
  }
  renderAccount();
}

/** URL-də şifrə bərpası/email təsdiqi parametrləri olubsa hesab bölməsinə keçir. */
export function handleAuthRedirect() {
  const search = new URLSearchParams(location.search);
  const hashRaw = (location.hash || '').replace(/^#/, '');
  const hashParams = new URLSearchParams(hashRaw.includes('=') ? hashRaw : '');
  const hasAuthParams = ['access_token', 'error_description', 'error_code', 'type'].some(
    (k) => search.has(k) || hashParams.has(k)
  );
  if (!hasAuthParams) return false;
  // Supabase-js URL-i özü təmizləyir; biz hesab səhifəsinə keçirik.
  if (!location.hash.startsWith('#/account')) location.hash = '#/account';
  return true;
}

/** Başlıqda hesab düyməsinin mətnini yeniləyir. */
export function updateAccountIndicator() {
  const link = $('#account-nav-link');
  if (!link) return;
  const auth = getAuthState();
  const label = link.querySelector('.account-nav-label');
  if (!label) return;
  if (auth.user) {
    const name = (auth.profile && auth.profile.full_name) || auth.user.email || 'Hesab';
    label.textContent = String(name).split(' ')[0] || 'Hesab';
    link.classList.add('is-authed');
    link.setAttribute('title', `Hesab: ${auth.user.email || ''}`);
  } else {
    label.textContent = 'Hesab';
    link.classList.remove('is-authed');
    link.setAttribute('title', 'Hesabınıza daxil olun');
  }
}

export const __accountInternals = { ui, renderAccount, templateLogin, templateSignup, templateForgot };
