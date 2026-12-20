# BDU Müraciət Sistemi

## v3.5.3 — Hesabat üçün ayrılmış AI açarı, sürətli AI, təmiz AI redaktəsi, AI ayarları silindi (2026-12-20)

- **AI hesabatı üçün AYRI API açarı**: Supabase `settings/app.json` faylına `gemini_report_api_key` əlavə olundu (yeni açar). Bu açar **YALNIZ** ümumi AI hesabatında (`admin.js` → `runAiReport()` → `generateAppealsReport`) istifadə olunur; başqa heç bir AI çağırışında (çatbot, sual-cavab, təhlil, yazı köməkçisi, prioritet) işlədilmir. `store.js` → `resolveGeminiConfig()` artıq `{ apiKey, reportApiKey, model }` qaytarır; `reportApiKey` heç vaxt localStorage keşinə və interfeysə çıxmır.
- **Admin paneldən «AI ayarları» bölməsi silindi**: `public/admin.html`-dəki `#admin-ai-settings` kartı (model sahəsi, saxla/yoxla düymələri) və `#ai-nokey-banner` xəbərdarlığı, həmçinin `admin.js`-dəki `saveAiConfig()`, `testAiConfig()`, `#ai-cfg-*` hadisə dinləyiciləri və `saveSettings`/`testGeminiConnection`/`buildAppealsDatasetText`/`AiError` idxalları təmizləndi.
- **AI sürəti**: `ai_writer.js` → `callGemini()` `thinkingConfig: { thinkingLevel: 'low' }` ilə çağırır (QA, hesabat, təhlil, prioritet, yazı köməkçisi) — model dəstəkləməzsə (HTTP 400) və ya boş nəticə qaytararsa, həmin model düşünmə parametri olmadan avtomatik təkrarlanır. Ehtiyat model siyahısına `gemini-3.1-flash-lite` əlavə edildi, `MODEL`/`SERVER` (5xx) xətalarında növbəti model sınanır. Sual-cavab/hesabat dataseti `descMax: 220` ilə yığcamlaşdırıldı, QA cavab limiti 1536 token.
- **AI redaktəsi (yazı köməkçisi)**: sistem təlimatı sərtləşdirildi (salamlama, izah, özündən cavab yox) və yeni `cleanWriterOutput()` funksiyası modelin əlavə etdiyi başlıq/izah/dırnaq/markdown qalıqlarını təmizləyir — yalnız redaktə olunmuş mətn qalır.
- **Testlər**: `node --test tests/unit/*.test.mjs` — 30/30 pass.

## v3.5.2 — AI hesabat dili fix, məlumatların təmizlənməsi, reset SQL (2026-12-20)

- **AI hesabatı yalnız interfeys dilində**: `public/js/ai_writer.js`-də `languageDirective()`, `normalizeLangCode()`, `detectTextLang()` əlavə olundu. Admin AI hesabatı (`generateAppealsReport`), fərdi təhlil (`analyzeAppeal`) və sual-cavab (`answerAppealsQuestion`) indi: (1) sistem təlimatında məcburi dil qaydası alır, (2) nəticə hədəf dildən fərqli dildədirsə (`detectTextLang`), Gemini ilə avtomatik tərcümə edilib düzəldilir (qarışıq dil aradan qaldırılır).
- **AI statistikası lokalizə olundu**: `admin.js` → `buildAiStatsText()` artıq `admin.ai.stats.*` açarları ilə 4 dildə yazılır (əvvəl sabit azərbaycanca idi).
- **Yeni i18n açarları** (az/en/ru/tr): `admin.ai.stats.total|anonymous|last7|resolvedRate|avg|byStatus|byCategory` (7 açar × 4 dil).
- **`supabase/reset_data.sql`**: bütün istifadəçi məlumatlarını silən tək-tranzaksiyalı, idempotent SQL — `public.user_appeals`, `public.profiles`, Storage `appeals/*`, `attachments/*`, `_access/*`; `settings/app.json` qorunur; `auth.users` üçün şərhli (istəyə bağlı) `delete` sətri var. Cədvəl yoxdursa xəta vermir.
- **Storage təmizləndi**: Supabase `bdu-muraciet` bucket-indən bütün müraciət JSON-ları və əlavələr silindi (16 müraciət + 1 əlavə); `settings/app.json` saxlanıldı.
- **Testlər**: `tests/unit/ai_writer.test.mjs`-ə 2 test (dil aşkarlanması və `languageDirective`) — 30/30 pass.

> **v3.2.0** — Təmiz URL-lər (History API, `#` yoxdur: `/apply`, `/track`, `/account`), PIN izləməsi çıxarıldı (yalnız kod + e-poçt), admin paneldən «Ayarlar» bölməsi silindi, admin üçün 2 ilə qədər tarix/dövr filtri, anonim siyasəti (bəzi kateqoriyalarda yalnız adlı müraciət), cüt-siçrayışlı seqmentli dil seçicisi, düzəldilmiş addım göstəricisi (stepper), admin-də sürətli keş yüklənməsi və mailto ilə e-poçt göndərmə, `t is not a function` xətası düzəldildi.

Bakı Dövlət Universiteti üzrə **tələbə müraciətlərinin onlayn göndərilməsi, yönləndirilməsi və izlənməsi** platforması.

Layihə **statik saytdan** (Render Static Site) və **ayrıca AI köməkçi servisindən** (FastAPI, Render Web Service) ibarətdir.
Statik sayt **Supabase** ilə tam inteqrasiya olunub (publishable açar, supabase-js):
- **Supabase Auth** — qeydiyyat, giriş/çıxış, şifrə bərpası, sessiya (localStorage)
- **Supabase PostgreSQL** — `profiles` və `user_appeals` cədvəlləri, RLS siyasətləri
- **Supabase Storage** — `bdu-muraciet` bucket-i (müraciət JSON-ları, əlavələr, parametrlər)

Çatbot sorğuları `ai_backend/` servisinin `POST /check-ticket` endpoint-inə yönləndirilir.

**Yenilik (v3.1.0):**
- **4 dil** — Azərbaycanca · English · Русский · Türkçe (başlıqdakı seçicidən, `public/js/i18n/`)
- **Gecə / gündüz rejimi** — başlıqdakı ay/günəş düyməsi (`public/js/theme.js`)
- **Çatbot pəncərəsi** — sürüklənir, ölçüsü dəyişir, tam ekran açılır (`public/js/chat_position.js`)
- **İzləmə e-poçtla** — kod əvəzinə e-poçt yazın, müraciətlər siyahıda çıxır
- **Admin girişi** — istifadəçi adı `torrent`, şifrə `0618`
- **Admin filtrləri** — prioritet və son tarix üzrə filtr/sıralama, son tarixin redaktəsi
- **Cavabı e-poçtla göndərmə** — admin paneldən (SMTP tənzimlənibsə)

## v3.5.1 — AI hesabat düzəlişi, gizli Gemini açarı, admin URL marşrutu (2026-12-20)

- **Admin → AI hesabatı işləyir**: Gemini açarı artıq Supabase `settings/app.json` faylında (`gemini_api_key`) saxlanılır və yalnız yaddaşda (`store.js` → `resolveGeminiConfig()`) tutulur; bütün AI çağırışları (`generateAppealsReport`, `analyzeAppeal`, `answerAppealsQuestion`, `detectPriority`, `runWriterAction`, `testGeminiConnection`) çağırış zamanı həmin açarla birbaşa Gemini API-yə gedir (köhnə Cloudflare Worker proxy təhlükəsizlik filtri hesabatı bloklayırdı — artıq istifadə olunmur).
- **Açar heç yerdə görsənmir**: interfeysdə (admin panel daxil) API açarı sahəsi/banneri yoxdur, localStorage keşinə yazılmır, `getSettings()` nəticəsində qaytarılmır; `saveSettings()` mövcud açarı silmədən qoruyur.
- **Çatbot**: ilk salamlaşma mesajındaki «Mənbələr əsasında cavab» etiketi götürüldü (`noBadge`), qalan hər şey əvvəlki kimidir (mənbələr, kartlar, sürətli suallar).
- **Admin panel URL marşrutlaşdırması**: `#/dashboard`, `#/appeals`, `#/ai`, `#/appeals/<müraciət kodu>` — bölməyə keçəndə URL dəyişir, brauzerin «geri/irəli» düymələri işləyir, detal modali bağlananda hash bölmənin öz ünvanına qayıdır.
- **i18n**: 4 dildə `admin.ai.cfg.keyServer` mətni yeniləndi (açarın serverdə saxlanıldığı və interfeysdə göstərilmədiyi izah olunur).

## v3.5.0 — Hard-refresh 404, AI key server-side, admin drilldown, performans (2026-12-20)

- **Hard refresh 404 düzəldildi**: `render.yaml` SPA fallback `/**` → `/*` (Render sintaksisi), `public/apply|track|account/index.html`, `public/404.html`, `public/_redirects`, `public/.nojekyll` (`scripts/sync-spa.mjs` build zamanı yaradılır). İstənilən dərin URL refresh-də 200 qaytarır.
- **AI API açarı saytdan tam çıxarıldı**: `settings/app.json`-dan `gemini_api_key` silindi; `public/js/ai_writer.js` → `callAiGateway()` (server tərəfli Cloudflare Worker proxy `https://bdu-ai-proxy.kmmmdova06.workers.dev`); admin paneldəki açar sahəsi və "açar yoxdur" banneri çıxarıldı; açar yalnız server mühitində (`GEMINI_API_KEY` / Worker secret).
- **Prioritet AI tərəfindən avtomatik**: formadaki prioritet seçimi «Prioritet AI tərəfindən müəyyən edilir» qeydi ilə əvəz olundu; göndərilmədə `detectPriority()` ↔ gateway, nəticə `priority` + tarixçə qeydi ilə admin panelə gedir.
- **AI kateqoriya təklifi təmizləndi**: dublikatlar `Set` ilə çıxarılır, seçilmiş kateqoriya təklif edilmir, mətn dəyişəndə rədd edilmişlər sıfırlanır, bloklar (`.ai-suggest-box`, `.ai-tpl-box`, `.btn-mini`, `.ai-tpl-chip`) dizayna uyğun CSS aldı.
- **Admin KPI drilldown**: idarə lövhəsindəki bütün kartlar kliklənəndir (ümumi / yeni / baxılır-yönləndirildi / həll olundu / imtina / anonim / son 30 gün) → Müraciətlər bölməsinə uyğun filtr açılır; status filtrində «Baxılır / yönləndirildi» (`in_progress`) seçimi əlavə olundu.
- **Dövr filtrləri**: «Son 24 saat» (`sinceIso`) əlavə olundu, 2 ilə qədər aralıq saxlanılır; filtr paneli grid dizaynı + aktiv filtr çipləri (`.filter-chip`, bir kliklə silinir).
- **Ümumi AI hesabatı filtrləri**: əhatə (bütün / aktiv filtrlər) + dövr (24 saat…2 il) + status + kateqoriya + prioritet + növ + nümunə sayı (25/50/100) + canlı «seçilmiş N müraciət».
- **Performans**: `public/kb-lite.json` (yalnız 484 aktiv qeyd, 3.6 MB → 362 KB, `scripts/build-kb.mjs`), hero şəkilləri WebP (1100px 164 KB → 84 KB), başlıq loqosu 96px, Qoogle Fonts/Font Awesome `media=print onload` ilə bloklamır, Render `Cache-Control` başlıqları.
- **Ana səhifə & FAQ**: tez-tez verilən suallarda eyni anda yalnız bir sual açıq qalır (`initFaqAccordion`); səhifə izah mətnləri aydınlaşdırıldı.
- **Çatbot kartı**: «Müraciət yarat» kartı 4 dildə tərcümə olunur, kateqoriya/bölmə adları `constants.js`-dən götürülür, CSS ilə dizayna uyğunlaşdırıldı.
- **i18n**: 4 dildə 24 yeni açar (az/en/ru/tr), `admin.load.timeout` xətası aradan qaldırıldı.

## Saytın əsas imkanları

### 1. Ana səhifə (`#/`)
- Hero + sürətli keçidlər (sorğu göndər, statusu yoxla, AI köməkçi)
- **«Müraciət necə işləyir?»** — animasiyalı 4 mərhələli axın (Qeydiyyat → Baxılma → Yönləndirmə → Nəticə)
- Altında AI çatbot qeydi: *«Çətinlik çəkirsinizsə, süni intellekt (AI) çatbotumuzdan dəstək alın.»* + birbaşa çatbotu açan düymə
- Tez-tez verilən suallar, CTA bloku

### 2. Sorğu göndər (`#/apply`)
- **3 addımlıq sadə forma**: Məsələ → Əlaqə → Yoxlama
- **23 kateqoriya 6 qrupda** (`<optgroup>`): Təhsil və elm · Sənəd və karyera · Tələbə həyatı · Resurs və texnologiya · **Maliyyə və dəstək** · Rəy və müraciətlər
  - Yeni kateqoriyalar: **İmtahan və apellyasiya** · **Dərs cədvəli və davamiyyət** · **Akademik sənədlər və transkript** · **Təhsil haqqı və maliyyə** · **Təqaüd və sosial dəstək**
- Kateqoriya seçiləndə **avtomatik ilkin yönləndirmə** göstərilir
- «Əlavə məlumat (istəyə bağlı)» içində fakültə, təhsil səviyyəsi, prioritet və **cavabın son tarixi**
- **Müraciət növü seçimi** (radio kartları): «Adlı müraciət» / «Anonim müraciət» — həssas kateqoriyalarda (`Şikayət`, `Psixoloji yardım`) anonim tövsiyə olunur və «Anonim seç» düyməsi göstərilir
- Anonim seçimdə ad, soyad, e-poçt, telefon tələb olunmur
- Fayl əlavələri (PDF, PNG, JPG, DOCX, TXT; maks. 5 MB, 3 fayl)
- Qaralamanın avtomatik saxlanması (localStorage)
- Göndərildikdən sonra **unikal müraciət kodu** (`BDU-İL-XXXXXX`) və **6 rəqəmli PIN** (PIN yoxdur — izləmə yalnız kod və e-poçtla)

### 3. İzləmə (`#/track`)
- **İki üsul tabı**: «Kod ilə» · «E-poçt ilə»
- **E-poçtla axtarış** — adlı müraciətlərdə göstərilən e-poçtu yazın; həmin e-poçtla göndərilmiş müraciətlər siyahıda çıxır, klikləyib gedişatı görürsünüz (PIN tələb olunmur)
- Son tarix göstərilir (vaxtı keçmiş / bu gün / qalan gün sayı)
- **Bu cihazda saxlanan müraciətlər** siyahısı (kod/PIN localStorage-da; bir kliklə izləmə, silmə)
- Cari status, yönləndirilən bölmə, gedişat göstəricisi
- **«Prosesin təfərrüatı»** — 4 mərhələnin izahı, tamamlanma vəziyyəti və vaxtı
- Müraciətin məzmunu, tarixçə, əlavə fayllara imzalı link
- **«Müraciətin açarları»** bloku — kod və PIN aşağıda göstərilir (kopyalama düymələri ilə)
- Əlavə məlumat göndərmə imkanı

### 4. AI köməkçi (bütün səhifələrdə, sağ aşağıda)
- **Pəncərə**: başlıqdan tutub istənilən yerə sürükləmək, sağ aşağı küncdən ölçünü dəyişmək (böyütmək/kiçiltmək), **tam ekran** düyməsi — seçimlər `localStorage`-da yadda qalır
- **Sürətli suallar** zolağı: yana sürüşür (təkər/sürükləmə), **basılan sual siyahıdan itir**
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
- **Giriş qorunur**: istifadəçi adı **`torrent`**, şifrə **`0618`** (SHA-256 heşləri `admin.js`-də; sessiya `sessionStorage`-da; 5 səhv cəhddən sonra 60 san. kilid)
- Storage RLS siyasətləri tətbiq olunmayıbsa, panel yuxarıda **quraşdırma banneri** göstərir (SQL Editor keçidi ilə)
- **Sol sütun menyusu** (bütün ekranlarda solda; kiçik ekranda ikon rejimi): İdarə lövhəsi · Müraciətlər · Ayarlar
- **İdarə lövhəsi**: KPI-lar, son 14 gün qrafiki, status/kateqoriya/prioritet bölgüsü, son müraciətlər
- **Müraciətlər**: cədvəl, axtarış, filtrlər (**prioritet**, **son tarix**: vaxtı keçmiş / bu gün / 7 gün / tarixi olanlar / olmayanlar), **sıralama** (son tarix ən yaxın / ən uzaq daxil), səhifələmə, CSV ixrac, cədvəldə son tarix sütunu
- **Detal modalı**: tam məlumat, tarixçə, əlavələr, status/yönləndirmə dəyişmə, **son tarixin redaktəsi**, rəsmi cavab / daxili qeyd, silmə
- **Cavabı e-poçtla göndərmə**: «Rəsmi cavab» yazarkən «Cavabı müraciətçinin e-poçtuna da göndər» qutusu (yalnız e-poçtu olan adlı müraciətlərdə). Göndərmə AI servisinin `POST /send-reply` endpoint-i ilə SMTP üzərindən aparılır
- **Ayarlar**: AI servisinin ünvanı (yadda saxla + bağlantını yoxla), storage məlumatı, JSON/CSV ixrac

## v3.4.0 — Loqo, hero şəkli, admin panel və AI düzəlişləri (2026-12-19)

- **Çatbot loqosu**: robot maskotu (`public/img/chatbot-logo-*.png` — şəffaf fonlu 512/256/128/96) launcher düyməsində və çat başlığındaki avatar yerinə qoyuldu.
- **«Yerli baza» mətnləri silindi**: `chat.badge.*`, `chat.fromLocal`, `chat.errorAI`, `admin.settings.aiEmpty/aiUrlHint/aiUrlCleared` — 4 dildə (az/en/ru/tr) yenidən yazıldı.
- **Hero fonu**: BDU binasının şəkli (`bdu-building-480/720/1100/1600.jpg`) tünd pərdəli, tam responsiv fon kimi (`.hero--photo`, 4 breakpoint + gecə rejimi).
- **Admin panel**: keş TTL 5 dəq → 1 dəq; 20 san. avtomatik real-vaxt sinxronizasiya (tab görünəndə + focus); cavab sahəsi modal açılışında təmizlənir (əvvəlki mətni növbəti müraciətə keçmirdi); cədvəldə təkrarlanan kateqoriya sətri silindi.
- **Sıralama**: `sortAppeals()` etibarsız tarixlərə davamlı (NaN-safe) — «ən yeni» sıralaması düzgün işləyir.
- **AI limit**: AI Yazı Köməkçisi nəticəni sahə həddinə (120/4000/5000) söz sərhədində kəsir, xəta əvəzinə xəbərdarlıq göstərir.
- **Gemini açarı**: `config.js` env-dən oxuma çıxarıldı — açar yalnız admin paneldən (Supabase `settings/app.json`).
- **İzləmə**: «Kodu itirdiniz?» düyməsi e-poçt tabına keçid; e-poçt axtarışı telefon nömrəsini də qəbul edir.

## v3.3.1 — Sabitlik və AI düzəlişləri (2026-12-19)

- **Saytın çökməsi (Not Found / boş səhifə) düzəldildi**: `public/js/app.js` faylında pozulmuş `renderAiTemplates()` bloku (artıq `tplBox` kodu) və `tplBtn` emalındakı təyin olunmamış `desc` dəyişəni təmizləndi — modul yüklənirdi, amma bütün tətbiq (`init()`) işə düşmürdü, nəticədə dil seçicisi, forma və naviqasiya işləmirdi.
- **AI Yazı Köməkçisi modalı düzəldildi**: `public/js/writer_ui.js` → `renderExtra()` `instructionField` yerinə mövcud olan `instrField` istifadə edir (əvvəl `undefined.hidden` xətası verirdi və modal açılmırdı).
- **AI ilə avtomatik prioritet**: yeni `detectPriority()` / `buildPriorityPrompt()` / `normalizePriority()` (`public/js/ai_writer.js`). Müraciət göndərilərkən Gemini (schema: `normal|high|critical`) prioriteti özü müəyyənləşdirir; tarixçəyə «Prioritet AI tərəfindən təyin edildi» qeydi yazılır. API açarı yoxdursa/çağırış alınmazsa istifadəçinin seçdiyi prioritet qalır (səssiz fallback).
- **Render marşrutları**: `render.yaml` → `source: /**` → `destination: /index.html` (SPA fallback). Əvvəl yalnız `/apply`, `/track`, `/account` rewrite olunurdu, `/apply/` və digər yollar **404 Not Found** verirdi. Render mövcud faylı olan yolları rewrite etmir (`/js/*`, `/css/*`, `/kb.json`, `/admin.html` birbaşa verilir).
- **Mütləq asset yolları**: `index.html` → `/js/ai_engine.js`, `ai_engine.js` → `fetch('/kb.json')` (nisbi yollar `/apply` kimi dərin URL-lərdə 404 verirdi).
- **QA testi**: `tests/qa/smoke.mjs` izləmə e-poçt validasiya addımı əvvəl e-poçt tabına keçir (əvvəl gizli sahəni doldurmağa çalışırdı).

## AI Yazı Köməkçisi və Admin AI (v3.3.0)

- **AI Yazı Köməkçisi** — formanın «Mövzu» və «Məsələnin izahı» sahələrinin yanındakı **«AI ilə redaktə»** düyməsi ilə açılır (admin-in rəsmi cavab sahəsində də var).
  - 7 əməliyyat: qrammatika, qısaltma, genişləndirmə, rəsmi üslub, xülasə, tərcümə (14 dil), fərdi istək.
  - Nəticə ayrıca pəncərədə ilkin mətnlə yanaşı göstərilir, söz-söz fərqlər işarələnir.
  - «Mətni tətbiq et» bir kliklə tətbiq edir; ilkin mətn təsdiq olmadan dəyişmir.
- **İzləmə**: tab sırası dəyişdirildi — əvvəlcə **E-poçt ilə**, sonra **Kod ilə**.
- **Admin → AI köməkçi**: ümumi AI hesabatı (mövzular, təcili, tövsiyələr), müraciətlər üzrə sual-cavab, fərdi müraciətin AI təhlili (xülasə, prioritet təklifi, cavab layihəsi — «Cavaba köçür» / «Prioriteti tətbiq et»), Gemini açarı və model ayarları (`settings/app.json`: `gemini_api_key`, `gemini_model`).
- **Gemini inteqrasiyası**: `public/js/ai_writer.js` (API çağırışı, JSON sxemləri, diff) + `public/js/writer_ui.js` (modal interfeys). Brauzerdən birbaşa Gemini API-yə çağırış (`x-goog-api-key`), model: `gemini-3.5-flash-lite` (ehtiyat: `gemini-flash-lite-latest`).
- Açar Supabase `settings/app.json` faylında saxlanılır (Admin → AI köməkçi → AI ayarları bölməsindən dəyişdirilir).

## Texnologiyalar
- Təmiz HTML + CSS + JavaScript (ES modulları), build: `node scripts/build-env.mjs` (env → `public/js/env.js`)
- Font Awesome 6 (CDN), Inter font (CDN), **supabase-js 2.x** (lokal `public/vendor/supabase.js`)
- Supabase Auth + PostgREST (`profiles`, `user_appeals`) + Storage (`bdu-muraciet` bucket) — **publishable açar** ilə
- AI servisi: FastAPI + scikit-learn (TF-IDF cosine similarity), `ai_backend/BDU_bilik_bazasi.jsonl` (488 aktiv qeyd)
- i18n: `public/js/i18n/` (az, en, ru, tr lüğətləri + `index.js`)
- Tema: `public/js/theme.js` + CSS `[data-theme="dark"]` dəyişənləri
- Test: `node:test` (unit), Playwright (`tests/qa/smoke.mjs` — QA smoke, `tests/e2e/run.mjs`)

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
    ├── theme.js        # Gecə / gündüz rejimi
    ├── chat_position.js# Çatbot: sürükləmə, ölçü, tam ekran
    ├── i18n/           # az.js, en.js, ru.js, tr.js, index.js (t, setLang, applyTranslations)
    ├── app.js          # İctimai tətbiq
    └── admin.js        # İdarəetmə paneli (giriş: torrent / 0618)
ai_backend/
├── app.py              # FastAPI: GET /, GET /email-status, POST /check-ticket, POST /send-reply
├── requirements.txt    # fastapi, uvicorn, scikit-learn, pydantic
└── BDU_bilik_bazasi.jsonl
supabase/schema.sql     # PostgreSQL sxemi: profiles, user_appeals, RLS, Storage siyasətləri
scripts/build-env.mjs   # Render build: env → public/js/env.js
public/vendor/supabase.js # supabase-js 2.x UMD (lokal)
tests/unit/             # node --test (17 test)
tests/qa/smoke.mjs      # Playwright QA smoke (dil, tema, forma, izləmə, çatbot, admin)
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
Tarixçə qeydləri: `created`, `status`, `reply` (istifadəçi görür), `note` (daxili), `user_message`, `deadline`.
Müraciət sahələri: `due_date` (YYYY-MM-DD, istəyə bağlı son tarix), `anonymous`, `priority`, `direction` (kanonik bölmə adı), `faculty`, `study_level`.
Müraciətçinin e-poçt izləməsi: `email` sahəsi üzrə açıq (anonim olmayan) müraciətlər axtarılır.

## Deploy (Render.com)
1. Repo-nu Render-də **New → Blueprint** ilə birləşdirin — `render.yaml` iki servis yaradır:
   - `bdu-muraciet` — **Static Site**, publish: `public`
   - `bdu-ai-backend` — **Web Service**, rootDir: `ai_backend`, start: `uvicorn app:app --host 0.0.0.0 --port $PORT`
2. AI servisi qalxdıqdan sonra ünvanını (məs. `https://bdu-ai-backend.onrender.com`) **Admin → Ayarlar → AI köməkçi servisi** bölməsində yazıb yadda saxlayın və **Bağlantını yoxla** ilə təsdiqləyin.
   - **E-poçt (SMTP) üçün** Render → `bdu-ai-backend` → Environment bölməsində əlavə edin:
     `SMTP_HOST`, `SMTP_PORT` (587/465), `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`, (istəyə bağlı) `SMTP_FROM_NAME`, `SMTP_SSL=1` (465 üçün), `SMTP_STARTTLS=1` (587 üçün).
     Tənzimlənməyibsə `POST /send-reply` `{"ok": false, "not_configured": true}` qaytarır — maillə göndərmə düyməsi söndürülmüş görünür.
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
npm run test:qa     # Playwright QA smoke (dil, tema, forma, izləmə, çatbot pəncərəsi, admin girişi)
npm run test:e2e    # Playwright (mock AI servisi ilə)
```

## Təhlükəsizlik qeydləri
- Frontend-də **yalnız publishable (anon) açarı** istifadə olunur (`public/js/env.js` → `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`; Render → Environment Variables). `service_role` / `sb_secret_...` açarı frontend-ə yazılmır.
- `profiles` və `user_appeals` cədvəllərində **RLS aktivdir**: istifadəçi yalnız `auth.uid()`-ə uyğun sətri görür/dəyişir.
- Storage siyasətləri yalnız `bdu-muraciet` bucket-i ilə məhdudlaşır.
- Sessiya `localStorage`-da saxlanılır, çıxışda Supabase `signOut()` ilə təhlükəsiz bağlanır.
- İdarəetmə paneli (`/admin.html`) artıq **giriş ilə qorunur**: `torrent` / `0618` (yalnız SHA-256 heşləri saxlanılır, sessiya `sessionStorage`-dadır). Qeyd: bu, statik saytda müştəri tərəfli yoxlamadır — server tərəfli qorunma üçün Supabase Auth/sərhəd qatı əlavə oluna bilər.
- Bütün istifadəçi mətni DOM-a `escapeHtml` ilə yazılır; CSV ixracında formula injection bloklanır.
- AI servisində təhlükəsizlik filtri (`ignore previous`, `system prompt`, `drop table` və s.) var.
- PIN kodu heşlənmiş formada saxlanılır; anonim müraciətdə şəxsi məlumat toplanmır.

## Məlumat mənbələri
BDU rəsmi saytı (bsu.edu.az), BDU Elmi Kitabxanası, Elektron kitabxana (elibrary.bsu.edu.az), Azərbaycan Respublikası Prezidentinin rəsmi saytı (president.az), BDU-nun rəsmi kanalları.
