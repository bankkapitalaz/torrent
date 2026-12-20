-- ============================================================================
--  BDU Müraciət Sistemi — BÜTÜN İSTİFADƏÇİ MƏLUMATLARININ SİLİNMƏSİ
-- ============================================================================
--  Supabase Dashboard → SQL Editor açın və bu skripti bir dəfə işlədin:
--      https://supabase.com/dashboard/project/oiarsdlsfcrlanjfuwkh/sql/new
--
--  Nə silinir:
--    • public.user_appeals  — istifadəçi ↔ müraciət əlaqələri (bütün sətirlər)
--    • public.profiles      — istifadəçi profilləri (bütün sətirlər)
--    • storage.objects      — "bdu-muraciet" bucket-indəki bütün
--                             appeals/*, attachments/*, _access/* faylları
--                             (müraciət JSON-ları, əlavə fayllar)
--
--  Nə TOXUNULMUR:
--    • storage.objects → settings/app.json (sayt parametrləri — AI modeli)
--    • auth.users (hesablar) — AŞAĞIDAKI 4-cü addım ŞƏRHƏ ALINIBDIR;
--      hesabları da silmək istəsəniz həmin sətri şərhi qaldırın.
--    • Cədvəllər, siyasətlər (RLS), funksiyalar, trigger-lər — toxunulmur.
--
--  TƏHLÜKƏSİZLİK:
--    Skript idempotent-dir — istənilən sayda təkrar işlətmək olar.
--    Cədvəl hələ yaranmayıbsa (supabase/schema.sql işlədilməyibsə) xəta vermir,
--    sadəcə həmin addımı ötürür.
--    Bütün əməliyyat bir tranzaksiyadadır — ya tam silinir, ya heç nə dəyişmir.
-- ============================================================================

begin;

-- 1) İstifadəçi ↔ müraciət əlaqələri ------------------------------------------
do $$
begin
  if to_regclass('public.user_appeals') is not null then
    execute 'delete from public.user_appeals';
    raise notice 'user_appeals: bütün sətirlər silindi.';
  else
    raise notice 'user_appeals cədvəli yoxdur — bu addım ötürüldü.';
  end if;
end
$$;

-- 2) İstifadəçi profilləri ----------------------------------------------------
do $$
begin
  if to_regclass('public.profiles') is not null then
    execute 'delete from public.profiles';
    raise notice 'profiles: bütün sətirlər silindi.';
  else
    raise notice 'profiles cədvəli yoxdur — bu addım ötürüldü.';
  end if;
end
$$;

-- 3) Storage — müraciət JSON-ları, əlavələr, probe faylları -------------------
--    settings/app.json QORUNUR (sayt parametridir, istifadəçi məlumatı deyil).
do $$
begin
  if to_regclass('storage.objects') is not null then
    execute $q$
      delete from storage.objects
       where bucket_id = 'bdu-muraciet'
         and (name like 'appeals/%'
           or name like 'attachments/%'
           or name like '_access/%')
    $q$;
    raise notice 'storage.objects: bdu-muraciet bucket-indəki müraciət/əlavə faylları silindi.';
  else
    raise notice 'storage.objects cədvəli yoxdur — bu addım ötürüldü.';
  end if;
end
$$;

-- 4) (İSTƏYƏ BAĞLI) Supabase Auth hesabları ----------------------------------
--    Hesabları da silmək istəyirsinizsə, aşağıdakı sətrin əvvəlindəki "-- " işarəsini
--    silin. profil sətirləri əvvəl silindiyi üçün cascade problemi olmur.
--    DİQQƏT: bu əməliyyat geri qaytarılmır — bütün istifadəçi hesabları (e-poçt/şifrə)
--    Silinəcək.
--
-- delete from auth.users;

commit;

-- ============================================================================
--  5) YOXLAMA — nəticəni göstərir (0 olmalıdır)
-- ============================================================================
do $$
declare
  n_profiles  bigint := 0;
  n_appeals   bigint := 0;
  n_objects   bigint := 0;
begin
  if to_regclass('public.profiles') is not null then
    execute 'select count(*) from public.profiles' into n_profiles;
  end if;
  if to_regclass('public.user_appeals') is not null then
    execute 'select count(*) from public.user_appeals' into n_appeals;
  end if;
  if to_regclass('storage.objects') is not null then
    execute $q$select count(*) from storage.objects
                 where bucket_id = 'bdu-muraciet'
                   and (name like 'appeals/%'
                     or name like 'attachments/%'
                     or name like '_access/%')$q$ into n_objects;
  end if;
  raise notice 'YOXLAMA → profiles=%, user_appeals=%, storage (appeals/attachments)=%', n_profiles, n_appeals, n_objects;
end
$$;
