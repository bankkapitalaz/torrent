/**
 * BDU Müraciət Sistemi — konfiqurasiya
 * ------------------------------------------------------------------
 * Sayt statikdir (Render Static Site). Bütün əməliyyatlar brauzerdən
 * birbaşa Supabase REST API vasitəsilə aparılır:
 *   • Supabase Auth  — qeydiyyat, giriş, çıxış, şifrə bərpası, sessiya
 *   • Supabase PostgreSQL (PostgREST) — istifadəçi profilləri (RLS ilə)
 *   • Supabase Storage — müraciət JSON-ları, əlavə fayllar, parametrlər
 *
 * AÇARLAR (environment variables):
 *   SUPABASE_URL               — layihə ünvanı
 *   SUPABASE_PUBLISHABLE_KEY   — publishable / anon açarı (brauzer üçün təhlükəsizdir)
 *
 * Bu faylda `service_role` / `secret` açarı SAXLANILMIR və brauzerə
 * göndərilmir. Açarlar `scripts/build-env.mjs` tərəfindən build zamanı
 * `public/js/env.js` faylına yazılır (Render → Environment → Environment
 * Variables). `env.js` yoxdursa aşağıdakı ehtiyat dəyərlər işlədilir —
 * publishable açar paylaşıla bilən açardır (RLS qaydaları onu məhdudlaşdırır).
 *
 * SİYASƏT: Gemini (və digər AI) API açarları saytda — nə kodda, nə də
 * Supabase parametrlərində SAXLANILMIR. Bütün AI sorğuları server tərəfli
 * proxylər vasitəsilə aparılır:
 *   • Cloudflare Worker proxysi (CONFIG.ai.proxyUrl) — açar Worker-dədir
 *   • FastAPI backend `/ai/generate` (CONFIG.ai.baseUrl / settings.ai_backend_url)
 *     — açar Render mühit dəyişəni `GEMINI_API_KEY`-dədir
 *
 * Supabase layihəsi: oiarsdlsfcrlanjfuwkh
 * Bucket: bdu-muraciet (private + RLS siyasətləri — supabase/schema.sql)
 */
const ENV = (typeof globalThis !== 'undefined' && globalThis.__BDU_ENV__) || {};

const DEFAULT_SUPABASE_URL = 'https://oiarsdlsfcrlanjfuwkh.supabase.co';
const DEFAULT_SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_nHj5g1qGo6YEL9OJeE_mkw_do-ZqctV';

export const CONFIG = {
  site: {
    name: 'BDU Müraciət Sistemi',
    organization: 'Bakı Dövlət Universiteti',
    shortName: 'BDU Müraciət',
    version: '3.0.0'
  },

  supabase: {
    url: String(ENV.SUPABASE_URL || DEFAULT_SUPABASE_URL).replace(/\/+$/, ''),
    publishableKey: String(
      ENV.SUPABASE_PUBLISHABLE_KEY || ENV.SUPABASE_ANON_KEY || DEFAULT_SUPABASE_PUBLISHABLE_KEY
    ),
    bucket: 'bdu-muraciet',
    settingsPath: 'settings/app.json',
    tables: {
      profiles: 'profiles',
      userAppeals: 'user_appeals'
    },
    /** Supabase Dashboard → SQL Editor üçün birbaşa keçid */
    sqlEditorUrl: 'https://supabase.com/dashboard/project/oiarsdlsfcrlanjfuwkh/sql/new'
  },

  auth: {
    /** Sessiya localStorage-da bu açarla saxlanılır (səhifə yenilənəndə qalır) */
    storageKey: 'bdu-auth-token',
    /** Şifrə bərpası / e-poçt təsdiqi linklərinin qayıtdığı ünvan */
    redirectPath: '/',
    minPasswordLength: 8
  },

  /**
   * AI köməkçi servisi (ai_backend/app.py) — FastAPI backend.
   * Ünvanı Admin → AI köməkçi → «AI ayarları» bölməsindən təyin etmək olar
   * (Supabase-də settings/app.json faylında `ai_backend_url` kimi saxlanılır).
   * Backend həm çatbotu (`/check-ticket`), həm də AI proxy-ni (`/ai/generate`)
   * təqdim edir; Gemini açarı yalnız serverdə (mühit dəyişəni) saxlanılır.
   */
  ai: {
    baseUrl: '',
    /** Server tərəfli AI proxysi (açar Worker-dədir — brauzerə verilmir) */
    proxyUrl: 'https://bdu-ai-proxy.kmmmdova06.workers.dev',
    timeoutMs: 25000,
    healthTimeoutMs: 4000
  },

  /**
   * AI model parametrləri.
   * API açarı YOXDUR: bu faylda da, `env.js`-də də, Supabase parametrlərində
   * də saxlanılmır. Bütün çağırışlar server tərəfli proxy/backend üzərindən gedir.
   */
  gemini: {
    model: 'gemini-3.5-flash-lite',
    timeoutMs: 30000
  },

  limits: {
    descriptionMin: 20,
    descriptionMax: 5000,
    subjectMax: 120,
    attachmentMaxBytes: 5 * 1024 * 1024,
    attachmentTypes: [
      'application/pdf',
      'image/png',
      'image/jpeg',
      'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
      'text/plain'
    ]
  },

  storageKeys: {
    draft: 'bdu_apply_draft',
    myAppeals: 'bdu_my_appeals',
    aiUrl: 'bdu_ai_url',
    settingsCache: 'bdu_settings_cache'
  }
};

export default CONFIG;
