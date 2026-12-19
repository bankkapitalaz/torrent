/**
 * BDU Müraciət Sistemi — ictimai tətbiq
 * Router: #/ (ana səhifə), #/apply (sorğu göndər), #/track (izləmə)
 */
import { CONFIG } from './config.js';
import {
  CATEGORIES, CATEGORY_GROUPS, STATUSES, FACULTY_OPTIONS, STUDY_LEVELS,
  HISTORY_TYPE_LABELS, PROCESS_STAGES
} from './constants.js';
import {
  escapeHtml, formatDate, formatBytes, validateStep, validateAppeal,
  getCategory, truncate
} from './utils.js';
import {
  createAppeal, saveAppeal, uploadAttachment, verifyAppealAccess, appendToAppeal,
  listAttachments, getAttachmentUrl, getSettings, resolveAiBaseUrl, pingAi,
  listSavedAppeals, saveLocalAppeal, removeLocalAppeal, linkAppealToUser
} from './store.js';
import { SUGGESTED_QUESTIONS, answerQuestion } from './chatbot.js';
import { initAccount, openAccount, handleAuthRedirect, updateAccountIndicator, isValidEmail } from './account.js';
import { initAuth, getAuthState, subscribeAuth } from './auth.js';
import { $, $$, showToast, copyText, setLoading, clearErrors, showFieldErrors } from './ui.js';

const state = {
  route: 'home',
  apply: { step: 1, files: [], submitting: false, lastResult: null },
  track: { code: '', pin: '', appeal: null, attachments: [], open: false, busy: false },
  chat: { open: false, busy: false, messages: [], aiUrl: '', aiOnline: null }
};

const PRIORITY_LABELS = { normal: 'Adi', high: 'Vacib', critical: 'Təcili' };

function vibrate(ms = 10) {
  if (navigator.vibrate) {
    try { navigator.vibrate(ms); } catch { /* dəstəklənmir */ }
  }
}

/* ------------------------------------------------------------------ */
/* Router                                                              */
/* ------------------------------------------------------------------ */

function parseHash() {
  const raw = (location.hash || '#/').replace(/^#/, '');
  const path = raw.split('?')[0] || '/';
  const params = new URLSearchParams(raw.split('?')[1] || '');
  if (path.startsWith('/apply')) return { route: 'apply', params };
  if (path.startsWith('/track')) return { route: 'track', params };
  if (path.startsWith('/account')) return { route: 'account', params };
  return { route: 'home', params };
}

function navigate(route, params) {
  const hash = { home: '#/', apply: '#/apply', track: '#/track', account: '#/account' }[route] || '#/';
  if (location.hash !== hash) {
    location.hash = params ? `${hash}?${params}` : hash;
  } else {
    renderRoute();
  }
}

function renderRoute() {
  const { route, params } = parseHash();
  state.route = route;

  $$('.view').forEach((view) => {
    view.hidden = view.dataset.view !== route;
  });
  $$('.main-nav a[data-nav]').forEach((link) => {
    const active = link.dataset.nav === route;
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  closeMobileNav();
  window.scrollTo({ top: 0, behavior: 'auto' });

  if (route === 'track') {
    if (params && params.get('code')) {
      const codeInput = $('#track-code');
      if (codeInput) codeInput.value = params.get('code');
    }
    renderSavedAppeals();
    $('#track-code')?.focus({ preventScroll: true });
  }
  if (route === 'apply') {
    if (state.apply.step === 1) $('#f-category')?.focus({ preventScroll: true });
  }
  if (route === 'account') {
    openAccount();
  }
}

/* ------------------------------------------------------------------ */
/* Mobil menyu                                                         */
/* ------------------------------------------------------------------ */

function closeMobileNav() {
  const nav = $('#main-nav');
  const toggle = $('#nav-toggle');
  if (!nav || !toggle) return;
  nav.classList.remove('open');
  toggle.setAttribute('aria-expanded', 'false');
  toggle.setAttribute('aria-label', 'Menyunu aç');
}

function initNav() {
  const toggle = $('#nav-toggle');
  const nav = $('#main-nav');
  if (!toggle || !nav) return;
  toggle.addEventListener('click', () => {
    const open = nav.classList.toggle('open');
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Menyunu bağla' : 'Menyunu aç');
  });
  nav.addEventListener('click', (e) => {
    if (e.target.closest('a')) closeMobileNav();
  });
  document.addEventListener('click', (e) => {
    if (!e.target.closest('.header-inner')) closeMobileNav();
  });
}

/* ------------------------------------------------------------------ */
/* SORĞU FORMASI (3 addım)                                             */
/* ------------------------------------------------------------------ */

const DRAFT_KEY = CONFIG.storageKeys.draft;
const MAX_FILES = 3;
const ALLOWED_TYPES = CONFIG.limits.attachmentTypes;

function fillSelect(select, options, placeholder) {
  if (!select) return;
  const opts = [];
  if (placeholder !== undefined) opts.push(`<option value="">${escapeHtml(placeholder)}</option>`);
  opts.push(...options.map((o) => `<option value="${escapeHtml(o.value)}">${escapeHtml(o.label)}</option>`));
  select.innerHTML = opts.join('');
}

/** Kateqoriya seçimini qruplar üzrə doldurur (<optgroup>) */
function fillCategorySelect() {
  const select = $('#f-category');
  if (!select) return;
  const groups = CATEGORY_GROUPS.map((group) => {
    const items = CATEGORIES.filter((c) => c.group === group.id);
    if (!items.length) return '';
    return `<optgroup label="${escapeHtml(group.label)}">${
      items.map((c) => `<option value="${escapeHtml(c.id)}">${escapeHtml(c.label)}</option>`).join('')
    }</optgroup>`;
  }).join('');
  select.innerHTML = `<option value="">Kateqoriya seçin…</option>${groups}`;
}

function initApplyForm() {
  fillCategorySelect();
  fillSelect(
    $('#f-faculty'),
    FACULTY_OPTIONS.map((f) => ({ value: f, label: f })),
    'Seçin (istəyə bağlı)'
  );
  fillSelect(
    $('#f-level'),
    STUDY_LEVELS.map((s) => ({ value: s.id, label: s.label })),
    'Seçin (istəyə bağlı)'
  );

  const form = $('#apply-form');
  if (!form) return;

  const categorySelect = $('#f-category');
  categorySelect.addEventListener('change', () => {
    const cat = CATEGORIES.find((c) => c.id === categorySelect.value);
    const preview = $('#route-preview');
    if (cat && preview) {
      preview.hidden = false;
      preview.innerHTML = `<i class="fa-solid fa-diagram-project" aria-hidden="true"></i> İlkin yönləndirmə: <strong>${escapeHtml(cat.unit)}</strong>`;
    } else if (preview) {
      preview.hidden = true;
      preview.innerHTML = '';
    }
    saveDraft();
  });

  const bindCounter = (inputId, counterId, max) => {
    const input = $(`#${inputId}`);
    const counter = $(`#${counterId}`);
    if (!input || !counter) return;
    const update = () => { counter.textContent = `${input.value.length} / ${max}`; };
    input.addEventListener('input', update);
    update();
  };
  bindCounter('f-subject', 'subject-counter', CONFIG.limits.subjectMax);
  bindCounter('f-description', 'description-counter', CONFIG.limits.descriptionMax);

  const anon = $('#f-anonymous');
  const named = $('#named-fields');
  const syncAnon = () => {
    const isAnon = anon.checked;
    named.hidden = isAnon;
    named.querySelectorAll('input').forEach((input) => {
      input.disabled = isAnon;
      if (isAnon) input.value = '';
    });
    ['f-name-error', 'f-email-error', 'f-phone-error', 'f-contact-error'].forEach((id) => {
      const el = document.getElementById(id);
      if (el) el.textContent = '';
    });
  };
  anon.addEventListener('change', () => { syncAnon(); saveDraft(); });
  syncAnon();

  const fileInput = $('#f-attachments');
  fileInput.addEventListener('change', () => {
    const errEl = $('#f-attachments-error');
    errEl.textContent = '';
    const chosen = [...fileInput.files];
    for (const file of chosen) {
      if (state.apply.files.length >= MAX_FILES) {
        errEl.textContent = `Maksimum ${MAX_FILES} fayl əlavə etmək olar.`;
        break;
      }
      if (!ALLOWED_TYPES.includes(file.type)) {
        errEl.textContent = `«${file.name}» faylının növü dəstəklənmir (PDF, PNG, JPG, DOCX, TXT).`;
        continue;
      }
      if (file.size > CONFIG.limits.attachmentMaxBytes) {
        errEl.textContent = `«${file.name}» faylı 5 MB-dan böyükdür.`;
        continue;
      }
      if (file.size === 0) {
        errEl.textContent = `«${file.name}» boş fayldır.`;
        continue;
      }
      const dupe = state.apply.files.some((f) => f.name === file.name && f.size === file.size);
      if (dupe) continue;
      state.apply.files.push(file);
    }
    fileInput.value = '';
    renderAttachmentList();
  });

  $('#attachment-list').addEventListener('click', (e) => {
    const btn = e.target.closest('[data-remove-file]');
    if (!btn) return;
    const idx = Number(btn.dataset.removeFile);
    state.apply.files.splice(idx, 1);
    renderAttachmentList();
  });

  form.addEventListener('click', (e) => {
    const next = e.target.closest('[data-next]');
    const prev = e.target.closest('[data-prev]');
    if (next) goToStep(Number(next.dataset.next));
    if (prev) goToStep(Number(prev.dataset.prev));
  });

  form.addEventListener('submit', (e) => {
    e.preventDefault();
    submitAppeal();
  });

  form.addEventListener('input', (e) => {
    if (e.target.id === 'f-attachments') return;
    saveDraft();
  });
  form.addEventListener('change', saveDraft);

  restoreDraft();
  updateStepper();

  const catParam = new URLSearchParams((location.hash.split('?')[1] || '')).get('cat');
  if (catParam && CATEGORIES.some((c) => c.id === catParam)) {
    $('#f-category').value = catParam;
    $('#f-category').dispatchEvent(new Event('change'));
  }

  $('#success-track-btn')?.addEventListener('click', () => {
    const res = state.apply.lastResult;
    if (!res) return;
    state.track.code = res.code;
    state.track.pin = res.pin;
    navigate('track');
    const codeInput = $('#track-code');
    const pinInput = $('#track-pin');
    if (codeInput) codeInput.value = res.code;
    if (pinInput) pinInput.value = res.pin;
    $('#track-form')?.requestSubmit();
  });
  $('#success-new-btn')?.addEventListener('click', () => resetApply());
}

function renderAttachmentList() {
  const list = $('#attachment-list');
  if (!list) return;
  list.innerHTML = state.apply.files.map((file, i) => `
    <li class="attachment-item">
      <span class="attachment-icon"><i class="fa-solid fa-paperclip" aria-hidden="true"></i></span>
      <span class="attachment-name">${escapeHtml(file.name)}<small>${formatBytes(file.size)}</small></span>
      <button type="button" class="icon-btn" data-remove-file="${i}" aria-label="${escapeHtml(file.name)} faylını sil">
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    </li>
  `).join('');
}

function collectApplyData() {
  const v = (id) => (document.getElementById(id)?.value || '').trim();
  const anonymous = Boolean($('#f-anonymous')?.checked);
  return {
    category: v('f-category'),
    subject: v('f-subject'),
    description: v('f-description'),
    faculty: v('f-faculty'),
    study_level: v('f-level'),
    priority: v('f-priority') || 'normal',
    anonymous,
    full_name: anonymous ? '' : v('f-name'),
    email: anonymous ? '' : v('f-email'),
    phone: anonymous ? '' : v('f-phone'),
    consent: Boolean($('#f-consent')?.checked)
  };
}

function updateStepper() {
  const step = state.apply.step;
  $$('#apply-stepper li').forEach((li) => {
    const n = Number(li.dataset.step);
    li.classList.toggle('active', n === step);
    li.classList.toggle('done', n < step);
    li.setAttribute('aria-current', n === step ? 'step' : 'false');
  });
  $$('#apply-form .form-step').forEach((fs) => {
    fs.hidden = Number(fs.dataset.step) !== step;
  });
  const success = $('#apply-success');
  const form = $('#apply-form');
  const stepper = $('#apply-stepper');
  if (success && form && stepper) {
    const done = !success.hidden;
    form.hidden = done;
    stepper.hidden = done;
  }
}

function goToStep(step) {
  const current = state.apply.step;
  const form = $('#apply-form');
  if (!form) return;

  if (step > current) {
    clearErrors(form);
    const data = collectApplyData();
    const { valid, errors } = validateStep(current, data, CONFIG.limits);
    if (!valid) {
      showFieldErrors(form, errors);
      return;
    }
  }

  state.apply.step = Math.min(3, Math.max(1, step));
  if (state.apply.step === 3) renderReview();
  updateStepper();
  const scrollTarget = $('#apply-stepper');
  if (scrollTarget) scrollTarget.scrollIntoView({ behavior: 'smooth', block: 'start' });
  saveDraft();
}

function renderReview() {
  const box = $('#review-box');
  if (!box) return;
  const d = collectApplyData();
  const cat = getCategory(d.category);
  const level = STUDY_LEVELS.find((s) => s.id === d.study_level)?.label || '—';
  const rows = [
    ['Kateqoriya', cat.label],
    ['Mövzu', d.subject || '—'],
    ['Məsələ', d.description || '—'],
    ['Yönləndiriləcək bölmə', cat.unit],
    ['Fakültə / bölmə', d.faculty || '—'],
    ['Təhsil səviyyəsi', level],
    ['Prioritet', PRIORITY_LABELS[d.priority] || 'Adi'],
    ['Müraciət növü', d.anonymous ? 'Anonim' : 'Adlı'],
    ['Ad və soyad', d.anonymous ? '— (anonim)' : (d.full_name || '—')],
    ['E-poçt', d.anonymous ? '—' : (d.email || '—')],
    ['Telefon', d.anonymous ? '—' : (d.phone || '—')],
    ['Əlavə fayllar', state.apply.files.length ? state.apply.files.map((f) => f.name).join(', ') : '—']
  ];
  box.innerHTML = rows.map(([label, value]) => `
    <div class="review-row">
      <dt>${escapeHtml(label)}</dt>
      <dd>${escapeHtml(truncate(String(value), 300))}</dd>
    </div>
  `).join('');
}

function saveDraft() {
  try {
    const d = collectApplyData();
    localStorage.setItem(DRAFT_KEY, JSON.stringify({ ...d, step: state.apply.step, saved_at: Date.now() }));
  } catch {
    /* brauzer yaddaşı əlçatan deyilsə keç */
  }
}

function restoreDraft() {
  let draft = null;
  try {
    draft = JSON.parse(localStorage.getItem(DRAFT_KEY) || 'null');
  } catch {
    draft = null;
  }
  if (!draft || typeof draft !== 'object') return;

  const set = (id, value) => {
    const el = document.getElementById(id);
    if (el && value !== undefined && value !== null) el.value = value;
  };
  set('f-category', draft.category);
  set('f-subject', draft.subject);
  set('f-description', draft.description);
  set('f-faculty', draft.faculty);
  set('f-level', draft.study_level);
  set('f-priority', draft.priority);
  if (draft.anonymous) {
    const anon = $('#f-anonymous');
    anon.checked = true;
    anon.dispatchEvent(new Event('change'));
  } else {
    set('f-name', draft.full_name);
    set('f-email', draft.email);
    set('f-phone', draft.phone);
  }
  if (draft.category) $('#f-category').dispatchEvent(new Event('change'));
  $('#f-subject')?.dispatchEvent(new Event('input'));
  $('#f-description')?.dispatchEvent(new Event('input'));
}

function clearDraft() {
  try { localStorage.removeItem(DRAFT_KEY); } catch { /* */ }
}

async function submitAppeal() {
  if (state.apply.submitting) return;
  const form = $('#apply-form');
  const btn = $('#submit-appeal');
  const errBox = $('#submit-error');
  if (!form) return;

  clearErrors(form);
  if (errBox) errBox.hidden = true;

  const data = collectApplyData();
  const { valid, errors } = validateAppeal(data, CONFIG.limits);
  if (!valid) {
    const firstStep = (errors.category || errors.subject || errors.description) ? 1 : 2;
    state.apply.step = firstStep;
    updateStepper();
    renderReview();
    showFieldErrors(form, errors);
    showToast('Zəhmət olmasa sahələri yoxlayın.', 'error');
    return;
  }

  state.apply.submitting = true;
  setLoading(btn, true);

  try {
    const payload = {
      category: data.category,
      subject: data.subject,
      description: data.description,
      faculty: data.faculty,
      study_level: data.study_level,
      priority: data.priority,
      anonymous: data.anonymous,
      direction: getCategory(data.category).unit,
      full_name: data.full_name,
      email: data.email,
      phone: data.phone,
      attachments: [],
      user_agent: navigator.userAgent.slice(0, 200)
    };

    const { appeal, pin } = await createAppeal(payload);

    const uploaded = [];
    for (const file of state.apply.files) {
      try {
        const meta = await uploadAttachment(appeal.code, file);
        uploaded.push(meta);
      } catch (err) {
        console.warn('Fayl yüklənmədi:', err);
      }
    }
    if (uploaded.length) {
      appeal.attachments = uploaded;
      await saveAppeal(appeal);
    }

    saveLocalAppeal({ code: appeal.code, pin, subject: appeal.subject, created_at: appeal.created_at });
    // Giriş edilmiş istifadəçi üçün müraciəti hesaba bağlayırıq (RLS: yalnız öz id-si)
    try {
      const auth = getAuthState();
      if (auth?.user && auth.user.id) await linkAppealToUser(auth.user.id, appeal.code);
    } catch { /* əlaqə yaradılmadısa əsas axın davam edir */ }

    state.apply.lastResult = { code: appeal.code, pin };
    state.apply.files = [];
    renderAttachmentList();
    clearDraft();

    const success = $('#apply-success');
    if (success) {
      $('#success-code').textContent = appeal.code;
      $('#success-pin').textContent = pin;
      success.hidden = false;
      form.hidden = true;
      $('#apply-stepper').hidden = true;
      success.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    vibrate(30);
    showToast('Müraciətiniz qeydə alındı.', 'success');
  } catch (err) {
    if (errBox) {
      errBox.hidden = false;
      errBox.innerHTML = `<i class="fa-solid fa-circle-exclamation" aria-hidden="true"></i><p>${escapeHtml(err?.message || 'Müraciət göndərilmədi. Yenidən cəhd edin.')}</p>`;
    }
    showToast(err?.message || 'Müraciət göndərilmədi.', 'error');
  } finally {
    state.apply.submitting = false;
    setLoading(btn, false);
  }
}

function resetApply() {
  const form = $('#apply-form');
  if (!form) return;
  form.reset();
  clearErrors(form);
  state.apply.step = 1;
  state.apply.files = [];
  state.apply.lastResult = null;
  renderAttachmentList();
  $('#route-preview').hidden = true;
  $('#f-anonymous').dispatchEvent(new Event('change'));
  const success = $('#apply-success');
  if (success) success.hidden = true;
  form.hidden = false;
  $('#apply-stepper').hidden = false;
  $('#f-subject').dispatchEvent(new Event('input'));
  $('#f-description').dispatchEvent(new Event('input'));
  updateStepper();
  clearDraft();
  $('#f-category')?.focus({ preventScroll: true });
  $('#apply-stepper')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

/* ------------------------------------------------------------------ */
/* İZLƏMƏ                                                              */
/* ------------------------------------------------------------------ */

function initTrack() {
  const form = $('#track-form');
  if (form) {
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      runTrackLookup();
    });
  }

  const list = $('#saved-list');
  if (list) {
    list.addEventListener('click', (e) => {
      const removeBtn = e.target.closest('[data-remove-saved]');
      if (removeBtn) {
        e.preventDefault();
        removeLocalAppeal(removeBtn.dataset.removeSaved);
        renderSavedAppeals();
        return;
      }
      const item = e.target.closest('[data-saved-code]');
      if (!item) return;
      const codeInput = $('#track-code');
      const pinInput = $('#track-pin');
      if (codeInput) codeInput.value = item.dataset.savedCode;
      if (pinInput) pinInput.value = item.dataset.savedPin;
      runTrackLookup();
    });
  }

  $('#track-message-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const textarea = $('#track-message');
    const errEl = $('#track-message-error');
    const text = (textarea?.value || '').trim();
    if (text.length < 5) {
      if (errEl) errEl.textContent = 'Ən azı 5 simvol yazın.';
      return;
    }
    if (errEl) errEl.textContent = '';
    const btn = $('#track-message-submit');
    setLoading(btn, true);
    try {
      state.track.appeal = await appendToAppeal(state.track.code, {
        type: 'user_message',
        text,
        by: 'user'
      });
      textarea.value = '';
      renderTrackResult();
      showToast('Məlumatınız müraciətə əlavə olundu.', 'success');
    } catch (err) {
      showToast(err?.message || 'Mesaj göndərilmədi.', 'error');
    } finally {
      setLoading(btn, false);
    }
  });

  $('#track-exit-btn')?.addEventListener('click', () => {
    $('#track-result').hidden = true;
    state.track.appeal = null;
    state.track.open = false;
    renderSavedAppeals();
    $('#track-code')?.focus();
  });
}

function renderSavedAppeals() {
  const wrap = $('#saved-appeals');
  const list = $('#saved-list');
  if (!wrap || !list) return;
  const saved = listSavedAppeals();
  wrap.hidden = saved.length === 0;
  list.innerHTML = saved.map((s) => `
    <div class="saved-item">
      <button type="button" class="saved-open" data-saved-code="${escapeHtml(s.code)}" data-saved-pin="${escapeHtml(s.pin)}">
        <span class="saved-icon"><i class="fa-solid fa-file-lines" aria-hidden="true"></i></span>
        <span class="saved-body">
          <strong>${escapeHtml(s.code)}</strong>
          <small>${escapeHtml(truncate(s.subject || 'Müraciət', 60))}${s.created_at ? ` · ${escapeHtml(formatDate(s.created_at, { withTime: false }))}` : ''}</small>
        </span>
        <i class="fa-solid fa-chevron-right saved-arrow" aria-hidden="true"></i>
      </button>
      <button type="button" class="icon-btn saved-remove" data-remove-saved="${escapeHtml(s.code)}" aria-label="Bu cihazdan sil">
        <i class="fa-solid fa-xmark" aria-hidden="true"></i>
      </button>
    </div>
  `).join('');
}

async function runTrackLookup() {
  const codeInput = $('#track-code');
  const pinInput = $('#track-pin');
  const errEl = $('#track-error');
  const btn = $('#track-submit');
  const code = (codeInput?.value || '').trim().toUpperCase();
  const pin = (pinInput?.value || '').trim();

  if (errEl) errEl.textContent = '';
  if (!code) {
    if (errEl) errEl.textContent = 'Müraciət kodunu daxil edin.';
    codeInput?.focus();
    return;
  }
  if (!/^\d{6}$/.test(pin)) {
    if (errEl) errEl.textContent = 'PIN 6 rəqəmdən ibarət olmalıdır.';
    pinInput?.focus();
    return;
  }

  setLoading(btn, true);
  try {
    const res = await verifyAppealAccess(code, pin);
    if (!res.ok) {
      if (errEl) errEl.textContent = res.reason || 'Məlumatlar uyğun deyil.';
      $('#track-result').hidden = true;
      return;
    }
    state.track.code = res.appeal.code;
    state.track.pin = pin;
    state.track.appeal = res.appeal;
    state.track.open = true;
    saveLocalAppeal({
      code: res.appeal.code,
      pin,
      subject: res.appeal.subject,
      created_at: res.appeal.created_at
    });
    try {
      state.track.attachments = await listAttachments(res.appeal.code);
    } catch {
      state.track.attachments = [];
    }
    renderSavedAppeals();
    renderTrackResult();
    $('#track-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    if (errEl) errEl.textContent = err?.message || 'Yoxlama alınmadı. Yenidən cəhd edin.';
  } finally {
    setLoading(btn, false);
  }
}

/** Proses mərhələlərinin siyahısı üçün vəziyyət müəyyən edir */
function stageState(index, status) {
  if (status === 'rejected') return 'rejected';
  const order = PROCESS_STAGES.map((s) => s.status);
  const curIdx = Math.max(0, order.indexOf(status));
  if (index < curIdx) return 'done';
  if (index === curIdx) return 'current';
  return 'pending';
}

function renderTrackResult() {
  const appeal = state.track.appeal;
  const wrap = $('#track-result');
  if (!appeal || !wrap) return;
  wrap.hidden = false;

  const status = STATUSES[appeal.status] || STATUSES.new;
  const category = getCategory(appeal.category);

  $('#track-code-display').textContent = appeal.code;
  $('#track-subject').textContent = appeal.subject;

  const badge = $('#track-status-badge');
  badge.textContent = status.label;
  badge.className = `badge ${status.cls}`;

  $('#track-meta').innerHTML = `
    <div class="meta-item"><span class="muted small">Göndərilib</span><strong>${escapeHtml(formatDate(appeal.created_at))}</strong></div>
    <div class="meta-item"><span class="muted small">Kateqoriya</span><strong>${escapeHtml(category.label)}</strong></div>
    <div class="meta-item"><span class="muted small">Yönləndirilib</span><strong>${escapeHtml(appeal.direction || category.unit)}</strong></div>
    <div class="meta-item"><span class="muted small">Prioritet</span><strong>${escapeHtml(PRIORITY_LABELS[appeal.priority] || 'Adi')}</strong></div>
    <div class="meta-item"><span class="muted small">Son yenilənmə</span><strong>${escapeHtml(formatDate(appeal.updated_at || appeal.created_at))}</strong></div>
  `;

  // Gedişat göstəricisi
  const progress = $('#track-progress');
  const steps = ['new', 'in_review', 'forwarded', 'resolved'];
  const curIdx = appeal.status === 'rejected' ? -1 : Math.max(0, steps.indexOf(appeal.status));
  progress.innerHTML = appeal.status === 'rejected'
    ? '<div class="progress-note progress-rejected"><i class="fa-solid fa-circle-xmark" aria-hidden="true"></i> Müraciət üzrə imtina qərarı verilib.</div>'
    : steps.map((s, i) => `
        <div class="progress-step ${i <= curIdx ? 'done' : ''} ${i === curIdx ? 'current' : ''}">
          <span class="progress-dot">${i <= curIdx ? '<i class="fa-solid fa-check" aria-hidden="true"></i>' : i + 1}</span>
          <span class="progress-label">${STATUSES[s].label}</span>
        </div>
      `).join('');

  // Prosesin təfərrüatı
  renderProcessDetails(appeal, status);

  // Açarlar
  const keyCode = $('#track-key-code');
  const keyPin = $('#track-key-pin');
  if (keyCode) keyCode.textContent = appeal.code;
  if (keyPin) keyPin.textContent = state.track.pin || '—';

  // Təfərrüatlar
  const details = [
    ['Mövzu', appeal.subject],
    ['Kateqoriya', category.label],
    ['Məsələnin izahı', appeal.description],
    ['Fakültə / bölmə', appeal.faculty || '—'],
    ['Təhsil səviyyəsi', STUDY_LEVELS.find((s) => s.id === appeal.study_level)?.label || '—'],
    ['Müraciət növü', appeal.anonymous ? 'Anonim' : 'Adlı'],
    ['Ad və soyad', appeal.anonymous ? '—' : (appeal.full_name || '—')],
    ['E-poçt', appeal.anonymous ? '—' : (appeal.email || '—')],
    ['Telefon', appeal.anonymous ? '—' : (appeal.phone || '—')]
  ];
  const detailsHtml = details.map(([label, value]) => `
    <div class="detail-row">
      <dt>${escapeHtml(label)}</dt>
      <dd>${escapeHtml(String(value))}</dd>
    </div>
  `).join('');

  let attachHtml = '';
  if (appeal.attachments?.length || state.track.attachments?.length) {
    const atts = (state.track.attachments?.length ? state.track.attachments : appeal.attachments) || [];
    attachHtml = `<div class="detail-row"><dt>Əlavələr</dt><dd>${atts.map((a) => `
      <button type="button" class="file-chip" data-attachment="${escapeHtml(a.path)}">
        <i class="fa-solid fa-paperclip" aria-hidden="true"></i> ${escapeHtml(String(a.name).replace(/^\d+-/, ''))}
      </button>
    `).join('')}</dd></div>`;
  }
  $('#track-details').innerHTML = detailsHtml + attachHtml;

  // Tarixçə
  const timeline = $('#track-timeline');
  const history = [...(appeal.history || [])].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  timeline.innerHTML = history.map((h) => {
    const typeLabel = HISTORY_TYPE_LABELS[h.type] || 'Qeyd';
    if (h.type === 'note') return '';
    const cls = h.type === 'reply' ? 'tl-reply' : h.type === 'status' ? 'tl-status' : h.type === 'user_message' ? 'tl-user' : 'tl-default';
    const body = h.type === 'status' && h.status
      ? `${escapeHtml(typeLabel)}: <strong>${escapeHtml(STATUSES[h.status]?.label || h.status)}</strong>${h.text ? ` — ${escapeHtml(h.text)}` : ''}`
      : h.text ? escapeHtml(h.text) : escapeHtml(typeLabel);
    return `
      <li class="tl-item ${cls}">
        <span class="tl-dot" aria-hidden="true"></span>
        <div class="tl-body">
          <div class="tl-top"><span class="tl-type">${escapeHtml(typeLabel)}</span><time datetime="${escapeHtml(h.at)}">${escapeHtml(formatDate(h.at))}</time></div>
          <p>${body}</p>
          ${h.by && h.by !== 'system' ? `<span class="tl-by">${h.by === 'user' ? 'Siz' : 'Bölmə'}</span>` : ''}
        </div>
      </li>
    `;
  }).join('') || '<li class="tl-empty">Hələ qeyd yoxdur.</li>';
}

function renderProcessDetails(appeal, status) {
  const list = $('#track-process');
  const summary = $('#process-summary');
  if (!list) return;

  const history = appeal.history || [];
  const lastStatusEvent = (statusKey) => [...history].reverse().find((h) => h.type === 'status' && h.status === statusKey);

  if (summary) {
    summary.textContent = status.desc || '';
  }

  list.innerHTML = PROCESS_STAGES.map((stage, i) => {
    const st = stageState(i, appeal.status);
    const event = lastStatusEvent(stage.status);
    const time = st === 'done' || st === 'current'
      ? (event?.at || (stage.status === 'new' ? appeal.created_at : null))
      : null;
    const cls = st === 'current' ? 'is-current' : st === 'done' ? 'is-done' : st === 'rejected' ? 'is-rejected' : 'is-pending';
    return `
      <li class="process-item ${cls}">
        <span class="process-marker">${st === 'done' ? '<i class="fa-solid fa-check" aria-hidden="true"></i>' : stage.step}</span>
        <div class="process-body">
          <div class="process-top">
            <strong>${escapeHtml(stage.title)}</strong>
            ${time ? `<time datetime="${escapeHtml(time)}">${escapeHtml(formatDate(time))}</time>` : ''}
          </div>
          <p>${escapeHtml(stage.detail)}</p>
          ${st === 'current' && event?.text ? `<p class="process-note"><i class="fa-solid fa-circle-info" aria-hidden="true"></i> ${escapeHtml(event.text)}</p>` : ''}
          ${st === 'pending' ? '<p class="process-pending">Hələ bu mərhələyə çatmayıb</p>' : ''}
        </div>
      </li>
    `;
  }).join('');

  if (appeal.status === 'rejected') {
    const event = lastStatusEvent('rejected');
    list.insertAdjacentHTML('beforeend', `
      <li class="process-item is-rejected">
        <span class="process-marker"><i class="fa-solid fa-xmark" aria-hidden="true"></i></span>
        <div class="process-body">
          <div class="process-top">
            <strong>İmtina</strong>
            ${event?.at ? `<time datetime="${escapeHtml(event.at)}">${escapeHtml(formatDate(event.at))}</time>` : ''}
          </div>
          <p>${escapeHtml(event?.text || 'Müraciət üzrə imtina qərarı verilib.')}</p>
        </div>
      </li>
    `);
  }
}

/* ------------------------------------------------------------------ */
/* FAYL ÖNİZLƏMƏSİ                                                     */
/* ------------------------------------------------------------------ */

let attachmentClickBound = false;
function initAttachmentLinks() {
  if (attachmentClickBound) return;
  attachmentClickBound = true;
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-attachment]');
    if (!btn) return;
    const path = btn.dataset.attachment;
    if (!path) return;
    try {
      const url = await getAttachmentUrl(path, 120);
      window.open(url, '_blank', 'noopener,noreferrer');
    } catch (err) {
      showToast(err?.message || 'Faylı açmaq mümkün olmadı.', 'error');
    }
  });
}

/* ------------------------------------------------------------------ */
/* ÇATBOT (AI servisi: POST /check-ticket)                             */
/* ------------------------------------------------------------------ */

async function loadAiConfig() {
  try {
    const settings = await getSettings();
    state.chat.aiUrl = resolveAiBaseUrl(settings);
  } catch {
    state.chat.aiUrl = resolveAiBaseUrl(null);
  }
  updateChatModeBadge(state.chat.aiOnline);
}

function updateChatModeBadge(online) {
  const badge = $('#chat-mode-badge');
  if (!badge) return;
  if (!state.chat.aiUrl) {
    badge.textContent = 'Yerli baza';
    badge.classList.remove('is-ai');
    return;
  }
  if (online === true) {
    badge.textContent = 'AI servisi · onlayn';
    badge.classList.add('is-ai');
  } else if (online === false) {
    badge.textContent = 'Yerli baza (AI bağlıdır)';
    badge.classList.remove('is-ai');
  } else {
    badge.textContent = 'AI servisi';
    badge.classList.add('is-ai');
  }
}

async function checkAiOnline() {
  if (!state.chat.aiUrl) {
    state.chat.aiOnline = false;
    updateChatModeBadge(false);
    return;
  }
  const res = await pingAi(state.chat.aiUrl);
  state.chat.aiOnline = Boolean(res.ok);
  updateChatModeBadge(state.chat.aiOnline);
}

function initChatbot() {
  const launcher = $('#chat-launcher');
  const panel = $('#chat-panel');
  const close = $('#chat-close');
  const form = $('#chat-form');
  if (!launcher || !panel) return;

  launcher.addEventListener('click', () => toggleChat(true));
  close?.addEventListener('click', () => toggleChat(false));

  panel.addEventListener('click', (e) => {
    const sug = e.target.closest('[data-suggestion]');
    if (sug) {
      const input = $('#chat-input');
      input.value = sug.dataset.suggestion;
      $('#chat-form')?.requestSubmit();
    }
  });

  form?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#chat-input');
    const question = (input?.value || '').trim();
    if (!question || state.chat.busy) return;
    input.value = '';
    await sendChatMessage(question);
  });

  $('#home-chat-btn')?.addEventListener('click', () => toggleChat(true));
  $('#home-chat-btn-2')?.addEventListener('click', () => toggleChat(true));
  $('#how-chat-btn')?.addEventListener('click', () => {
    toggleChat(true);
    $('#chat-input')?.focus();
  });

  renderChatSuggestions();
  if (!state.chat.messages.length) {
    addChatMessage(
      'bot',
      'Salam! Mən BDU-nun süni intellekt köməkçisiyəm. Fakültələr, kitabxana, struktur bölmələr və müraciət qaydası haqqında soruşun — cavabları mənbə ilə göstərəcəyəm.',
      []
    );
  }

  loadAiConfig().then(checkAiOnline);
}

function toggleChat(open) {
  const panel = $('#chat-panel');
  const launcher = $('#chat-launcher');
  if (!panel || !launcher) return;
  state.chat.open = open;
  panel.hidden = !open;
  launcher.setAttribute('aria-expanded', String(open));
  launcher.classList.toggle('is-open', open);
  if (open) {
    $('#chat-input')?.focus();
    panel.classList.add('open');
    scrollChatToBottom();
  } else {
    panel.classList.remove('open');
  }
}

function renderChatSuggestions() {
  const wrap = $('#chat-suggestions');
  if (!wrap) return;
  wrap.innerHTML = SUGGESTED_QUESTIONS.map((q) => `
    <button type="button" class="chat-suggestion" data-suggestion="${escapeHtml(q)}">${escapeHtml(q)}</button>
  `).join('');
}

function addChatMessage(role, text, sources = [], meta = {}) {
  const box = $('#chat-messages');
  if (!box) return;
  const el = document.createElement('article');
  el.className = `chat-msg chat-msg-${role}`;

  const srcHtml = sources?.length
    ? `<div class="chat-sources">
         <span class="chat-sources-title"><i class="fa-solid fa-bookmark" aria-hidden="true"></i> Mənbə</span>
         <ul>${sources.map((s) => `<li>${s.url
           ? `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.title || s.source || 'Mənbə')}</a>`
           : escapeHtml(s.title || s.source || 'Mənbə')}</li>`).join('')}</ul>
       </div>`
    : '';
  const errHtml = meta.error
    ? `<p class="chat-error"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> ${escapeHtml(meta.error)}</p>`
    : '';
  const dupHtml = meta.duplicate?.isDuplicate
    ? `<p class="chat-dup"><i class="fa-solid fa-clone" aria-hidden="true"></i> ${escapeHtml(meta.duplicate.message || 'Oxşar sorğu tapıldı.')}</p>`
    : '';
  const badgeHtml = role === 'bot'
    ? (meta.usedAI
        ? '<span class="chat-ai-badge"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> AI servisindən cavab</span>'
        : '<span class="chat-ai-badge chat-ai-badge-local"><i class="fa-solid fa-database" aria-hidden="true"></i> Yerli bazadan cavab</span>')
    : '';

  el.innerHTML = `
    <div class="chat-bubble">${formatChatText(text)}${errHtml}</div>
    ${dupHtml}
    ${badgeHtml}
    ${srcHtml}
  `;
  box.appendChild(el);
  scrollChatToBottom();
  return el;
}

function formatChatText(text) {
  return escapeHtml(text)
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/^- (.+)$/gm, '<span class="chat-li">• $1</span>')
    .replace(/\n/g, '<br>');
}

function scrollChatToBottom() {
  const box = $('#chat-messages');
  if (box) box.scrollTop = box.scrollHeight;
}

function showTyping() {
  const box = $('#chat-messages');
  if (!box) return null;
  const el = document.createElement('article');
  el.className = 'chat-msg chat-msg-bot chat-typing';
  el.id = 'chat-typing';
  el.innerHTML = '<div class="chat-bubble"><span></span><span></span><span></span></div>';
  box.appendChild(el);
  scrollChatToBottom();
  return el;
}

async function sendChatMessage(question) {
  state.chat.busy = true;
  $('#chat-send')?.setAttribute('disabled', 'disabled');
  addChatMessage('user', question);
  state.chat.messages.push({ role: 'user', text: question });
  const typing = showTyping();

  try {
    const result = await answerQuestion({
      question,
      baseUrl: state.chat.aiUrl,
      timeoutMs: CONFIG.ai.timeoutMs
    });
    typing?.remove();
    if (result.usedAI) {
      state.chat.aiOnline = true;
      updateChatModeBadge(true);
    } else if (result.error) {
      state.chat.aiOnline = false;
      updateChatModeBadge(false);
    }
    addChatMessage('bot', result.text, result.sources, {
      usedAI: result.usedAI,
      duplicate: result.duplicate,
      error: result.error ? 'AI servisi hazırda əlçatan deyil — cavab yerli bazadan verildi.' : null
    });
    state.chat.messages.push({ role: 'assistant', text: result.text });
  } catch (err) {
    typing?.remove();
    addChatMessage('bot', 'Üzr istəyirik, cavab hazırlanmadı. Yenidən cəhd edin.', [], {
      error: err?.message || 'Xəta'
    });
  } finally {
    state.chat.busy = false;
    $('#chat-send')?.removeAttribute('disabled');
    $('#chat-input')?.focus();
  }
}

/* ------------------------------------------------------------------ */
/* KÖMƏKÇİLƏR                                                          */
/* ------------------------------------------------------------------ */

function initCopyButtons() {
  document.addEventListener('click', async (e) => {
    const btn = e.target.closest('[data-copy-target]');
    if (!btn) return;
    const target = document.getElementById(btn.dataset.copyTarget);
    if (!target) return;
    const ok = await copyText(target.textContent.trim());
    if (ok) {
      showToast('Kopyalandı.', 'success', 1800);
      vibrate(8);
    } else {
      showToast('Kopyalamaq alınmadı. Mətni əl ilə seçin.', 'error');
    }
  });
}

function initFooterYear() {
  const el = $('#copyright-year');
  if (el) el.textContent = String(new Date().getFullYear());
}

function init() {
  initNav();
  initAuth();
  initAccount();
  initApplyForm();
  initTrack();
  initChatbot();
  initCopyButtons();
  initAttachmentLinks();
  initFooterYear();

  window.addEventListener('hashchange', renderRoute);

  // Sessiya vəziyyəti dəyişdikdə başlıqdakı hesab göstəricisini yenilə
  subscribeAuth(() => {
    updateAccountIndicator();
    if (state.route === 'account') openAccount();
  });
  window.addEventListener('bdu:auth-changed', () => {
    updateAccountIndicator();
    if (state.route === 'account') openAccount();
  });
  updateAccountIndicator();

  // Şifrə bərpası / e-poçt təsdiqi linkindən qayıdış
  if (handleAuthRedirect()) {
    renderRoute();
  } else {
    renderRoute();
  }

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (state.chat.open) toggleChat(false);
      closeMobileNav();
    }
  });
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
