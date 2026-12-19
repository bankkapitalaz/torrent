# BDU Müraciət Sistemi

Bakı Dövlət Universiteti üzrə **tələbə müraciətlərinin yönləndirilməsi, izlənməsi və universitet məlumatları üzrə mənbəli cavab sistemi**.

Layihə **tam statik saytdır** — backend, server, API və ya WebSocket yoxdur. Bütün məlumat əməliyyatları brauzerdən birbaşa Supabase Storage REST API vasitəsilə aparılır. Render.com **Static Site** xidmətində əlavə konfiqurasiya olmadan deploy edilir.

## Saytın əsas imkanları

### 1. Müraciət formu (`#/apply`)
- 4 addımlıq sehrli (wizard) forma: **Məsələ → Təfərrüat → Əlaqə → Yoxlama**
- Kateqoriya seçimi (18 kateqoriya) və **avtomatik ilkin yönləndirmə** (hansı struktur bölməyə gedəcəyi dərhal göstərilir)
- Mövzu, geniş məsələ təsviri, fakültə/bölmə, təhsil səviyyəsi, tələbə ID, prioritet (Adi/Vacib/Təcili)
- **Anonim müraciət** — ad, soyad, e-poçt, telefon tələb olunmur və saxlanılmır
- Fayl əlavələri (PDF, PNG, JPG, DOCX, TXT; maks. 5 MB, 3 fayl)
- Qaralamanın avtomatik saxlanması (localStorage)
- Göndərildikdən sonra **unikal müraciət kodu** (`BDU-İL-XXXXXX`) və **6 rəqəmli PIN** verilir (PIN yalnız heş kimi saxlanılır)
- Tam validasiya və aydın xəta mesajları (azərbaycanca)

### 2. İzləmə (`#/track`)
- Müraciət kodu + PIN ilə yoxlama
- Cari status, yönləndirilən bölmə, gedişat göstəricisi (Yeni → Baxılır → Yönləndirildi → Həll olundu)
- Tarixçə (qeydiyyat, status dəyişiklikləri, bölmə cavabları)
- Əlavə məlumat göndərmə imkanı
- Əlavə fayllara imzalı linklə (müvəqqəti) baxış

### 3. Universitet məlumatları (`#/info`)
- BDU haqqında rəsmi mənbələrə əsaslanan bilik bazası (fakültələr, institutlar, struktur bölmələr, tələbə təşkilatları, Elmi Kitabxana, BDU TV, qəzet, əlaqə)
- Axtarış və kateqoriya filtrləri
- Hər məlumatın altında **mənbə və link** göstərilir

### 4. Məlumat köməkçisi (chatbot, bütün səhifələrdə)
- BDU bilik bazası əsasında **mənbəli cavablar**
- **Gemini API açarı** təyin edilə bilər (chatbot pəncərəsindəki açar düyməsi və ya Admin → Ayarlar); açar olmadıqda yerli bazadan cavab verir
- Təklif olunan suallar, yazma indikatoru, mənbə siyahısı
- Açar `localStorage`-da saxlanılır (`bdu_gemini_key`), struktur `config.js` → `gemini.apiKey` ilə də təyin oluna bilər

### 5. Admin Panel (`/admin.html`)
- Giriş: istifadəçi adı **`torrent`**, şifrə **`0618`** (config.js-də yalnız SHA-256 heşləri saxlanılır)
- Sessiya (sessionStorage, 2 saat), 5 yanlış cəhddən sonra 30 saniyə blok
- **İdarə lövhəsi**: KPI göstəriciləri (ümumi, yeni, baxılır, həll olundu, imtina, anonim, son 30 gün, orta cavab müddəti), son 14 gün qrafiki, status/kateqoriya/prioritet bölgüsü, son müraciətlər
- **Müraciətlər**: cədvəl, axtarış, status/kateqoriya/prioritet/anonim/tarix filtrləri, sıralama, səhifələmə, CSV ixrac
- **Detal modalı**: tam məlumat, tarixçə, əlavələr (imzalı link), status dəyişmə, yönləndirilən bölmənin dəyişdirilməsi, rəsmi cavab / daxili qeyd yazma, silmə
- **Ayarlar**: Gemini API açarı, storage məlumatı, JSON/CSV ixrac

## Texnologiyalar
- Təmiz HTML + CSS + JavaScript (ES modulları), **build addımı yoxdur**
- Font Awesome 6 (CDN), Inter font (CDN), `favicon.svg`
- Supabase Storage REST API (private bucket `bdu-muraciet`)
- Gemini REST API (`generativelanguage.googleapis.com`)
- Test: `node:test` (unit), Playwright (E2E)

## Layihə strukturu
```
public/
├── index.html          # İctimai sayt (router: #/', #/apply, #/track, #/info)
├── admin.html          # Admin panel
├── favicon.svg
├── css/styles.css      # Tam responsiv stillər (mobil-first, 480px+)
└── js/
    ├── config.js       # Supabase, admin heşləri, Gemini, limitlər
    ├── constants.js    # Fakültələr, bölmələr, kateqoriyalar, statuslar
    ├── utils.js        # Validasiya, formatlar, statistika, CSV, axtarış
    ├── store.js        # Supabase Storage qatı (appeals/, attachments/)
    ├── knowledge.js    # BDU bilik bazası (mənbə + link)
    ├── chatbot.js      # RAG məntiqi + Gemini çağırışı
    ├── ui.js           # Toast, modal, kopyalama
    ├── app.js          # İctimai tətbiq
    └── admin.js        # Admin tətbiqi
tests/unit/             # Unit testlər (node --test)
render.yaml             # Render Blueprint (static site)
```

## Məlumatların saxlanması
| Obyekt | Yol | Təsvir |
|---|---|---|
| Müraciət | `appeals/<KOD>.json` | Tam müraciət: mövzu, təsvir, kateqoriya, status, tarixçə, əlavələr, PIN heşi |
| Əlavə fayl | `attachments/<KOD>/<ts>-<fayl>` | İcazəsiz girişə qapalı; baxış imzalı linklə (5 dəq.) |

Müraciət JSON modeli əsas sahələr: `id, code, created_at, updated_at, category, subject, description, faculty, study_level, student_id, priority, anonymous, direction, full_name, email, phone, status, pin_hash, attachments[], history[]`.

Statuslar: `new`, `in_review`, `forwarded`, `resolved`, `rejected`.
Tarixçə qeydləri: `created`, `status`, `reply` (istifadəçi görür), `note` (daxili), `user_message`.

## Deploy (Render.com — Static Site)
1. Bu repounu Render-də **New → Static Site** ilə birləşdirin.
2. Ayarlar: **Root Directory** boş, **Build Command** boş, **Publish Directory** `public`.
3. `render.yaml` varsa, Render Blueprint olaraq avtomatik oxunur (runtime: static, staticPublishPath: ./public, təhlükəsizlik header-ləri).
4. Custom Domain və HTTPS Render-in özü tərəfindən verilir. Sayt hash-router istifadə edir (`#/...`), ona görə rewrite qaydaları tələb olunmur.

Lokal işə salma: `npm run serve` (http://localhost:3000) və ya `python3 -m http.server 3000 --directory public`.

## Testlər
```bash
npm install
npx playwright install chromium   # E2E üçün (bir dəfə)
npm run test:unit                 # Unit testlər
npm run test:e2e                  # E2E testlər (server avtomatik başladılır)
```

## Təhlükəsizlik qeydləri
- Statik saytda backend olmadığı üçün Supabase **service_role açarı** `public/js/config.js` daxilindədir (brauzerə göndərilir). Bu, müraciət yazmaq/oxumaq üçün texniki zərurətdir; açarı dəyişmək üçün Supabase Dashboard → API-dən yeni açarı `config.js`-də əvəz edib yenidən deploy edin.
- Admin şifrəsi açıq saxlanılmır (SHA-256), lakin client-side yoxlama olduğu üçün bu, ictimai sayt olmayan `/admin.html` üçün nəzərdə tutulub.
- Bütün istifadəçi mətni DOM-a `escapeHtml` ilə yazılır (XSS qarşısı); CSV ixracında formula injection bloklanır.
- PIN kodu heşlənmiş formada saxlanılır; anonim müraciətdə şəxsi məlumat toplanmır.

## Məlumat mənbələri
BDU rəsmi saytı (bsu.edu.az), BDU Elmi Kitabxanası səhifəsi (bsu.edu.az/az/content/kitabxanalar_yeni), Elektron kitabxana (elibrary.bsu.edu.az), Azərbaycan Respublikası Prezidentinin rəsmi saytı (president.az), BDU-nun rəsmi kanalları.
