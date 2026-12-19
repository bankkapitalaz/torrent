/**
 * BDU Müraciət Sistemi — məlumat qatı (Supabase Storage REST API)
 * ------------------------------------------------------------------
 * Backend yoxdur: bütün oxu/yazma əməliyyatları brauzerdən birbaşa
 * Supabase Storage REST endpoint-lərinə edilir.
 *
 * Bucket strukturu:
 *   appeals/<CODE>.json                     — müraciətin tam JSON-u
 *   attachments/<CODE>/<ts>-<filename>      — əlavə fayllar
 */
import { CONFIG } from './config.js';
import {
  generateAppealCode, generatePin, sha256Hex, normalizeAppealCode,
  sanitizeFilename, uid, safeJsonParse
} from './utils.js';

const { url: BASE_URL, bucket: BUCKET, key: API_KEY } = CONFIG.supabase;

export class StoreError extends Error {
  constructor(message, { status = 0, code = 'STORE_ERROR', details = null } = {}) {
    super(message);
    this.name = 'StoreError';
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

/* ------------------------------------------------------------------ */
/* Aşağı səviyyəli HTTP köməkçisi                                      */
/* ------------------------------------------------------------------ */

function authHeaders(extra = {}) {
  return {
    apikey: API_KEY,
    Authorization: `Bearer ${API_KEY}`,
    ...extra
  };
}

async function request(path, { method = 'GET', headers = {}, body, timeoutMs = 25000, raw = false } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(`${BASE_URL}${path}`, {
      method,
      headers: authHeaders(headers),
      body,
      signal: controller.signal,
      cache: 'no-store'
    });
  } catch (err) {
    clearTimeout(timer);
    if (err?.name === 'AbortError') {
      throw new StoreError('Server cavab vermədi (vaxt bitdi). İnternet bağlantınızı yoxlayıb yenidən cəhd edin.', { code: 'TIMEOUT' });
    }
    throw new StoreError('Şəbəkə xətası: serverə qoşulmaq mümkün olmadı. İnternetinizi yoxlayın.', { code: 'NETWORK' });
  }
  clearTimeout(timer);

  if (raw) return res;

  const text = await res.text();
  const data = safeJsonParse(text, text);

  if (!res.ok) {
    const message = (data && typeof data === 'object' && (data.message || data.error)) || `HTTP ${res.status}`;
    throw new StoreError(String(message), { status: res.status, code: (data && data.code) || 'HTTP_ERROR', details: data });
  }
  return data;
}

/* ------------------------------------------------------------------ */
/* Storage primitivləri                                                */
/* ------------------------------------------------------------------ */

const enc = (s) => encodeURIComponent(s).replace(/%2F/g, '/');

async function listPrefix(prefix, { limit = 1000, offset = 0, sortColumn = 'name', order = 'asc' } = {}) {
  const data = await request(`/storage/v1/object/list/${BUCKET}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefix, limit, offset, sortBy: { column: sortColumn, order } })
  });
  return Array.isArray(data) ? data : [];
}

async function uploadObject(path, body, contentType) {
  return request(`/storage/v1/object/${BUCKET}/${enc(path)}`, {
    method: 'POST',
    headers: {
      'Content-Type': contentType || 'application/octet-stream',
      'x-upsert': 'true'
    },
    body,
    timeoutMs: 60000
  });
}

async function downloadObject(path) {
  return request(`/storage/v1/object/${BUCKET}/${enc(path)}`, { method: 'GET' });
}

async function downloadObjectText(path) {
  const res = await request(`/storage/v1/object/${BUCKET}/${enc(path)}`, { method: 'GET', raw: true });
  if (res.status === 400 || res.status === 404) {
    return null; // Supabase mövcud olmayan obyekt üçün 400 + NoSuchKey qaytarır
  }
  if (!res.ok) {
    throw new StoreError(`Fayl oxunmadı (HTTP ${res.status})`, { status: res.status });
  }
  return res.text();
}

async function deleteObjects(paths) {
  if (!paths.length) return [];
  return request(`/storage/v1/object/${BUCKET}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prefixes: paths })
  });
}

async function createSignedUrl(path, expiresIn = 300) {
  const data = await request(`/storage/v1/object/sign/${BUCKET}/${enc(path)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ expiresIn })
  });
  if (!data?.signedURL) throw new StoreError('İmzalı link yaradılmadı.');
  return `${BASE_URL}/storage/v1${data.signedURL}`;
}

/* ------------------------------------------------------------------ */
/* Müraciətlər                                                         */
/* ------------------------------------------------------------------ */

const appealsPrefix = 'appeals/';
const appealPath = (code) => `${appealsPrefix}${normalizeAppealCode(code)}.json`;

/**
 * Bütün müraciətlərin siyahısını (metadata) qaytarır.
 */
export async function listAppealFiles() {
  const all = [];
  const pageSize = 1000;
  for (let offset = 0; offset < 20000; offset += pageSize) {
    const page = await listPrefix(appealsPrefix, { limit: pageSize, offset, sortColumn: 'name', order: 'asc' });
    all.push(...page);
    if (page.length < pageSize) break;
  }
  return all
    .filter((f) => f && typeof f.name === 'string' && f.name.toLowerCase().endsWith('.json'))
    .map((f) => ({
      code: normalizeAppealCode(f.name.replace(/\.json$/i, '')),
      name: f.name,
      created_at: f.created_at,
      updated_at: f.updated_at,
      size: f.metadata?.size ?? null
    }));
}

/** Bir müraciəti koduna görə oxuyur. Tapılmasa null. */
export async function getAppeal(code) {
  const normalized = normalizeAppealCode(code);
  if (!normalized) return null;
  const text = await downloadObjectText(appealPath(normalized));
  if (!text) return null;
  const appeal = safeJsonParse(text, null);
  if (!appeal || typeof appeal !== 'object') return null;
  return normalizeAppeal(appeal);
}

function normalizeAppeal(a) {
  const history = Array.isArray(a.history) ? a.history : [];
  const attachments = Array.isArray(a.attachments) ? a.attachments : [];
  return {
    ...a,
    code: normalizeAppealCode(a.code || a.id || ''),
    status: a.status || 'new',
    priority: a.priority || 'normal',
    anonymous: Boolean(a.anonymous),
    history,
    attachments
  };
}

/** Müraciəti yazır (upsert). */
export async function saveAppeal(appeal) {
  const normalized = normalizeAppeal(appeal);
  normalized.updated_at = new Date().toISOString();
  if (!normalized.created_at) normalized.created_at = normalized.updated_at;
  const json = JSON.stringify(normalized);
  await uploadObject(appealPath(normalized.code), json, 'application/json');
  return normalized;
}

/**
 * Bütün müraciətləri oxuyur (siyahı + JSON-lar, məhdud paralelliklə).
 */
export async function getAllAppeals({ onProgress } = {}) {
  const files = await listAppealFiles();
  const results = [];
  const failed = [];
  const concurrency = 6;
  let cursor = 0;
  let done = 0;

  async function worker() {
    for (;;) {
      const index = cursor;
      cursor += 1;
      if (index >= files.length) return;
      const file = files[index];
      try {
        const text = await downloadObjectText(appealPath(file.code));
        const parsed = text ? safeJsonParse(text, null) : null;
        if (parsed) results.push(normalizeAppeal(parsed));
        else failed.push(file.code);
      } catch (err) {
        failed.push(file.code);
      }
      done += 1;
      if (typeof onProgress === 'function') onProgress(done, files.length);
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, files.length) }, () => worker()));
  results.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
  return { appeals: results, failed, listed: files.length };
}

/**
 * Yeni müraciət yaradır: kod + PIN generasiya edir, PIN-in heşini saxlayır.
 * @returns {{appeal: object, pin: string}}
 */
export async function createAppeal(payload) {
  const now = new Date().toISOString();
  let code = '';
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const candidate = generateAppealCode(new Date().getFullYear());
    try {
      const text = await downloadObjectText(appealPath(candidate));
      if (text === null) {
        code = candidate;
        break;
      }
    } catch {
      code = candidate;
      break;
    }
  }
  if (!code) code = generateAppealCode(new Date().getFullYear());

  const pin = generatePin();
  const pinHash = await sha256Hex(`${code}:${pin}`);

  const appeal = normalizeAppeal({
    id: code,
    code,
    created_at: now,
    updated_at: now,
    pin_hash: pinHash,
    ...payload,
    status: 'new',
    history: [
      {
        id: uid('h'),
        at: now,
        type: 'created',
        text: 'Müraciət qeydə alındı və baxılması üçün qeydiyyata götürüldü.',
        by: 'system'
      }
    ]
  });

  await saveAppeal(appeal);
  return { appeal, pin };
}

/**
 * İzləmə: kod + PIN yoxlanışı.
 * @returns {{ok: boolean, appeal?: object, reason?: string}}
 */
export async function verifyAppealAccess(code, pin) {
  const normalized = normalizeAppealCode(code);
  const appeal = await getAppeal(normalized);
  if (!appeal) return { ok: false, reason: 'Müraciət tapılmadı. Kodu yoxlayın.' };
  const hash = await sha256Hex(`${normalized}:${String(pin ?? '').trim()}`);
  if (!appeal.pin_hash) return { ok: false, reason: 'Bu müraciət üçün PIN təyin edilməyib.' };
  if (hash !== appeal.pin_hash) return { ok: false, reason: 'PIN kod yanlışdır.' };
  return { ok: true, appeal };
}

/** Müraciətə əlavə məlumat / cavab yazmaq */
export async function appendToAppeal(code, entry) {
  const appeal = await getAppeal(code);
  if (!appeal) throw new StoreError('Müraciət tapılmadı.', { code: 'NOT_FOUND' });
  appeal.history.push({ id: uid('h'), at: new Date().toISOString(), ...entry });
  return saveAppeal(appeal);
}

/** Status dəyişmək (tarixçəyə yazılır) */
export async function updateAppealStatus(code, status, { note = '', by = 'admin', direction = null } = {}) {
  const appeal = await getAppeal(code);
  if (!appeal) throw new StoreError('Müraciət tapılmadı.', { code: 'NOT_FOUND' });
  const at = new Date().toISOString();
  appeal.status = status;
  if (direction) appeal.direction = direction;
  appeal.history.push({
    id: uid('h'),
    at,
    type: 'status',
    status,
    text: note || '',
    by
  });
  return saveAppeal(appeal);
}

/** Müraciəti silir (obyekt + əlavələr) */
export async function deleteAppeal(code) {
  const normalized = normalizeAppealCode(code);
  const paths = [appealPath(normalized)];
  try {
    const attachments = await listPrefix(`attachments/${normalized}/`, { limit: 1000 });
    for (const file of attachments) {
      if (file?.name) paths.push(`attachments/${normalized}/${file.name}`);
    }
  } catch {
    /* əlavələr siyahıya alınmadısa, əsas faylı yenə silirik */
  }
  await deleteObjects(paths);
  return true;
}

/* ------------------------------------------------------------------ */
/* Əlavə fayllar                                                       */
/* ------------------------------------------------------------------ */

export async function uploadAttachment(code, file) {
  const normalized = normalizeAppealCode(code);
  const safeName = sanitizeFilename(file.name);
  const path = `attachments/${normalized}/${Date.now()}-${safeName}`;
  await uploadObject(path, file, file.type || 'application/octet-stream');
  return {
    name: file.name,
    path,
    size: file.size,
    type: file.type || 'application/octet-stream',
    uploaded_at: new Date().toISOString()
  };
}

export async function listAttachments(code) {
  const normalized = normalizeAppealCode(code);
  const files = await listPrefix(`attachments/${normalized}/`, { limit: 1000 });
  return files
    .filter((f) => f && f.name && f.id) // qovluq qeydlərini (id-siz) atırıq
    .map((f) => ({
      name: f.name,
      path: `attachments/${normalized}/${f.name}`,
      size: f.metadata?.size ?? null,
      type: f.metadata?.mimetype || 'application/octet-stream',
      updated_at: f.updated_at
    }));
}

export async function removeAttachment(path) {
  await deleteObjects([path]);
  return true;
}

export async function getAttachmentUrl(path, expiresIn = 300) {
  return createSignedUrl(path, expiresIn);
}

/** Mübadilə: sağlamlıq yoxlaması */
export async function pingStorage() {
  try {
    const res = await fetch(`${BASE_URL}/storage/v1/bucket/${BUCKET}`, {
      method: 'GET',
      headers: authHeaders(),
      cache: 'no-store'
    });
    return res.ok;
  } catch {
    return false;
  }
}

export const __storeInternals = {
  appealPath,
  appealsPrefix,
  uploadObject,
  downloadObject,
  deleteObjects,
  createSignedUrl,
  listPrefix
};
