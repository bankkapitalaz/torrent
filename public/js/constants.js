/**
 * BDU Müraciət Sistemi — domen sabitləri
 * Məlumat mənbələri: bsu.edu.az, Azərbaycan Respublikası Prezidentinin
 * rəsmi saytı (president.az), BDU-nun rəsmi kanalları.
 */

/** BDU-nun 16 fakültəsi */
export const FACULTIES = [
  'Mexanika-riyaziyyat fakültəsi',
  'Tətbiqi riyaziyyat və kibernetika fakültəsi',
  'Biologiya fakültəsi',
  'Fizika fakültəsi',
  'Kimya fakültəsi',
  'Coğrafiya fakültəsi',
  'Geologiya fakültəsi',
  'Ekologiya və torpaqşünaslıq fakültəsi',
  'Tarix fakültəsi',
  'Filologiya fakültəsi',
  'Beynəlxalq münasibətlər və iqtisadiyyat fakültəsi',
  'Hüquq fakültəsi',
  'Jurnalistika fakültəsi',
  'Şərqşünaslıq fakültəsi',
  'Sosial elmlər və psixologiya fakültəsi',
  'İnformasiya və sənəd menecmenti fakültəsi'
];

/** Müraciət formasında seçilə bilən fakültə / bölmə variantları */
export const FACULTY_OPTIONS = [
  ...FACULTIES,
  'SABAH Mərkəzi',
  'Digər / aid deyil'
];

/** BDU-nun struktur bölmələri (mərkəzlər, şöbələr, sektorlar) */
export const UNITS = [
  { name: 'Tədrisin təşkili və idarə olunması Mərkəzi', kind: 'Mərkəz' },
  { name: 'Elmi fəaliyyətin təşkili və innovasiyalar Mərkəzi', kind: 'Mərkəz' },
  { name: 'Tədqiqat, İnkişaf və İnnovasiyalar üzrə Mükəmməllik Akademiyası', kind: 'Akademiya' },
  { name: 'İnformasiya Texnologiyaları Mərkəzi', kind: 'Mərkəz' },
  { name: 'Beynəlxalq əlaqələr şöbəsi', kind: 'Şöbə' },
  { name: 'Xarici tələbələrlə iş şöbəsi', kind: 'Şöbə' },
  { name: 'Sənədlər və müraciətlərlə iş şöbəsi', kind: 'Şöbə' },
  { name: 'İnsan resursları şöbəsi', kind: 'Şöbə' },
  { name: 'Keyfiyyət Təminatı Mərkəzi', kind: 'Mərkəz' },
  { name: 'Karyera və məzunlarla iş Mərkəzi', kind: 'Mərkəz' },
  { name: 'İctimaiyyətlə əlaqələr və informasiya şöbəsi', kind: 'Şöbə' },
  { name: 'Humanitar məsələlər və gənclər siyasəti şöbəsi', kind: 'Şöbə' },
  { name: 'Psixoloji yardım Sektoru', kind: 'Sektor' },
  { name: 'Mədəniyyət-yaradıcılıq Mərkəzi', kind: 'Mərkəz' },
  { name: 'İdman-sağlamlıq Mərkəzi', kind: 'Mərkəz' },
  { name: 'BDU-nun Nəşr Evi', kind: 'Nəşriyyat' }
];

/** Yönləndirmə üçün əlavə xidməti vahidlər */
export const EXTRA_DIRECTIONS = [
  'Elmi Kitabxana',
  'Tələbə Gənclər Təşkilatı',
  'BDU Rəhbərliyi'
];

/** Bütün mümkün yönləndirmə hədəfləri */
export const DIRECTIONS = [
  ...UNITS.map((u) => u.name),
  ...EXTRA_DIRECTIONS
];

/**
 * Müraciət kateqoriyalarının qrupları.
 * 18 kateqoriya 5 aydın qrupda birləşdirilib — seçim sadələşir.
 */
export const CATEGORY_GROUPS = [
  {
    id: 'tehsil',
    label: 'Təhsil və elm',
    hint: 'Tədris, imtahan, elmi fəaliyyət, beynəlxalq proqramlar',
    icon: 'fa-graduation-cap'
  },
  {
    id: 'sened',
    label: 'Sənəd və karyera',
    hint: 'Arayışlar, rəsmi sənədlər, kadr və karyera məsələləri',
    icon: 'fa-file-lines'
  },
  {
    id: 'telebe',
    label: 'Tələbə həyatı',
    hint: 'Təşkilatlar, tədbirlər, idman, mədəniyyət, psixoloji dəstək',
    icon: 'fa-people-group'
  },
  {
    id: 'resurs',
    label: 'Resurs və texnologiya',
    hint: 'Kitabxana, İT xidmətləri, nəşriyyat',
    icon: 'fa-laptop-code'
  },
  {
    id: 'rey',
    label: 'Rəy və müraciətlər',
    hint: 'Təklif, rəy, şikayət və digər məsələlər',
    icon: 'fa-comment-dots'
  }
];

/**
 * Müraciət kateqoriyaları və hər kateqoriyanın yönləndirildiyi struktur bölmə.
 * Yönləndirmə qaydası bu sistemin iş qaydasıdır (avtomatik ilkin yönləndirmə).
 */
export const CATEGORIES = [
  {
    id: 'tedris',
    group: 'tehsil',
    label: 'Təhsil və tədris məsələləri',
    unit: 'Tədrisin təşkili və idarə olunması Mərkəzi',
    hint: 'Dərs cədvəli, imtahanlar, qiymətləndirmə, akademik qeydlər'
  },
  {
    id: 'elm',
    group: 'tehsil',
    label: 'Elmi fəaliyyət və tədqiqat',
    unit: 'Elmi fəaliyyətin təşkili və innovasiyalar Mərkəzi',
    hint: 'Elmi işlər, konfranslar, qrantlar, nəşrlər'
  },
  {
    id: 'beynelxalq',
    group: 'tehsil',
    label: 'Beynəlxalq əlaqələr və mübadilə',
    unit: 'Beynəlxalq əlaqələr şöbəsi',
    hint: 'Xarici universitetlərlə əməkdaşlıq, mübadilə proqramları'
  },
  {
    id: 'xarici-telebe',
    group: 'tehsil',
    label: 'Xarici tələbələrlə bağlı məsələlər',
    unit: 'Xarici tələbələrlə iş şöbəsi',
    hint: 'Qəbul, qeydiyyat, təhsil və yaşayış məsələləri'
  },
  {
    id: 'keyfiyyet',
    group: 'tehsil',
    label: 'Keyfiyyət təminatı və akkreditasiya',
    unit: 'Keyfiyyət Təminatı Mərkəzi',
    hint: 'Təhsilin keyfiyyəti, akkreditasiya, qiymətləndirmə meyarları'
  },
  {
    id: 'sened',
    group: 'sened',
    label: 'Sənədlər, arayışlar və rəsmi müraciətlər',
    unit: 'Sənədlər və müraciətlərlə iş şöbəsi',
    hint: 'Arayış, sənədlərin verilməsi və rəsmiləşdirilməsi'
  },
  {
    id: 'hr',
    group: 'sened',
    label: 'İnsan resursları və əmək münasibətləri',
    unit: 'İnsan resursları şöbəsi',
    hint: 'İşə qəbul, əmək müqaviləsi, kadr məsələləri, məzuniyyət'
  },
  {
    id: 'karyera',
    group: 'sened',
    label: 'Karyera, məzunlarla iş və məşğulluq',
    unit: 'Karyera və məzunlarla iş Mərkəzi',
    hint: 'İş elanları, təcrübə proqramları, məzun əlaqələri'
  },
  {
    id: 'telebe-heyati',
    group: 'telebe',
    label: 'Tələbə həyatı və gənclər siyasəti',
    unit: 'Humanitar məsələlər və gənclər siyasəti şöbəsi',
    hint: 'Tələbə təşkilatları, tədbirlər, könüllülük, sosial məsələlər'
  },
  {
    id: 'medeniyyet',
    group: 'telebe',
    label: 'Mədəniyyət və yaradıcılıq',
    unit: 'Mədəniyyət-yaradıcılıq Mərkəzi',
    hint: 'Tədbirlər, klublar, studiyalar və yaradıcılıq layihələri'
  },
  {
    id: 'idman',
    group: 'telebe',
    label: 'İdman və sağlamlıq',
    unit: 'İdman-sağlamlıq Mərkəzi',
    hint: 'İdman bölmələri, yarışlar, sağlamlıq proqramları'
  },
  {
    id: 'psixoloji',
    group: 'telebe',
    label: 'Psixoloji yardım',
    unit: 'Psixoloji yardım Sektoru',
    hint: 'Psixoloji dəstək və məsləhət xidməti'
  },
  {
    id: 'kitabxana',
    group: 'resurs',
    label: 'Kitabxana və informasiya resursları',
    unit: 'Elmi Kitabxana',
    hint: 'Kitabxana xidmətləri, elektron resurslar, oxu zalları'
  },
  {
    id: 'it',
    group: 'resurs',
    label: 'İnformasiya texnologiyaları və texniki məsələlər',
    unit: 'İnformasiya Texnologiyaları Mərkəzi',
    hint: 'Portal, elektron xidmətlər, şəbəkə və avadanlıq problemləri'
  },
  {
    id: 'nesriyyat',
    group: 'resurs',
    label: 'Nəşriyyat və çap məsələləri',
    unit: 'BDU-nun Nəşr Evi',
    hint: 'Nəşrlər, dərsliklər, çap işləri'
  },
  {
    id: 'teklif',
    group: 'rey',
    label: 'Təklif və rəylər',
    unit: 'İctimaiyyətlə əlaqələr və informasiya şöbəsi',
    hint: 'Təkliflər, rəylər, təşəbbüslər'
  },
  {
    id: 'sikayet',
    group: 'rey',
    label: 'Şikayət',
    unit: 'Sənədlər və müraciətlərlə iş şöbəsi',
    hint: 'Hüquqların pozulması, davranış, rüsum və digər şikayətlər'
  },
  {
    id: 'diger',
    group: 'rey',
    label: 'Digər',
    unit: 'BDU Rəhbərliyi',
    hint: 'Siyahıda olmayan digər məsələlər'
  }
];

/** Kateqoriya qrupunu qaytarır */
export function getCategoryGroup(groupId) {
  return CATEGORY_GROUPS.find((g) => g.id === groupId) || CATEGORY_GROUPS[CATEGORY_GROUPS.length - 1];
}

/** Qrup üzrə kateqoriyalar */
export function getCategoriesByGroup(groupId) {
  return CATEGORIES.filter((c) => c.group === groupId);
}

export const STUDY_LEVELS = [
  { id: 'bakalavr-1', label: 'Bakalavr — 1-ci kurs' },
  { id: 'bakalavr-2', label: 'Bakalavr — 2-ci kurs' },
  { id: 'bakalavr-3', label: 'Bakalavr — 3-cü kurs' },
  { id: 'bakalavr-4', label: 'Bakalavr — 4-cü kurs' },
  { id: 'magistr', label: 'Magistratura' },
  { id: 'doktorant', label: 'Doktorantura' },
  { id: 'emekdas', label: 'Müəllim / əməkdaş' },
  { id: 'diger', label: 'Digər (namizəd, valideyn və s.)' }
];

/** Müraciət prioritetləri */
export const PRIORITIES = [
  { id: 'normal', label: 'Adi', hint: 'Ümumi qaydada baxılır' },
  { id: 'high', label: 'Vacib', hint: 'Qısa müddətdə diqqət tələb edir' },
  { id: 'critical', label: 'Təcili', hint: 'Dərhal müdaxilə tələb edir' }
];

/** Müraciət statusları (iş axını) */
export const STATUSES = {
  new: {
    label: 'Yeni',
    cls: 'status-new',
    desc: 'Müraciət qeydə alınıb, baxılması gözlənilir.'
  },
  in_review: {
    label: 'Baxılır',
    cls: 'status-review',
    desc: 'Müraciət üzrə baxılma aparılır, məsul bölmə araşdırır.'
  },
  forwarded: {
    label: 'Yönləndirildi',
    cls: 'status-forwarded',
    desc: 'Müraciət məsuliyyət daşıyan struktur bölməyə yönləndirilib.'
  },
  resolved: {
    label: 'Həll olundu',
    cls: 'status-resolved',
    desc: 'Müraciət üzrə baxılma tamamlanıb, cavab verilib.'
  },
  rejected: {
    label: 'İmtina edildi',
    cls: 'status-rejected',
    desc: 'Müraciət əsassız və ya icra üçün uyğun olmadığı üçün imtina edilib.'
  }
};

export const STATUS_ORDER = ['new', 'in_review', 'forwarded', 'resolved', 'rejected'];

/** İzləmə səhifəsində göstərilən proses mərhələləri */
export const PROCESS_STAGES = [
  {
    status: 'new',
    step: '1',
    title: 'Qeydiyyat',
    detail: 'Müraciət sistemə düşür, unikal kod və PIN verilir. Bu mərhələdə məzmun yoxlanılır və kateqoriyaya uyğun ilkin yönləndirmə təyin olunur.'
  },
  {
    status: 'in_review',
    step: '2',
    title: 'Baxılma',
    detail: 'Məsul bölmə müraciəti araşdırır, lazım gələrsə əlavə məlumat istəyir. Siz «Əlavə məlumat göndər» sahəsi ilə cavab yaza bilərsiniz.'
  },
  {
    status: 'forwarded',
    step: '3',
    title: 'Yönləndirmə',
    detail: 'Müraciət məsələni həll edəcək konkret struktur bölməyə ötürülür. Yönləndirilən bölmə izləmə səhifəsində göstərilir.'
  },
  {
    status: 'resolved',
    step: '4',
    title: 'Nəticə',
    detail: 'Bölmənin rəsmi cavabı tarixçədə görünür. Cavab əsaslı sayılmasa, izləmə səhifəsindən yenidən yazıb müraciəti davam etdirə bilərsiniz.'
  }
];

export const HISTORY_TYPE_LABELS = {
  created: 'Qeydiyyat',
  status: 'Status',
  routed: 'Yönləndirmə',
  reply: 'Cavab',
  note: 'Qeyd',
  user_message: 'Əlavə məlumat'
};
