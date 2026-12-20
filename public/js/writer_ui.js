/**
 * BDU Müraciət Sistemi — AI Yazı Köməkçisi interfeysi (modal pəncərə)
 * ------------------------------------------------------------------
 * İstifadəçi yazdığı mətnin yanındakı «AI ilə redaktə» düyməsi ilə pəncərəni açır,
 * əməliyyatı seçir (qrammatika, qısaltma, genişləndirmə, rəsmi üslub, xülasə,
 * tərcümə, fərdi istək), nəticəni ilkin mətnlə müqayisə edir və bir kliklə
 * «Mətni tətbiq et» ilə öz mətninə köçürür.
 *
 * İlkin mətn istifadəçinin təsdiqi olmadan HEÇ VAXT dəyişdirilmir.
 *
 * Düymələr HTML-də belə işarələnir:
 *   <button type="button" data-ai-edit="f-description" data-ai-max="5000">…</button>
 *
 * Modul DOM-dan asılıdır (yalnız brauzer üçün); ai_writer.js isə DOM-suzdur.
 */
import {
  runWriterAction, diffWords, countWords, WRITER_ACTIONS, TRANSLATE_LANGUAGES, MAX_WRITER_INPUT
} from './ai_writer.js';
import { getGeminiConfig } from './store.js';
import { t, getLang, onLangChange, applyTranslations } from './i18n/index.js';
import { escapeHtml } from './utils.js';
import { showToast, copyText } from './ui.js';

const ACTION_ICONS = {
  fix: 'fa-spell-check',
  shorten: 'fa-compress',
  expand: 'fa-up-right-and-down-left-from-center',
  formal: 'fa-user-tie',
  summarize: 'fa-list-ul',
  translate: 'fa-language',
  custom: 'fa-pen-nib'
};

const state = {
  modal: null,
  original: '',
  result: '',
  model: '',
  action: 'fix',
  lastAction: '',
  lang: 'en',
  instruction: '',
  busy: false,
  maxLength: 5000,
  applyText: null,
  label: '',
  els: {},
  langBound: false
};

/* ------------------------------------------------------------------ */
/* Xəta mesajları                                                      */
/* ------------------------------------------------------------------ */

const ERROR_KEYS = {
  EMPTY: 'ai.err.EMPTY',
  NO_KEY: 'ai.err.NO_KEY',
  AUTH: 'ai.err.AUTH',
  QUOTA: 'ai.err.QUOTA',
  TIMEOUT: 'ai.err.TIMEOUT',
  NETWORK: 'ai.err.NETWORK',
  MODEL: 'ai.err.MODEL',
  SAFETY: 'ai.err.SAFETY',
  TOO_LONG: 'ai.err.TOO_LONG',
  NO_INSTRUCTION: 'ai.err.NO_INSTRUCTION',
  EMPTY_RESULT: 'ai.err.GENERIC',
  BAD_JSON: 'ai.err.GENERIC'
};

export function writerErrorMessage(err, { max = MAX_WRITER_INPUT } = {}) {
  const code = err && err.code ? String(err.code) : 'GENERIC';
  const key = ERROR_KEYS[code] || 'ai.err.GENERIC';
  return t(key, { n: max });
}

/* ------------------------------------------------------------------ */
/* Modalın qurulması                                                   */
/* ------------------------------------------------------------------ */

function chipsHtml() {
  return WRITER_ACTIONS.map((a) => `
    <button type="button" class="writer-op" data-writer-action="${a}" aria-pressed="${a === state.action}">
      <i class="fa-solid ${ACTION_ICONS[a] || 'fa-wand-magic-sparkles'}" aria-hidden="true"></i>
      <span>${escapeHtml(t(`ai.action.${a}`))}</span>
    </button>
  `).join('');
}

function langOptionsHtml() {
  return TRANSLATE_LANGUAGES.map((l) => (
    `<option value="${l.code}" ${l.code === state.lang ? 'selected' : ''}>${escapeHtml(l.label)} (${l.code.toUpperCase()})</option>`
  )).join('');
}

function ensureModal() {
  if (state.modal) return state.modal;

  const el = document.createElement('div');
  el.className = 'modal writer-modal';
  el.id = 'writer-modal';
  el.hidden = true;
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-labelledby', 'writer-title');
  el.innerHTML = `
    <div class="modal-backdrop" data-writer-close></div>
    <div class="modal-card writer-card" role="document">
      <header class="modal-head">
        <h2 id="writer-title"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> <span data-i18n="ai.modal.title">AI Yazı Köməkçisi</span></h2>
        <button type="button" class="icon-btn" data-writer-close data-i18n-aria-label="common.close" aria-label="Bağla"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
      </header>

      <div class="modal-body writer-body">
        <p class="muted small writer-sub" data-i18n="ai.modal.sub"></p>

        <div class="writer-ops" id="writer-ops" role="group" data-i18n-aria-label="ai.actionsLabel"></div>

        <div class="writer-extra" id="writer-extra" hidden>
          <div class="field" id="writer-lang-field" hidden>
            <label for="writer-lang" data-i18n="ai.targetLang">Hədəf dil</label>
            <select id="writer-lang"></select>
          </div>
          <div class="field" id="writer-instruction-field" hidden>
            <label for="writer-instruction" data-i18n="ai.instruction">İstəyiniz</label>
            <textarea id="writer-instruction" rows="2" maxlength="300" data-i18n-placeholder="ai.instructionPh"></textarea>
          </div>
        </div>

        <div class="writer-run-row">
          <button type="button" class="btn btn-primary" id="writer-run">
            <span class="btn-label"><i class="fa-solid fa-wand-magic-sparkles" aria-hidden="true"></i> <span data-i18n="ai.run">AI ilə redaktə et</span></span>
            <span class="btn-spinner" hidden><i class="fa-solid fa-circle-notch fa-spin" aria-hidden="true"></i> <span data-i18n="ai.running">AI işləyir…</span></span>
          </button>
          <span class="writer-status" id="writer-status" role="status" aria-live="polite"></span>
        </div>

        <div class="writer-error" id="writer-error" role="alert" hidden></div>

        <div class="writer-compare" id="writer-compare">
          <section class="writer-col" aria-labelledby="writer-orig-title">
            <header class="writer-col-head">
              <h3 id="writer-orig-title" data-i18n="ai.original">İlkin mətn</h3>
              <span class="writer-count" id="writer-orig-count"></span>
            </header>
            <div class="writer-text" id="writer-orig-text"></div>
          </section>
          <section class="writer-col writer-col-new" aria-labelledby="writer-new-title">
            <header class="writer-col-head">
              <h3 id="writer-new-title" data-i18n="ai.result">AI nəticəsi</h3>
              <span class="writer-count" id="writer-new-count"></span>
            </header>
            <div class="writer-text" id="writer-new-text"></div>
          </section>
        </div>
      </div>

      <footer class="modal-foot writer-foot">
        <label class="checkbox-row writer-diff-toggle">
          <input type="checkbox" id="writer-diff-toggle" checked>
          <span data-i18n="ai.showDiff">Fərqləri göstər</span>
        </label>
        <div class="writer-foot-actions">
          <button type="button" class="btn btn-outline" id="writer-copy" disabled><i class="fa-regular fa-copy" aria-hidden="true"></i> <span data-i18n="ai.copyResult">Nəticəni kopyala</span></button>
          <button type="button" class="btn btn-outline" data-writer-close><span data-i18n="common.close">Bağla</span></button>
          <button type="button" class="btn btn-primary" id="writer-apply" disabled><i class="fa-solid fa-check" aria-hidden="true"></i> <span data-i18n="ai.apply">Mətni tətbiq et</span></button>
        </div>
      </footer>
    </div>
  `;
  document.body.appendChild(el);
  applyTranslations(el);

  const els = {
    card: el.querySelector('.writer-card'),
    ops: el.querySelector('#writer-ops'),
    extra: el.querySelector('#writer-extra'),
    langField: el.querySelector('#writer-lang-field'),
    lang: el.querySelector('#writer-lang'),
    instrField: el.querySelector('#writer-instruction-field'),
    instruction: el.querySelector('#writer-instruction'),
    run: el.querySelector('#writer-run'),
    status: el.querySelector('#writer-status'),
    error: el.querySelector('#writer-error'),
    compare: el.querySelector('#writer-compare'),
    origText: el.querySelector('#writer-orig-text'),
    newText: el.querySelector('#writer-new-text'),
    origCount: el.querySelector('#writer-orig-count'),
    newCount: el.querySelector('#writer-new-count'),
    diffToggle: el.querySelector('#writer-diff-toggle'),
    copy: el.querySelector('#writer-copy'),
    apply: el.querySelector('#writer-apply')
  };
  state.els = els;
  state.modal = el;

  els.ops.innerHTML = chipsHtml();
  els.lang.innerHTML = langOptionsHtml();

  el.addEventListener('click', (e) => {
    if (e.target.closest('[data-writer-close]')) {
      closeWriter();
      return;
    }
    const op = e.target.closest('[data-writer-action]');
    if (op) {
      const action = op.dataset.writerAction;
      selectAction(action, { run: action !== 'translate' && action !== 'custom' });
    }
  });

  els.lang.addEventListener('change', () => {
    state.lang = els.lang.value || 'en';
  });

  els.instruction.addEventListener('input', () => {
    state.instruction = els.instruction.value || '';
  });

  els.run.addEventListener('click', () => execute());

  els.diffToggle.addEventListener('change', () => renderCompare());

  els.copy.addEventListener('click', async () => {
    if (!state.result) return;
    const ok = await copyText(state.result);
    showToast(ok ? t('ai.copiedResult') : t('common.copyFailed'), ok ? 'success' : 'error', 2000);
  });

  els.apply.addEventListener('click', () => applyResult());

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && state.modal && !state.modal.hidden) {
      closeWriter();
    }
  });

  return el;
}

/* ------------------------------------------------------------------ */
/* Render köməkçiləri                                                  */
/* ------------------------------------------------------------------ */

function renderOps() {
  const { ops } = state.els;
  if (!ops) return;
  ops.innerHTML = chipsHtml();
}

function renderExtra() {
  const { extra, langField, instrField } = state.els;
  if (!extra) return;
  const isTranslate = state.action === 'translate';
  const isCustom = state.action === 'custom';
  extra.hidden = !isTranslate && !isCustom;
  if (langField) langField.hidden = !isTranslate;
  if (instrField) instrField.hidden = !isCustom;
  if (isTranslate && state.els.lang) {
    state.els.lang.innerHTML = langOptionsHtml();
    state.els.lang.value = state.lang;
  }
  if (isCustom && state.els.instruction) {
    state.els.instruction.value = state.instruction;
  }
}

function countHtml(text) {
  return escapeHtml(t('ai.count', { n: String(text).length, w: countWords(text) }));
}

function plainHtml(text) {
  return escapeHtml(text);
}

function diffHtml(original, result, side) {
  const ops = diffWords(original, result);
  let out = '';
  for (const op of ops) {
    if (op.type === 'same') out += escapeHtml(op.text);
    else if (op.type === 'del' && side === 'orig') out += `<mark class="wd-del">${escapeHtml(op.text)}</mark>`;
    else if (op.type === 'ins' && side === 'new') out += `<mark class="wd-ins">${escapeHtml(op.text)}</mark>`;
  }
  return out;
}

function renderCompare() {
  const { origText, newText, origCount, newCount, diffToggle, compare } = state.els;
  if (!origText || !newText) return;
  const orig = state.original;
  const res = state.result;
  const useDiff = Boolean(diffToggle && diffToggle.checked && res);
  origText.innerHTML = useDiff ? diffHtml(orig, res, 'orig') : plainHtml(orig);
  if (res) {
    newText.innerHTML = useDiff ? diffHtml(orig, res, 'new') : plainHtml(res);
    newText.classList.remove('is-placeholder');
    newCount.textContent = t('ai.count', { n: String(res).length, w: countWords(res) });
  } else {
    newText.innerHTML = `<span class="writer-placeholder">${escapeHtml(t('ai.resultPlaceholder'))}</span>`;
    newText.classList.add('is-placeholder');
    newCount.textContent = '';
  }
  origCount.textContent = t('ai.count', { n: String(orig).length, w: countWords(orig) });
  if (diffToggle) diffToggle.disabled = !res;
  if (compare) compare.classList.toggle('has-diff', useDiff);
}

function setStatus(text) {
  if (state.els.status) state.els.status.textContent = text || '';
}

function setError(text) {
  const el = state.els.error;
  if (!el) return;
  if (text) {
    el.textContent = text;
    el.hidden = false;
  } else {
    el.textContent = '';
    el.hidden = true;
  }
}

function setBusy(busy) {
  state.busy = busy;
  const { run, apply, copy, ops } = state.els;
  if (run) {
    const label = run.querySelector('.btn-label');
    const spinner = run.querySelector('.btn-spinner');
    run.disabled = busy;
    if (label) label.hidden = busy;
    if (spinner) spinner.hidden = !busy;
  }
  if (ops) ops.querySelectorAll('button').forEach((b) => { b.disabled = busy; });
  if (copy) copy.disabled = busy || !state.result;
  if (apply) apply.disabled = busy || !canApply();
  if (state.modal) state.modal.setAttribute('aria-busy', String(busy));
}

function canApply() {
  if (!state.result) return false;
  if (state.result === state.original) return false;
  if (state.result.length > state.maxLength) return false;
  return true;
}

function refreshResultButtons() {
  const { apply, copy, diffToggle } = state.els;
  if (copy) copy.disabled = !state.result;
  if (apply) apply.disabled = !canApply();
  if (diffToggle) diffToggle.disabled = !state.result;
}

/* ------------------------------------------------------------------ */
/* Əməliyyat seçimi və icra                                            */
/* ------------------------------------------------------------------ */

function selectAction(action, { run = false } = {}) {
  if (!WRITER_ACTIONS.includes(action) || state.busy) return;
  state.action = action;
  if (state.els.ops) {
    state.els.ops.querySelectorAll('[data-writer-action]').forEach((b) => {
      const active = b.dataset.writerAction === action;
      b.classList.toggle('is-active', active);
      b.setAttribute('aria-pressed', String(active));
    });
  }
  renderExtra();
  setError('');
  if (run) execute();
  else if (action === 'custom') state.els.instruction?.focus({ preventScroll: true });
  else if (action === 'translate') state.els.lang?.focus({ preventScroll: true });
}

async function execute() {
  if (state.busy) return;
  const text = state.original;
  if (!text.trim()) {
    setError(t('ai.err.EMPTY'));
    return;
  }
  if (state.action === 'custom' && !(state.instruction || '').trim()) {
    setError(t('ai.err.NO_INSTRUCTION'));
    state.els.instruction?.focus();
    return;
  }

  setError('');
  setBusy(true);
  setStatus(t('ai.running'));

  try {
    const cfg = await getGeminiConfig();
    const res = await runWriterAction({
      action: state.action,
      text,
      targetLang: state.lang,
      instruction: state.instruction,
      model: cfg.model,
      apiKey: cfg.apiKey,
      timeoutMs: cfg.timeoutMs || 30000
    });
    // Limit aşılmasa da nəticə sahənin həddinə uyğunlaşdırılır (söz ortasında kəsilmir)
    let out = res.text;
    let clipped = false;
    if (out.length > state.maxLength) {
      const cut = out.slice(0, state.maxLength);
      const breakAt = Math.max(cut.lastIndexOf(' '), cut.lastIndexOf('\n'), cut.lastIndexOf(','), cut.lastIndexOf('.'));
      out = (breakAt > state.maxLength * 0.6 ? cut.slice(0, breakAt) : cut).trimEnd();
      clipped = true;
    }
    state.result = out;
    state.model = res.model || cfg.model || '';
    state.lastAction = state.action;
    renderCompare();
    if (state.result === state.original) {
      setStatus('');
      setError(t('ai.noChange'));
    } else if (clipped) {
      setStatus(t('ai.truncated', { max: state.maxLength }));
    } else {
      setStatus(t('ai.statusReady', { model: state.model }));
    }
  } catch (err) {
    state.result = '';
    renderCompare();
    setStatus('');
    setError(writerErrorMessage(err, { max: MAX_WRITER_INPUT }));
  } finally {
    setBusy(false);
    refreshResultButtons();
  }
}

function applyResult() {
  if (!canApply()) return;
  if (typeof state.applyText === 'function') {
    state.applyText(state.result);
  }
  showToast(t('ai.applied'), 'success', 2400);
  closeWriter();
}

/* ------------------------------------------------------------------ */
/* Açma / bağlama                                                      */
/* ------------------------------------------------------------------ */

function resetUi() {
  renderOps();
  renderExtra();
  setError('');
  setStatus('');
  setBusy(false);
  if (state.els.diffToggle) state.els.diffToggle.checked = true;
  renderCompare();
  refreshResultButtons();
}

function bindLangListener() {
  if (state.langBound) return;
  state.langBound = true;
  onLangChange(() => {
    if (state.modal && state.modal.hidden === false) {
      applyTranslations(state.modal);
      renderOps();
      if (state.busy || state.result) renderCompare();
    }
  });
}

/**
 * AI Yazı Köməkçisi pəncərəsini açır.
 * @param {{ getText: () => string, applyText: (text: string) => void, maxLength?: number, label?: string }} opts
 */
export function openWriterAssistant(opts = {}) {
  ensureModal();
  bindLangListener();

  const raw = String(typeof opts.getText === 'function' ? (opts.getText() ?? '') : (opts.text ?? ''));
  if (!raw.trim()) {
    showToast(t('ai.err.EMPTY'), 'error');
    return false;
  }
  if (raw.length > MAX_WRITER_INPUT) {
    showToast(t('ai.err.TOO_LONG', { n: MAX_WRITER_INPUT }), 'error');
    return false;
  }

  state.original = raw;
  state.result = '';
  state.model = '';
  state.action = 'fix';
  state.lastAction = '';
  state.instruction = '';
  state.lang = getLang() === 'az' ? 'en' : 'az';
  state.busy = false;
  state.maxLength = Number(opts.maxLength) > 0 ? Number(opts.maxLength) : 5000;
  state.applyText = typeof opts.applyText === 'function' ? opts.applyText : null;
  state.label = opts.label || '';

  resetUi();
  state.modal.hidden = false;
  document.body.classList.add('modal-open');
  state.els.run?.focus({ preventScroll: true });
  state.modal.querySelector('.writer-card')?.scrollTo?.({ top: 0 });
  return true;
}

export function closeWriter() {
  if (!state.modal) return;
  state.modal.hidden = true;
  if (!document.querySelector('.modal:not([hidden])')) document.body.classList.remove('modal-open');
  state.busy = false;
}

/* ------------------------------------------------------------------ */
/* «AI ilə redaktə» düymələri (delegasiya ilə)                         */
/* ------------------------------------------------------------------ */

let bound = false;

/**
 * Səhifədəki bütün `[data-ai-edit]` düymələrini aktivləşdirir.
 * Düymə `data-ai-edit="<element-id>"` (mətn sahəsinin id-si) və
 * istəyə bağlı `data-ai-max="<maks. simvol>"` daşıyır.
 */
export function initAiWriter() {
  ensureModal();
  bindLangListener();
  if (bound) return;
  bound = true;

  document.addEventListener('click', (e) => {
    const btn = e.target.closest('[data-ai-edit]');
    if (!btn) return;
    e.preventDefault();
    const targetId = btn.dataset.aiEdit;
    const el = document.getElementById(targetId);
    if (!el) return;
    const maxLength = Number(btn.dataset.aiMax) || 5000;
    openWriterAssistant({
      getText: () => el.value || '',
      applyText: (text) => {
        el.value = text;
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.focus({ preventScroll: true });
      },
      maxLength,
      label: btn.dataset.aiLabel || ''
    });
  });
}

export const __writerInternals = { state, resetUi, renderCompare, canApply };
