/**
 * BDU Müraciət Sistemi — ictimai konfiqurasiya
 * ------------------------------------------------------------------
 * Bu sayt tam statikdir (Render Static Site). Bütün məlumat əməliyyatları
 * brauzerdən birbaşa Supabase Storage REST API vasitəsilə aparılır.
 *
 * Supabase layihəsi: oiarsdlsfcrlanjfuwkh
 * Bucket: bdu-muraciet (private)
 *
 * QEYD (təhlükəsizlik): statik saytda backend olmadığı üçün bu açar
 * brauzerə göndərilir. Açarı dəyişmək üçün Supabase Dashboard →
 * Project Settings → API bölməsindən yeni açar götürüb burada əvəz edin.
 */
export const CONFIG = {
  site: {
    name: 'BDU Müraciət Sistemi',
    organization: 'Bakı Dövlət Universiteti',
    shortName: 'BDU Müraciət',
    version: '1.0.0'
  },

  supabase: {
    url: 'https://oiarsdlsfcrlanjfuwkh.supabase.co',
    bucket: 'bdu-muraciet',
    // service_role JWT — Storage REST (private bucket) üçün tələb olunur
    key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Im9pYXJzZGxzZmNybGFuamZ1d2toIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc5NzY1MDQ4OCwiZXhwIjoyMTEzMjI2NDg4fQ.uZsw-B6aqIiG4cTIKNi4TRTNp6Yz9JuiCgYgGlH5MxE'
  },

  /**
   * Admin girişi: istifadəçi adı "torrent", şifrə "0618".
   * Açıq mətndə saxlanılmır — yalnız SHA-256 heşləri saxlanılır.
   */
  admin: {
    usernameHash: 'cad4058f8c157d4d98682319b31129b4a48d3bd2d7a563149338370c0785c381',
    passwordHash: '3d1d6f19aaabe37e908b01aabe9314e61efc9d3e3db37c2f45926f08c11d6cbe',
    sessionTtlMs: 2 * 60 * 60 * 1000,
    maxAttempts: 5,
    lockoutMs: 30 * 1000
  },

  /**
   * Gemini API (chatbot üçün).
   * Variant 1: açarı buraya yazıb saytı yenidən deploy edin.
   * Variant 2: Admin panel → Ayarlar bölməsində və ya chatbot pəncərəsindəki
   *            qırmızı/çəhrayı "açar" düyməsi ilə brauzerdə (localStorage) təyin edin.
   * Açar boşdursa chatbot yerli məlumat bazası əsasında mənbəli cavab verir.
   */
  gemini: {
    apiKey: '',
    model: 'gemini-2.5-flash'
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
    geminiKey: 'bdu_gemini_key',
    geminiModel: 'bdu_gemini_model',
    adminSession: 'bdu_admin_session',
    adminLock: 'bdu_admin_lock',
    draft: 'bdu_apply_draft'
  }
};

export default CONFIG;
