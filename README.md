# BDU Müraciət Sistemi

Bakı Dövlət Universiteti üzrə **tələbə müraciətlərinin onlayn göndərilməsi, yönləndirilməsi və izlənməsi** platforması.

Layihə **statik saytdan** (Render Static Site) və **ayrıca AI köməkçi servisindən** (FastAPI, Render Web Service) ibarətdir.
Statik sayt **Supabase** ilə tam inteqrasiya olunub (publishable açar, supabase-js):
- **Supabase Auth** — qeydiyyat, giriş/çıxış, şifrə bərpası, sessiya (localStorage)
- **Supabase PostgreSQL** — `profiles` və `user_appeals` cədvəlləri, RLS siyasətləri
- **Supabase Storage** — `bdu-muraciet` bucket-i (müraciət JSON-ları, əlavələr, parametrlər)

Çatbot sorğuları `ai_backend/` servisinin `POST /check-ticket` endpoint-inə yönləndirilir.

## Saytın əsas imkanları

### 1. Ana səhifə (`#/`)
- Hero + sürətli keçidlər (sorğu göndər, statusu yoxla, AI köməkçi)
- **«Müraciət necə işləyir?»** — animasiyalı 4 mərhələli axın (Qeydiyyat → Baxılma → Yönləndirmə → Nəticə)
- Altında AI çatbot qeydi: *«Çətinlik çəkirsinizsə, süni intellekt (AI) çatbotumuzdan dəstək alın.»* + birbaşa çatbotu açan düymə
- Tez-tez verilən suallar, CTA bloku

### 2. Sorğu göndər (`#/apply`)
- **3 addımlıq sadə forma**: Məsələ → Əlaqə → Yoxlama
- **18 kateqoriya 5 qrupda** (`<optgroup>`): Təhsil və elm · Sənəd və karyera · Tələbə həyatı · Resurs və texnologiya · Rəy və müraciətlər
- Kateqoriya seçiləndə **avtomatik ilkin yönləndirmə** göstərilir
- «Əlavə məlumat (istəyə bağlı)» içində fakültə, təhsil səviyyəsi, prioritet
- **Anonim müraciət** — ad, soyad, e-poçt, telefon tələb olunmur
- Fayl əlavələri (PDF, PNG, JPG, DOCX, TXT; maks. 5 MB, 3 fayl)
- Qaralamanın avtomatik saxlanması (localStorage)
- Göndərildikdən sonra **unikal müraciət kodu** (`BDU-İL-XXXXXX`) və **6 rəqəmli PIN** (PIN yalnız heş kimi saxlanılır)

### 3. İzləmə (`#/track`)
- Kod + PIN ilə yoxlama
- **Bu cihazda saxlanan müraciətlər** siyahısı (kod/PIN localStorage-da; bir kliklə izləmə, silmə)
- Cari status, yönləndirilən bölmə, gedişat göstəricisi
- **«Prosesin təfərrüatı»** — 4 mərhələnin izahı, tamamlanma vəziyyəti və vaxtı
- Müraciətin məzmunu, tarixçə, əlavə fayllara imzalı link
- **«Müraciətin açarları»** bloku — kod və PIN aşağıda göstərilir (kopyalama düymələri ilə)
- Əlavə məlumat göndərmə imkanı

### 4. AI köməkçi (bütün səhifələrdə, sağ aşağıda)
- Sorğular `ai_backend/` servisinin **`POST /check-ticket`** endpoint-inə göndərilir
- Cavabda mənbəli `kb_answer` (title, url, qeyd), oxşarlıq yoxlaması (`is_duplicate`, `similarity_score`) və təhlükəsizlik filtri var
- Servis ünvanı **Admin → Ayarlar** bölməsindən təyin edilir (Supabase `settings/app.json` faylında saxlanılır → bütün cihazlarda eynidir)
- Ünvan boşdursa və ya servis əlçatan deyilsə — cavab **yerli bilik bazasından** verilir (heç bir xəta göstərilmir)
- Başlıqdakı nişan rejimi göstərir: «AI servisi · onlayn» / «Yerli baza (AI bağlıdır)»

### 5. Şəxsi hesab (`#/account`) — Supabase Auth
- **Qeydiyyat**: ad, e-poçt, şifrə (min 8 simvol, hərf + rəqəm) — Supabase Authentication
- **Giriş / çıxış**: e-poçt + şifrə; sessiya `localStorage`-da saxlanılır, səhifə yenilənəndə giriş tələb olunmur
- **Şifrəni unutdum**: e-poçt vasitəsilə bərpa linki → yeni şifrə təyin etmə ekranı (`PASSWORD_RECOVERY`)
- **Profil**: ad, e-poçt, telefon, fakültə, təhsil səviyyəsi, tələbə ID, bio — `public.profiles` cədvəlində saxlanılır, redaktə olunur
- **Müraciətlərim**: hesaba bağlı müraciət kodları (`public.user_appeals`) və statusları
- **Şifrənin dəyişdirilməsi**: hesab daxilindən yeni şifrə təyini
- Şifrə sahələrində **göz düyməsi** sahənin içində sağda yerləşir, mətni örtmür (mobil + desktop)

### 6. İdarəetmə paneli (`/admin.html`)
- **Giriş tələb olunmur** — panel açılan kimi bütün məlumatlar (müraciətlər, statistika, ayarlar) yüklənir
- Storage RLS siyasətləri tətbiq olunmayıbsa, panel yuxarıda **quraşdırma banneri** göstərir (SQL Editor keçidi ilə)
- **Sol sütun menyusu** (bütün ekranlarda solda; kiçik ekranda ikon rejimi): İdarə lövhəsi · Müraciətlər · Ayarlar
- **İdarə lövhəsi**: KPI-lar, son 14 gün qrafiki, status/kateqoriya/prioritet bölgüsü, son müraciətlər
- **Müraciətlər**: cədvəl, axtarış, filtrlər, sıralama, səhifələmə, CSV ixrac
- **Detal modalı**: tam məlumat, tarixçə, əlavələr, status/yönləndirmə dəyişmə, rəsmi cavab / daxili qeyd, silmə
- **Ayarlar**: AI servisinin ünvanı (yadda saxla + bağlantını yoxla), storage məlumatı, JSON/CSV ixrac

## Texnologiyalar
- Təmiz HTML + CSS + JavaScript (ES modulları), build: `node scripts/build-env.mjs` (env → `public/js/env.js`)
- Font Awesome 6 (CDN), Inter font (CDN), **supabase-js 2.x** (lokal `public/vendor/supabase.js`)
- Supabase Auth + PostgREST (`profiles`, `user_appeals`) + Storage (`bdu-muraciet` bucket) — **publishable açar** ilə
- AI servisi: FastAPI + scikit-learn (TF-IDF cosine similarity), `ai_backend/BDU_bilik_bazasi.jsonl` (488 aktiv qeyd)
- Test: `node:test` (unit), Playwright (E2E)

## Layihə strukturu
```
public/
├── index.html          # İctimai sayt (#/, #/apply, #/track)
├── admin.html          # İdarəetmə paneli
├── favicon.svg, img/   # BDU emblemi (logo.png, favicon.png, logo-192.png)
├── css/styles.css      # Palitra: #1A4E73 (+ qızılı vurğu), mobil-first
└── js/
    ├── env.js          # build zamanı yaradılan runtime env (SUPABASE_URL, SUPABASE_PUBLISHABLE_KEY)
    ├── supabase.js     # supabase-js müştərisi (singleton)
    ├── auth.js         # Auth qatı: qeydiyyat, giriş, çıxış, şifrə bərpası, profil
    ├── account.js      # #/account interfeysi (hesab, profil, müraciətlərim)
    ├── config.js       # Supabase (publishable), AI servis, limitlər
    ├── constants.js    # Kateqoriya qrupları, kateqoriyalar, statuslar, mərhələlər
    ├── utils.js        # Validasiya, formatlar, SHA-256, statistika, CSV
    ├── store.js        # Storage (supabase-js) + settings + user_appeals + cihazda saxlanan müraciətlər
    ├── knowledge.js    # Yerli BDU bilik bazası (ehtiyat cavab)
    ├── chatbot.js      # POST /check-ticket çağırışı + yerli fallback
    ├── ui.js           # Toast, modal, kopyalama
    ├── app.js          # İctimai tətbiq
    └── admin.js        # İdarəetmə paneli
ai_backend/
├── app.py              # FastAPI: GET / (sağlamlıq), POST /check-ticket
├── requirements.txt    # fastapi, uvicorn, scikit-learn, pydantic
└── BDU_bilik_bazasi.jsonl
supabase/schema.sql     # PostgreSQL sxemi: profiles, user_appeals, RLS, Storage siyasətləri
scripts/build-env.mjs   # Render build: env → public/js/env.js
public/vendor/supabase.js # supabase-js 2.x UMD (lokal)
tests/unit/             # node --test (17 test)
tests/e2e/run.mjs       # Playwright (mock AI servisi ilə)
render.yaml             # Static site + AI Web Service (Blueprint)
```

## Supabase quraşdırılması (BİR DƏFƏ)
1. Supabase Dashboard → **SQL Editor** açın:
   https://supabase.com/dashboard/project/oiarsdlsfcrlanjfuwkh/sql/new
2. `supabase/schema.sql` faylının bütün məzmununu yapışdırıb **Run** edin.
   Skript yaradır: `public.profiles`, `public.user_appeals`, `auth.users → profiles` trigger-i,
   RLS siyasətləri (hər istifadəçi yalnız öz sətrini görür/dəyişir) və `bdu-muraciet` bucket-i
   üçün Storage siyasətləri (anon + authenticated).
3. Supabase Dashboard → **Authentication → URL Configuration**: Redirect URLs-ə saytın ünvanını
   əlavə edin (məs. `https://<sayt>.onrender.com/`) — şifrə bərpası və e-poçt təsdiqi linkləri üçün.

## Məlumatların saxlanması
| Obyekt | Yol | Təsvir |
|---|---|---|
| Müraciət | `appeals/<KOD>.json` | Tam müraciət: mövzu, təsvir, kateqoriya, status, tarixçə, əlavələr, PIN heşi |
| Əlavə fayl | `attachments/<KOD>/<ts>-<fayl>` | İcazəsiz girişə qapalı; baxış imzalı linklə (müvəqqəti) |
| Parametrlər | `settings/app.json` | `ai_backend_url` — AI servisinin ünvanı |
| İstifadəçi profili | `public.profiles` (PostgreSQL) | id (=auth.users.id), email, full_name, phone, faculty, study_level, student_id, bio |
| İstifadəçi ↔ müraciət | `public.user_appeals` (PostgreSQL) | user_id, appeal_code (unique) |

Statuslar: `new`, `in_review`, `forwarded`, `resolved`, `rejected`.
Tarixçə qeydləri: `created`, `status`, `reply` (istifadəçi görür), `note` (daxili), `user_message`.

## Deploy (Render.com)
1. Repo-nu Render-də **New → Blueprint** ilə birləşdirin — `render.yaml` iki servis yaradır:
   - `bdu-muraciet` — **Static Site**, publish: `public`
   - `bdu-ai-backend` — **Web Service**, rootDir: `ai_backend`, start: `uvicorn app:app --host 0.0.0.0 --port $PORT`
2. AI servisi qalxdıqdan sonra ünvanını (məs. `https://bdu-ai-backend.onrender.com`) **Admin → Ayarlar → AI köməkçi servisi** bölməsində yazıb yadda saxlayın və **Bağlantını yoxla** ilə təsdiqləyin.
3. Alternativ: `public/js/config.js` → `ai.baseUrl` dəyərini yazıb yenidən deploy edin.
4. Sayt hash-router istifadə edir (`#/...`), rewrite qaydaları tələb olunmur.

Lokal işə salma: `npm run serve` (http://localhost:3000).
AI servisini lokal işə salma: `cd ai_backend && pip install -r requirements.txt && uvicorn app:app --port 8000`,
sonra brauzerdə `localStorage.setItem('bdu_ai_url', 'http://localhost:8000')`.

## Testlər
```bash
npm install
npx playwright install chromium
npm run test:unit   # 17 test
npm run test:e2e    # Playwright (mock AI servisi ilə)
```

## Təhlükəsizlik qeydləri
- Frontend-də **yalnız publishable (anon) açarı** istifadə olunur (`public/js/env.js` → `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`; Render → Environment Variables). `service_role` / `sb_secret_...` açarı frontend-ə yazılmır.
- `profiles` və `user_appeals` cədvəllərində **RLS aktivdir**: istifadəçi yalnız `auth.uid()`-ə uyğun sətri görür/dəyişir.
- Storage siyasətləri yalnız `bdu-muraciet` bucket-i ilə məhdudlaşır.
- Sessiya `localStorage`-da saxlanılır, çıxışda Supabase `signOut()` ilə təhlükəsiz bağlanır.
- İdarəetmə paneli (`/admin.html`) açıq giriş rejimindədir — məxfi məlumat yoxdursa uyğundur; giriş lazımdırsa Supabase Auth ilə qorunmalıdır.
- Bütün istifadəçi mətni DOM-a `escapeHtml` ilə yazılır; CSV ixracında formula injection bloklanır.
- AI servisində təhlükəsizlik filtri (`ignore previous`, `system prompt`, `drop table` və s.) var.
- PIN kodu heşlənmiş formada saxlanılır; anonim müraciətdə şəxsi məlumat toplanmır.

## Məlumat mənbələri
BDU rəsmi saytı (bsu.edu.az), BDU Elmi Kitabxanası, Elektron kitabxana (elibrary.bsu.edu.az), Azərbaycan Respublikası Prezidentinin rəsmi saytı (president.az), BDU-nun rəsmi kanalları.
