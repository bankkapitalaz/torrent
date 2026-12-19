/**
 * BDU Müraciət Sistemi — konfiqurasiya
 * ------------------------------------------------------------------
 * Sayt statikdir (Render Static Site). Müraciətlər Supabase Storage
 * REST API vasitəsilə brauzerdən birbaşa oxunur və yazılır.
 * Çatbotun cavabları ayrıca FastAPI servisindən (ai_backend/)
 * POST /check-ticket endpoint-i ilə alınır; servis əlçatan deyilsə
 * cavab yerli bilik bazasından verilir.
 *
 * Supabase layihəsi: oiarsdlsfcrlanjfuwkh
 * Bucket: bdu-muraciet (private)
 */
export const CONFIG = {
  site: {
    name: 'BDU Müraciət Sistemi',
    organization: 'Bakı Dövlət Universiteti',
    shortName: 'BDU Müraciət',
    version: '2.0.0'
  },

  supabase: {
    url: 'https://oiarsdlsfcrlanjfuwkh.supabase.co',
    bucket: 'bdu-muraciet',
    settingsPath: 'settings/app.json',
    // Storage REST üçün açar (private bucket). Dəyişmək üçün Supabase
    // Dashboard → Project Settings → API bölməsindən yeni açarı köçürün.
    key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9pYXJzZGxzZmNybGFuamZ1d2toIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5NzY1MDQ4OCwiZXhwIjoyMTEzMjI2NDg4fQ.uZsw-B6aqIiG4cTIKNi4TRTNp6Yz9JuiCgYgGlH5MxE'
  },

  /**
   * İdarəetmə paneli girişi.
   * 1) Yerli yoxlama: istifadəçi adı "torrent", şifrə "0618"
   *    (açıq mətn deyil, SHA-256 heşləri saxlanılır).
   * 2) Supabase Auth: "İstifadəçi adı" xanasına e-poçt yazılarsa
   *    (məs. torrent@bsu.edu.az) giriş Supabase hesabı ilə yoxlanılır.
   */
  admin: {
    usernameHash: 'cad4058f8c157d4d98682319b31129b4a48d3bd2d7a563149338370c0785c381',
    passwordHash: '3d1d6f19aaabe37e908b01aabe9314e61efc9d3e3db37c2f45926f08c11d6cbe',
    emailDomain: 'bsu.edu.az',
    sessionTtlMs: 2 * 60 * 60 * 1000,
    maxAttempts: 5,
    lockoutMs: 30 * 1000
  },

  /**
   * AI köməkçi servisi (ai_backend/app.py).
   * Render-də deploy etdikdən sonra servisin ünvanını Admin → Ayarlar
   * bölməsində yazın (Supabase-də settings/app.json faylında saxlanılır).
   * Boş olduqda sayt heç bir xarici sorğu göndərmir və çatbot cavabı
   * yerli bilik bazasından verir.
   */
  ai: {
    baseUrl: '',
    timeoutMs: 25000,
    healthTimeoutMs: 4000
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
    adminSession: 'bdu_admin_session',
    adminLock: 'bdu_admin_lock',
    draft: 'bdu_apply_draft',
    myAppeals: 'bdu_my_appeals',
    aiUrl: 'bdu_ai_url',
    settingsCache: 'bdu_settings_cache'
  }
};

export default CONFIG;
