/**
 * BDU Müraciət Sistemi — ictimai tətbiq (router, forma, izləmə, məlumat, chatbot)
 */
import { CONFIG } from './config.js';
import {
  CATEGORIES, STATUSES, FACULTY_OPTIONS, STUDY_LEVELS,
  HISTORY_TYPE_LABELS
} from './constants.js';
import {
  escapeHtml, formatDate, formatBytes, validateStep, validateAppeal,
  getCategory, truncate, normalizeText
} from './utils.js';
import {
  createAppeal, saveAppeal, uploadAttachment, verifyAppealAccess, appendToAppeal,
  listAttachments, getAttachmentUrl
} from './store.js';
import {
  KNOWLEDGE_BASE, KNOWLEDGE_CATEGORIES, SUGGESTED_QUESTIONS,
  answerQuestion, retrieveSources
} from './chatbot.js';
import { $, $$, showToast, copyText, openModal, closeModal, setLoading, clearErrors, showFieldErrors } from './ui.js';

/* ------------------------------------------------------------------ */
/* Köməkçilər                                                          */
/* ------------------------------------------------------------------ */

const state = {
  route: 'home',
  apply: { step: 1, files: [], submitting: false, lastResult: null },
  track: { code: '', pin: '', appeal: null, attachments: [], open: false, busy: false },
  info: { query: '', category: 'all' },
  chat: { open: false, busy: false, messages: [] },
  lastFocus: null
};

const STEP_TITLES = ['Məsələ', 'Təfərrüat', 'Əlaqə', 'Yoxlama'];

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
  if (path.startsWith('/info')) return { route: 'info', params };
  return { route: 'home', params };
}

function navigate(route, params) {
  const hash = { home: '#/', apply: '#/apply', track: '#/track', info: '#/info' }[route] || '#/';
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
    const isActive = view.dataset.view === route;
    view.hidden = !isActive;
  });
  $$('.main-nav a[data-nav]').forEach((link) => {
    const active = link.dataset.nav === route || (route === 'apply' && link.dataset.nav === 'apply');
    link.classList.toggle('active', active);
    if (active) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  });

  closeMobileNav();
  window.scrollTo({ top: 0, behavior: 'auto' });

  if (route === 'home') renderHome();
  if (route === 'info') renderInfo();
  if (route === 'track') {
    if (params && params.get('code')) {
      const codeInput = $('#track-code');
      if (codeInput) codeInput.value = params.get('code');
      const pinInput = $('#track-pin');
      if (pinInput) pinInput.focus();
    }
    $('#track-code')?.focus();
  }
  if (route === 'apply') {
    const first = $('#f-category');
    if (first && state.apply.step === 1) first.focus({ preventScroll: true });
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
/* ANA SƏHİFƏ                                                          */
/* ------------------------------------------------------------------ */

const CATEGORY_ICONS = {
  tedris: 'fa-graduation-cap',
  elm: 'fa-flask',
  beynelxalq: 'fa-globe',
  'xarici-telebe': 'fa-passport',
  sened: 'fa-file-lines',
  hr: 'fa-users-gear',
  keyfiyyet: 'fa-award',
  karyera: 'fa-briefcase',
  medeniyyet: 'fa-masks-theater',
  idman: 'fa-medal',
  psixoloji: 'fa-hand-holding-heart',
  'telebe-heyati': 'fa-people-group',
  kitabxana: 'fa-book-open-reader',
  it: 'fa-laptop-code',
  nesriyyat: 'fa-print',
  teklif: 'fa-lightbulb',
  sikayet: 'fa-triangle-exclamation',
  diger: 'fa-ellipsis'
};

function renderHome() {
  const grid = $('#home-categories');
  if (!grid || grid.dataset.rendered === '1') return;
  grid.innerHTML = CATEGORIES.map((c) => `
    <a class="category-card" href="#/apply?cat=${encodeURIComponent(c.id)}" aria-label="${escapeHtml(c.label)} — müraciət et">
      <span class="category-icon"><i class="fa-solid ${CATEGORY_ICONS[c.id] || 'fa-circle-dot'}" aria-hidden="true"></i></span>
      <span class="category-body">
        <strong>${escapeHtml(c.label)}</strong>
        <small>${escapeHtml(c.hint)}</small>
        <span class="category-route"><i class="fa-solid fa-arrow-turn-down" aria-hidden="true"></i> ${escapeHtml(c.unit)}</span>
      </span>
    </a>
  `).join('');
  grid.dataset.rendered = '1';
}

/* ------------------------------------------------------------------ */
/* UNIVERSİTET MƏLUMATLARI                                             */
/* ------------------------------------------------------------------ */

function renderInfo() {
  renderInfoChips();
  renderInfoList();
}

function renderInfoChips() {
  const wrap = $('#info-chips');
  if (!wrap) return;
  const entries = [['all', 'Hamısı'], ...Object.entries(KNOWLEDGE_CATEGORIES).map(([id, c]) => [id, c.label])];
  wrap.innerHTML = entries.map(([id, label]) => `
    <button type="button" class="chip ${state.info.category === id ? 'active' : ''}" data-info-cat="${id}" role="tab" aria-selected="${state.info.category === id}">
      ${escapeHtml(label)}
    </button>
  `).join('');
}

function renderInfoList() {
  const list = $('#info-list');
  const empty = $('#info-empty');
  if (!list) return;

  const q = state.info.query.trim();
  let items;
  if (q) {
    const scoped = state.info.category === 'all'
      ? KNOWLEDGE_BASE
      : KNOWLEDGE_BASE.filter((k) => k.category === state.info.category);
    items = retrieveSources(q, { limit: 6 })
      .filter((it) => scoped.includes(it));
    if (!items.length) {
      items = scoped.filter((k) => {
        const hay = normalizeText([k.title, k.content, ...(k.tags || []), ...(k.keywords || [])].join(' '));
        return q.split(/\s+/).every((t) => hay.includes(normalizeText(t)));
      });
    }
  } else {
    items = state.info.category === 'all'
      ? KNOWLEDGE_BASE
      : KNOWLEDGE_BASE.filter((k) => k.category === state.info.category);
  }

  if (!items.length) {
    list.innerHTML = '';
    if (empty) empty.hidden = false;
    return;
  }
  if (empty) empty.hidden = true;

  list.innerHTML = items.map((item) => {
    const cat = KNOWLEDGE_CATEGORIES[item.category] || { label: item.category, icon: 'fa-circle-info' };
    const sourceLink = item.url
      ? `<a href="${escapeHtml(item.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(item.source)} <i class="fa-solid fa-arrow-up-right-from-square" aria-hidden="true"></i></a>`
      : `<span>${escapeHtml(item.source || 'BDU Müraciət Sistemi')}</span>`;
    return `
      <article class="info-card">
        <header class="info-card-head">
          <span class="info-icon"><i class="fa-solid ${cat.icon}" aria-hidden="true"></i></span>
          <div>
            <span class="info-cat">${escapeHtml(cat.label)}</span>
            <h2>${escapeHtml(item.title)}</h2>
          </div>
        </header>
        <p class="info-content">${escapeHtml(item.content)}</p>
        <footer class="info-source">
          <i class="fa-solid fa-bookmark" aria-hidden="true"></i> Mənbə: ${sourceLink}
        </footer>
      </article>
    `;
  }).join('');
}

function initInfo() {
  const search = $('#info-search');
  if (search) {
    let timer = null;
    search.addEventListener('input', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        state.info.query = search.value;
        renderInfoList();
      }, 180);
    });
  }
  const chips = $('#info-chips');
  if (chips) {
    chips.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-info-cat]');
      if (!btn) return;
      state.info.category = btn.dataset.infoCat;
      renderInfoChips();
      renderInfoList();
    });
  }
}

/* ------------------------------------------------------------------ */
/* MÜRACİƏT FORMU                                                      */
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

function initApplyForm() {
  fillSelect(
    $('#f-category'),
    CATEGORIES.map((c) => ({ value: c.id, label: c.label })),
    'Kateqoriya seçin…'
  );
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

  // Kateqoriya → yönləndirmə önizləməsi
  $('#f-category').addEventListener('change', () => {
    const cat = CATEGORIES.find((c) => c.id === $('#f-category').value);
    const preview = $('#route-preview');
    if (cat) {
      preview.hidden = false;
      preview.innerHTML = `<i class="fa-solid fa-diagram-project" aria-hidden="true"></i> İlkin yönləndirmə: <strong>${escapeHtml(cat.unit)}</strong>`;
    } else {
      preview.hidden = true;
      preview.innerHTML = '';
    }
    saveDraft();
  });

  // Sayğaclar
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

  // Anonim keçidi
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

  // Fayl əlavələri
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

  // Addım düymələri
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

  // Qaralama: sahələr dəyişdikcə saxla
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
  const priority = document.querySelector('input[name="priority"]:checked')?.value || 'normal';
  return {
    category: v('f-category'),
    subject: v('f-subject'),
    description: v('f-description'),
    faculty: v('f-faculty'),
    study_level: v('f-level'),
    student_id: v('f-student-id'),
    priority,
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

  // İrəli gedərkən cari addımı yoxla
  if (step > current) {
    clearErrors(form);
    const data = collectApplyData();
    const { valid, errors } = validateStep(current, data, CONFIG.limits);
    if (!valid) {
      showFieldErrors(form, errors);
      return;
    }
  }

  state.apply.step = Math.min(4, Math.max(1, step));
  if (state.apply.step === 4) renderReview();
  updateStepper();
  const heading = $('#apply-form .form-step:not([hidden]) .step-title, #apply-form .form-step:not([hidden]) legend');
  const scrollTarget = $('#apply-stepper');
  if (scrollTarget) scrollTarget.scrollIntoView({ behavior: 'smooth', block: 'start' });
  if (heading && heading.classList.contains('step-title')) heading.setAttribute('tabindex', '-1');
  saveDraft();
}

function renderReview() {
  const box = $('#review-box');
  if (!box) return;
  const d = collectApplyData();
  const cat = getCategory(d.category);
  const level = STUDY_LEVELS.find((s) => s.id === d.study_level)?.label || '—';
  const priorityLabel = { normal: 'Adi', high: 'Vacib', critical: 'Təcili' }[d.priority] || 'Adi';
  const rows = [
    ['Kateqoriya', cat.label],
    ['Mövzu', d.subject || '—'],
    ['Məsələ', d.description || '—'],
    ['Yönləndiriləcək bölmə', cat.unit],
    ['Fakültə / bölmə', d.faculty || '—'],
    ['Təhsil səviyyəsi', level],
    ['Tələbə ID', d.student_id || '—'],
    ['Prioritet', priorityLabel],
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
    /* localStorage əlçatan deyilsə səssiz keç */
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
  set('f-student-id', draft.student_id);
  if (draft.priority) {
    const radio = document.querySelector(`input[name="priority"][value="${CSS.escape(draft.priority)}"]`);
    if (radio) radio.checked = true;
  }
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
  // Sayğacları yenilə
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
    const firstStep = errors.category || errors.subject || errors.description ? 1
      : errors.faculty || errors.study_level || errors.priority ? 2 : 3;
    state.apply.step = firstStep;
    updateStepper();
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
      student_id: data.student_id,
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

    // Faylları yüklə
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
      showToast('Mesajınız müraciətə əlavə olundu.', 'success');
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
    $('#track-code')?.focus();
  });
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
    try {
      state.track.attachments = await listAttachments(res.appeal.code);
    } catch {
      state.track.attachments = [];
    }
    renderTrackResult();
    $('#track-result').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (err) {
    if (errEl) errEl.textContent = err?.message || 'Yoxlama alınmadı. Yenidən cəhd edin.';
  } finally {
    setLoading(btn, false);
  }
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
    <div class="meta-item"><span class="muted small">Prioritet</span><strong>${escapeHtml({ normal: 'Adi', high: 'Vacib', critical: 'Təcili' }[appeal.priority] || 'Adi')}</strong></div>
  `;

  // Gedişat göstəricisi
  const progress = $('#track-progress');
  const steps = ['new', 'in_review', 'forwarded', 'resolved'];
  const curIdx = appeal.status === 'rejected' ? -1 : Math.max(0, steps.indexOf(appeal.status));
  progress.innerHTML = appeal.status === 'rejected'
    ? `<div class="progress-note progress-rejected"><i class="fa-solid fa-circle-xmark" aria-hidden="true"></i> Müraciət üzrə imtina qərarı verilib.</div>`
    : steps.map((s, i) => `
        <div class="progress-step ${i <= curIdx ? 'done' : ''} ${i === curIdx ? 'current' : ''}">
          <span class="progress-dot">${i <= curIdx ? '<i class="fa-solid fa-check" aria-hidden="true"></i>' : i + 1}</span>
          <span class="progress-label">${STATUSES[s].label}</span>
        </div>
      `).join('');

  // Təfərrüatlar
  const details = [
    ['Mövzu', appeal.subject],
    ['Kateqoriya', category.label],
    ['Məsələnin izahı', appeal.description],
    ['Fakültə / bölmə', appeal.faculty || '—'],
    ['Təhsil səviyyəsi', STUDY_LEVELS.find((s) => s.id === appeal.study_level)?.label || '—'],
    ['Tələbə ID', appeal.student_id || '—'],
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

  // Əlavələr
  let attachHtml = '';
  if (appeal.attachments?.length || state.track.attachments?.length) {
    const atts = (state.track.attachments?.length ? state.track.attachments : appeal.attachments) || [];
    attachHtml = `<div class="detail-row"><dt>Əlavələr</dt><dd>${atts.map((a) => `
      <button type="button" class="file-chip" data-attachment="${escapeHtml(a.path)}">
        <i class="fa-solid fa-paperclip" aria-hidden="true"></i> ${escapeHtml(a.name.replace(/^\d+-/, ''))}
      </button>
    `).join('')}</dd></div>`;
  }
  $('#track-details').innerHTML = detailsHtml + attachHtml;

  // Tarixçə
  const timeline = $('#track-timeline');
  const history = [...(appeal.history || [])].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  timeline.innerHTML = history.map((h) => {
    const typeLabel = HISTORY_TYPE_LABELS[h.type] || 'Qeyd';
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

/* Fayl önizləmə (imzalı link ilə) */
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
/* CHATBOT                                                             */
/* ------------------------------------------------------------------ */

function getGeminiKey() {
  try {
    return localStorage.getItem(CONFIG.storageKeys.geminiKey) || CONFIG.gemini.apiKey || '';
  } catch {
    return CONFIG.gemini.apiKey || '';
  }
}

function getGeminiModel() {
  try {
    return localStorage.getItem(CONFIG.storageKeys.geminiModel) || CONFIG.gemini.model;
  } catch {
    return CONFIG.gemini.model;
  }
}

function setChatModeBadge() {
  const badge = $('#chat-mode-badge');
  if (!badge) return;
  if (getGeminiKey()) {
    badge.textContent = 'Gemini · mənbəli';
    badge.classList.add('is-ai');
  } else {
    badge.textContent = 'Yerli baza';
    badge.classList.remove('is-ai');
  }
}

function initChatbot() {
  const launcher = $('#chat-launcher');
  const panel = $('#chat-panel');
  const close = $('#chat-close');
  const form = $('#chat-form');
  const suggestions = $('#chat-suggestions');
  if (!launcher || !panel) return;

  setChatModeBadge();

  launcher.addEventListener('click', () => toggleChat(true));
  close?.addEventListener('click', () => toggleChat(false));
  $('#chat-key-btn')?.addEventListener('click', openKeyModal);

  panel.addEventListener('click', (e) => {
    const sug = e.target.closest('[data-suggestion]');
    if (sug) {
      const input = $('#chat-input');
      input.value = sug.dataset.suggestion;
      $('#chat-form')?.requestSubmit();
    }
    const src = e.target.closest('[data-chat-source]');
    if (src) return; // linklərdir, normal işləyir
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

  renderChatSuggestions();
  if (!state.chat.messages.length) {
    addChatMessage('bot', 'Salam! Mən BDU-nun məlumat köməkçisiyəm. Universitetin fakültələri, kitabxanası, struktur bölmələri və ya müraciət qaydası haqqında soruşun — cavabları rəsmi mənbələrlə göstərəcəyəm.', []);
  }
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
  const id = `msg-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const el = document.createElement('article');
  el.className = `chat-msg chat-msg-${role}`;
  el.id = id;

  const srcHtml = sources?.length
    ? `<div class="chat-sources">
         <span class="chat-sources-title"><i class="fa-solid fa-bookmark" aria-hidden="true"></i> Mənbələr</span>
         <ul>${sources.map((s) => `<li>${s.url
           ? `<a href="${escapeHtml(s.url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(s.source)} — ${escapeHtml(s.title)}</a>`
           : `${escapeHtml(s.source)} — ${escapeHtml(s.title)}`}</li>`).join('')}</ul>
       </div>`
    : '';
  const errHtml = meta.error
    ? `<p class="chat-error"><i class="fa-solid fa-triangle-exclamation" aria-hidden="true"></i> ${escapeHtml(meta.error)}</p>`
    : '';
  const badgeHtml = role === 'bot' && meta.usedAI
    ? `<span class="chat-ai-badge"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> Gemini ilə hazırlandı</span>`
    : '';

  el.innerHTML = `
    <div class="chat-bubble">${formatChatText(text)}${errHtml}</div>
    ${badgeHtml}
    ${srcHtml}
  `;
  box.appendChild(el);
  scrollChatToBottom();
  return id;
}

/** Mətnin çevrilməsini sadə formatlama ilə göstərir (XSS təhlükəsiz) */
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
    const history = state.chat.messages.slice(-7, -1);
    const result = await answerQuestion({
      question,
      history,
      apiKey: getGeminiKey(),
      model: getGeminiModel()
    });
    typing?.remove();
    addChatMessage('bot', result.text, result.sources, {
      usedAI: result.usedAI,
      error: result.error?.message || null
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

/* Gemini açar modalı */
function openKeyModal() {
  const input = $('#gemini-key-input');
  const select = $('#gemini-model-select');
  if (input) input.value = getGeminiKey();
  if (select) select.value = getGeminiModel();
  const err = $('#gemini-key-error');
  if (err) err.textContent = '';
  openModal('key-modal');
  setTimeout(() => input?.focus(), 50);
}

function initKeyModal() {
  const modal = $('#key-modal');
  if (!modal) return;

  modal.addEventListener('click', (e) => {
    if (e.target.closest('[data-close-modal]')) closeModal('key-modal');
  });

  $('#gemini-key-toggle')?.addEventListener('click', () => {
    const input = $('#gemini-key-input');
    if (!input) return;
    const isPass = input.type === 'password';
    input.type = isPass ? 'text' : 'password';
    $('#gemini-key-toggle i')?.classList.toggle('fa-eye', !isPass);
    $('#gemini-key-toggle i')?.classList.toggle('fa-eye-slash', isPass);
  });

  $('#gemini-key-save')?.addEventListener('click', () => {
    const value = ($('#gemini-key-input')?.value || '').trim();
    const model = $('#gemini-model-select')?.value || CONFIG.gemini.model;
    const err = $('#gemini-key-error');
    if (value && !/^AIza[0-9A-Za-z_-]{20,}$/.test(value)) {
      if (err) err.textContent = 'Açar «AIza» ilə başlayan Google API açarı olmalıdır.';
      return;
    }
    try {
      if (value) localStorage.setItem(CONFIG.storageKeys.geminiKey, value);
      else localStorage.removeItem(CONFIG.storageKeys.geminiKey);
      localStorage.setItem(CONFIG.storageKeys.geminiModel, model);
    } catch {
      if (err) err.textContent = 'Brauzer yaddaşı əlçatan deyil.';
      return;
    }
    setChatModeBadge();
    closeModal('key-modal');
    showToast(value ? 'Gemini açarı yadda saxlanıldı.' : 'Açar silindi.', 'success');
  });

  $('#gemini-key-clear')?.addEventListener('click', () => {
    try {
      localStorage.removeItem(CONFIG.storageKeys.geminiKey);
    } catch { /* */ }
    const input = $('#gemini-key-input');
    if (input) input.value = '';
    setChatModeBadge();
    const err = $('#gemini-key-error');
    if (err) err.textContent = '';
    showToast('Gemini açarı silindi. Köməkçi yerli bazadan cavab verir.', 'info');
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      if (!modal.hidden) closeModal('key-modal');
      if (state.chat.open) toggleChat(false);
      closeMobileNav();
    }
  });
}

/* ------------------------------------------------------------------ */
/* ÜMUMİ BAŞLANĞIC                                                     */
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
  initApplyForm();
  initTrack();
  initInfo();
  initChatbot();
  initKeyModal();
  initCopyButtons();
  initAttachmentLinks();
  initFooterYear();

  window.addEventListener('hashchange', renderRoute);
  renderRoute();
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', init);
} else {
  init();
}
