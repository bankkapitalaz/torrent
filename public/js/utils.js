/**
 * BDU Müraciət Sistemi — ümumi köməkçi funksiyalar
 * Bu modul DOM-dan asılı deyil (Node testlərində birbaşa import olunur).
 */
import { STATUSES, STATUS_ORDER, CATEGORIES, FACULTY_OPTIONS, STUDY_LEVELS } from './constants.js';

export const AZ_MONTHS = [
  'yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun',
  'iyul', 'avqust', 'sentyabr', 'oktyabr', 'noyabr', 'dekabr'
];

const DAY_MS = 24 * 60 * 60 * 1000;

/* ------------------------------------------------------------------ */
/* Mətn və HTML                                                        */
/* ------------------------------------------------------------------ */

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function truncate(text, max = 80) {
  const s = String(text ?? '');
  if (s.length <= max) return s;
  return s.slice(0, Math.max(0, max - 1)).trimEnd() + '…';
}

export function normalizeText(value) {
  const map = { 'ə': 'e', 'ı': 'i', 'ş': 's', 'ç': 'c', 'ğ': 'g', 'ö': 'o', 'ü': 'u' };
  return String(value ?? '')
    .toLowerCase()
    .replace(/[əışçğöü]/g, (ch) => map[ch] || ch)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const STOPWORDS = new Set([
  've', 'ile', 'ucun', 'bu', 'o', 'bir', 'ne', 'nece', 'hansi', 'harada', 'nedir', 'nedi',
  'kim', 'kimi', 'olan', 'var', 'yox', 'de', 'da', 'ki', 'ise', 'amma', 'ancaq', 'cox', 'az',
  'men', 'sen', 'biz', 'siz', 'onlar', 'menim', 'senin', 'onun', 'bizim', 'sizin', 'onlarin',
  'haqqinda', 'barede', 'neden', 'niye', 'mi', 'mu', 'dir', 'dur', 'ler', 'lar', 'dan', 'den',
  'nin', 'nun', 'in', 'un', 'ele', 'bele', 'burada', 'orada', 'hansilar', 'hansini', 'neler',
  'nelerdir', 'melumat', 'melumatlar', 'melumati', 'haqqin', 'bare', 'daha', 'en', 'her', 'hem'
]);

export function tokenize(value) {
  const normalized = normalizeText(value);
  const parts = normalized.split(/[^a-z0-9]+/).filter((t) => t.length > 1 && !STOPWORDS.has(t));
  return [...new Set(parts)];
}

/* ------------------------------------------------------------------ */
/* Tarix və ölçü formatları                                            */
/* ------------------------------------------------------------------ */

export function formatDate(iso, { withTime = true } = {}) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  const dd = String(d.getDate()).padStart(2, '0');
  const month = AZ_MONTHS[d.getMonth()];
  const year = d.getFullYear();
  if (!withTime) return `${dd} ${month} ${year}`;
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${dd} ${month} ${year}, ${hh}:${mm}`;
}

export function timeAgo(iso, now = Date.now()) {
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return '—';
  const diff = Math.max(0, now - t);
  if (diff < 60 * 1000) return 'indi';
  if (diff < 60 * 60 * 1000) return `${Math.floor(diff / 60000)} dəq əvvəl`;
  if (diff < DAY_MS) return `${Math.floor(diff / 3600000)} saat əvvəl`;
  if (diff < 7 * DAY_MS) return `${Math.floor(diff / DAY_MS)} gün əvvəl`;
  return formatDate(iso, { withTime: false });
}

export function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / (1024 * 1024)).toFixed(2)} MB`;
}

/* ------------------------------------------------------------------ */
/* Kriptoqrafiya və kodlar                                             */
/* ------------------------------------------------------------------ */

export async function sha256Hex(text) {
  const data = new TextEncoder().encode(String(text));
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 0/O, 1/I qarışıqlığı istisna edilib

export function randomString(length, alphabet = CODE_ALPHABET) {
  const bytes = new Uint8Array(length);
  crypto.getRandomValues(bytes);
  let out = '';
  for (let i = 0; i < length; i += 1) out += alphabet[bytes[i] % alphabet.length];
  return out;
}

export function generateAppealCode(year = new Date().getFullYear()) {
  return `BDU-${year}-${randomString(6)}`;
}

export function generatePin() {
  const bytes = new Uint8Array(6);
  crypto.getRandomValues(bytes);
  return [...bytes].map((b) => String(b % 10)).join('');
}

export function normalizeAppealCode(input) {
  return String(input ?? '').trim().toUpperCase().replace(/\s+/g, '');
}

export function maskEmail(email) {
  const s = String(email || '');
  const at = s.indexOf('@');
  if (at < 1) return s;
  const name = s.slice(0, at);
  const domain = s.slice(at);
  const head = name.slice(0, Math.min(2, name.length));
  return `${head}${'*'.repeat(Math.max(1, name.length - head.length))}${domain}`;
}

/* ------------------------------------------------------------------ */
/* Fayl adları                                                         */
/* ------------------------------------------------------------------ */

export function sanitizeFilename(name) {
  const base = String(name || 'fayl').split(/[\\/]/).pop();
  const cleaned = base
    .normalize('NFC')
    .replace(/[^\p{L}\p{N}._-]+/gu, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '');
  const dot = cleaned.lastIndexOf('.');
  let stem = dot > 0 ? cleaned.slice(0, dot) : cleaned;
  let ext = dot > 0 ? cleaned.slice(dot + 1) : '';
  ext = ext.replace(/[^.a-zA-Z0-9]/g, '').slice(0, 10).toLowerCase();
  stem = stem.replace(/[.\s]+$/g, '').replace(/\.{2,}/g, '.').slice(0, 60) || 'fayl';
  return ext ? `${stem}.${ext}` : stem;
}

/* ------------------------------------------------------------------ */
/* Validasiya                                                          */
/* ------------------------------------------------------------------ */

export function isValidEmail(value) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(value ?? '').trim());
}

export function isValidPhone(value) {
  const s = String(value ?? '').trim();
  if (!/^\+?[\d\s()-]+$/.test(s)) return false;
  const digits = s.replace(/\D/g, '');
  return digits.length >= 7 && digits.length <= 15;
}

export function getCategory(categoryId) {
  return CATEGORIES.find((c) => c.id === categoryId) || CATEGORIES[CATEGORIES.length - 1];
}

/**
 * Müraciət məlumatlarını yoxlayır.
 * @returns {{valid: boolean, errors: Record<string,string>}}
 */
export function validateAppeal(data, limits = {}) {
  const minDesc = limits.descriptionMin ?? 20;
  const maxDesc = limits.descriptionMax ?? 5000;
  const maxSubject = limits.subjectMax ?? 120;
  const errors = {};
  const d = data || {};

  if (!d.category || !CATEGORIES.some((c) => c.id === d.category)) {
    errors.category = 'Kateqoriya seçilməlidir.';
  }

  const subject = String(d.subject ?? '').trim();
  if (subject.length < 5) errors.subject = 'Mövzu ən azı 5 simvoldan ibarət olmalıdır.';
  else if (subject.length > maxSubject) errors.subject = `Mövzu ${maxSubject} simvoldan çox olmamalıdır.`;

  const description = String(d.description ?? '').trim();
  if (description.length < minDesc) errors.description = `Məsələ ən azı ${minDesc} simvolla izah edilməlidir.`;
  else if (description.length > maxDesc) errors.description = `Məsələ ${maxDesc} simvoldan çox olmamalıdır.`;

  if (d.faculty && !FACULTY_OPTIONS.includes(d.faculty)) errors.faculty = 'Fakültə seçimi yanlışdır.';
  if (d.study_level && !STUDY_LEVELS.some((s) => s.id === d.study_level)) errors.study_level = 'Təhsil səviyyəsi yanlışdır.';
  if (d.priority && !['normal', 'high', 'critical'].includes(d.priority)) errors.priority = 'Prioritet yanlışdır.';

  if (!d.anonymous) {
    const name = String(d.full_name ?? '').trim();
    if (name.length < 3) errors.full_name = 'Ad və soyad (ən azı 3 simvol) yazılmalıdır.';
    else if (name.length > 100) errors.full_name = 'Ad və soyad 100 simvoldan çox olmamalıdır.';

    const email = String(d.email ?? '').trim();
    const phone = String(d.phone ?? '').trim();
    if (email && !isValidEmail(email)) errors.email = 'E-poçt ünvanı düzgün deyil.';
    if (phone && !isValidPhone(phone)) errors.phone = 'Telefon nömrəsi düzgün deyil.';
    if (!email && !phone) errors.contact = 'Əlaqə üçün e-poçt və ya telefon nömrəsindən biri göstərilməlidir.';
  }

  if (!d.consent) errors.consent = 'Məlumatların emalına razılıq tələb olunur.';

  return { valid: Object.keys(errors).length === 0, errors };
}

/** Sehrli forma addımları üçün sahə yoxlaması */
export function validateStep(step, data, limits = {}) {
  const errors = {};
  const d = data || {};
  const full = validateAppeal(d, limits).errors;

  if (step === 1) {
    if (full.category) errors.category = full.category;
    if (full.subject) errors.subject = full.subject;
    if (full.description) errors.description = full.description;
  } else if (step === 2) {
    if (full.faculty) errors.faculty = full.faculty;
    if (full.study_level) errors.study_level = full.study_level;
    if (full.priority) errors.priority = full.priority;
  } else if (step === 3) {
    for (const key of ['full_name', 'email', 'phone', 'contact', 'consent']) {
      if (full[key]) errors[key] = full[key];
    }
  }
  return { valid: Object.keys(errors).length === 0, errors };
}

/* ------------------------------------------------------------------ */
/* Siyahılama: filtr, sıralama, statistika, CSV                         */
/* ------------------------------------------------------------------ */

const PRIORITY_RANK = { critical: 3, high: 2, normal: 1 };

export function filterAppeals(appeals, filters = {}) {
  const list = Array.isArray(appeals) ? appeals : [];
  const q = normalizeText(filters.query || '').trim();
  const fromTs = filters.from ? Date.parse(`${filters.from}T00:00:00`) : null;
  const toTs = filters.to ? Date.parse(`${filters.to}T23:59:59.999`) : null;

  return list.filter((a) => {
    if (filters.status && filters.status !== 'all' && (a.status || 'new') !== filters.status) return false;
    if (filters.category && filters.category !== 'all' && a.category !== filters.category) return false;
    if (filters.priority && filters.priority !== 'all' && (a.priority || 'normal') !== filters.priority) return false;
    if (filters.faculty && filters.faculty !== 'all' && (a.faculty || '') !== filters.faculty) return false;
    if (filters.anonymous === 'yes' && !a.anonymous) return false;
    if (filters.anonymous === 'no' && a.anonymous) return false;

    const created = Date.parse(a.created_at);
    if (fromTs !== null && !Number.isNaN(created) && created < fromTs) return false;
    if (toTs !== null && !Number.isNaN(created) && created > toTs) return false;

    if (q) {
      const hay = normalizeText([
        a.code, a.subject, a.description, a.full_name, a.email, a.phone,
        a.student_id, a.direction, a.category
      ].join(' '));
      const terms = q.split(/\s+/).filter(Boolean);
      if (!terms.every((t) => hay.includes(t))) return false;
    }
    return true;
  });
}

export function sortAppeals(appeals, sort = 'newest') {
  const list = [...(appeals || [])];
  const byCreatedDesc = (a, b) => Date.parse(b.created_at) - Date.parse(a.created_at);
  switch (sort) {
    case 'oldest':
      return list.sort((a, b) => Date.parse(a.created_at) - Date.parse(b.created_at));
    case 'updated':
      return list.sort((a, b) => Date.parse(b.updated_at || b.created_at) - Date.parse(a.updated_at || a.created_at));
    case 'priority':
      return list.sort((a, b) => {
        const diff = (PRIORITY_RANK[b.priority] || 1) - (PRIORITY_RANK[a.priority] || 1);
        return diff !== 0 ? diff : byCreatedDesc(a, b);
      });
    case 'status':
      return list.sort((a, b) => {
        const diff = STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status);
        return diff !== 0 ? diff : byCreatedDesc(a, b);
      });
    case 'newest':
    default:
      return list.sort(byCreatedDesc);
  }
}

export function computeStats(appeals, now = Date.now()) {
  const list = Array.isArray(appeals) ? appeals : [];
  const byStatus = Object.fromEntries(STATUS_ORDER.map((s) => [s, 0]));
  const byCategory = {};
  const byPriority = { normal: 0, high: 0, critical: 0 };
  const byFaculty = {};
  let anonymous = 0;
  let last7 = 0;
  let last30 = 0;
  const responseDurations = [];

  for (const a of list) {
    const status = STATUSES[a.status] ? a.status : 'new';
    byStatus[status] += 1;

    if (a.category) byCategory[a.category] = (byCategory[a.category] || 0) + 1;
    const priority = PRIORITY_RANK[a.priority] ? a.priority : 'normal';
    byPriority[priority] += 1;
    if (a.faculty) byFaculty[a.faculty] = (byFaculty[a.faculty] || 0) + 1;
    if (a.anonymous) anonymous += 1;

    const created = Date.parse(a.created_at);
    if (!Number.isNaN(created)) {
      const age = now - created;
      if (age >= 0 && age <= 7 * DAY_MS) last7 += 1;
      if (age >= 0 && age <= 30 * DAY_MS) last30 += 1;
      if (status === 'resolved' || status === 'rejected') {
        const updated = Date.parse(a.updated_at || a.created_at);
        if (!Number.isNaN(updated) && updated >= created) responseDurations.push(updated - created);
      }
    }
  }

  const total = list.length;
  const avgResponseHours = responseDurations.length
    ? Math.round((responseDurations.reduce((x, y) => x + y, 0) / responseDurations.length / 3600000) * 10) / 10
    : null;

  return {
    total,
    byStatus,
    byCategory,
    byPriority,
    byFaculty,
    anonymous,
    named: total - anonymous,
    last7,
    last30,
    resolvedRate: total ? Math.round((byStatus.resolved / total) * 100) : 0,
    avgResponseHours
  };
}

/** Son N gün üçün gündəlik müraciət sayı (qrafik üçün) */
export function dailyCounts(appeals, days = 14, now = Date.now()) {
  const out = [];
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  for (let i = days - 1; i >= 0; i -= 1) {
    const start = today.getTime() - i * DAY_MS;
    const end = start + DAY_MS;
    const count = (appeals || []).filter((a) => {
      const t = Date.parse(a.created_at);
      return !Number.isNaN(t) && t >= start && t < end;
    }).length;
    out.push({ start, count });
  }
  return out;
}

function csvCell(value, delimiter) {
  let s = String(value ?? '').replace(/\r?\n/g, ' ');
  if (/^[=+\-@\t]/.test(s)) s = `'${s}`; // CSV injection qarşısı
  if (s.includes('"') || s.includes(delimiter)) s = `"${s.replace(/"/g, '""')}"`;
  return s;
}

export function toCsv(appeals, delimiter = ';') {
  const headers = [
    'Kod', 'Qeydiyyat tarixi', 'Status', 'Prioritet', 'Kateqoriya', 'Yönləndirmə',
    'Mövzu', 'Anonim', 'Ad, soyad', 'E-poçt', 'Telefon', 'Fakültə', 'Təhsil səviyyəsi',
    'Tələbə ID', 'Təsvir', 'Cavab sayı'
  ];
  const rows = (appeals || []).map((a) => {
    const category = CATEGORIES.find((c) => c.id === a.category)?.label || a.category || '';
    const status = STATUSES[a.status]?.label || a.status || '';
    const replies = (a.history || []).filter((h) => h.type === 'reply').length;
    return [
      a.code, a.created_at, status, a.priority || 'normal', category, a.direction || '',
      a.subject, a.anonymous ? 'Bəli' : 'Xeyr', a.anonymous ? '' : (a.full_name || ''),
      a.anonymous ? '' : (a.email || ''), a.anonymous ? '' : (a.phone || ''),
      a.faculty || '', a.study_level || '', a.student_id || '', a.description || '', replies
    ];
  });
  const lines = [headers, ...rows].map((row) => row.map((c) => csvCell(c, delimiter)).join(delimiter));
  return `\uFEFF${lines.join('\r\n')}`;
}

/* ------------------------------------------------------------------ */
/* Bilik bazası axtarışı                                               */
/* ------------------------------------------------------------------ */

function countOccurrences(haystack, needle) {
  if (!needle) return 0;
  let count = 0;
  let from = 0;
  for (;;) {
    const idx = haystack.indexOf(needle, from);
    if (idx === -1) break;
    count += 1;
    from = idx + needle.length;
    if (count >= 12) break;
  }
  return count;
}

/**
 * Yerli bilik bazasında açar sözlə axtarış.
 * @returns {Array<{item: object, score: number}>}
 */
export function searchKnowledge(query, items, limit = 4) {
  const tokens = tokenize(query);
  if (!tokens.length) return [];
  const results = [];

  for (const item of items || []) {
    const title = normalizeText(item.title || '');
    const tags = (item.tags || []).map((t) => normalizeText(t));
    const body = normalizeText([item.content || '', ...(item.keywords || [])].join(' '));
    let score = 0;
    let matched = 0;

    for (const token of tokens) {
      let hit = false;
      if (title.includes(token)) { score += 4; hit = true; }
      if (tags.some((tag) => tag === token || tag.includes(token))) { score += 3; hit = true; }
      const occ = countOccurrences(body, token);
      if (occ > 0) { score += 1 + Math.min(occ - 1, 3) * 0.25; hit = true; }
      if (hit) matched += 1;
    }

    if (matched > 0) {
      score += (matched / tokens.length) * 2;
      results.push({ item, score: Math.round(score * 100) / 100 });
    }
  }

  results.sort((a, b) => b.score - a.score || String(a.item.id).localeCompare(String(b.item.id)));
  return results.slice(0, limit);
}

/* ------------------------------------------------------------------ */
/* Digər                                                               */
/* ------------------------------------------------------------------ */

export function debounce(fn, wait = 250) {
  let timer = null;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), wait);
  };
}

export function safeJsonParse(text, fallback = null) {
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

export function uid(prefix = 'id') {
  return `${prefix}-${Date.now().toString(36)}-${randomString(6, 'abcdefghijklmnopqrstuvwxyz0123456789')}`;
}

export { DAY_MS };
