/**
 * BDU Müraciət Sistemi — domen sabitləri
 * Məlumat mənbələri: bsu.edu.az, Azərbaycan Respublikası Prezidentinin
 * rəsmi saytı (president.az), BDU-nun rəsmi kanalları.
 */

export const CONTACTS = {
  address: 'Akademik Zahid Xəlilov küçəsi 33, AZ1148, Bakı, Azərbaycan',
  addressShort: 'Z. Xəlilov küçəsi 33, Bakı',
  phone: '(+994 12) 537 04 81',
  phoneAlt: '(+994 12) 539 08 58',
  fax: '(+994 12) 598 33 76',
  email: 'info@bsu.edu.az',
  website: 'https://bsu.edu.az',
  elibrary: 'https://elibrary.bsu.edu.az',
  metro: '2-ci xətt, «Elmlər Akademiyası» metrostansiyası'
};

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

/** Müraciət formunda seçilə bilən fakültə / bölmə variantları */
export const FACULTY_OPTIONS = [
  ...FACULTIES,
  'SABAH Mərkəzi',
  'Digər / aid deyil'
];

export const INSTITUTES = [
  'Fizika problemləri Elmi-Tədqiqat İnstitutu',
  'Tətbiqi riyaziyyat Elmi-Tədqiqat İnstitutu',
  'Konfutsi İnstitutu'
];

export const LEADERSHIP = [
  'Rektor',
  'Prorektorlar',
  'Elmi Şura',
  'Dekanlar',
  'Elmi-Metodiki Şura',
  'Həmkarlar İttifaqı Komitəsi'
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

export const STUDENT_ORGS = [
  'Tələbə Gənclər Təşkilatı',
  'Tələbə Həmkarlar İttifaqı Komitəsi',
  'Tələbə Elmi Cəmiyyəti',
  'Gənc Alimlər Şurası',
  'BDU könüllüləri təşkilatı'
];

/**
 * Müraciət kateqoriyaları və hər kateqoriyanın yönləndirildiyi struktur bölmə.
 * Yönləndirmə qaydası bu sistemin iş qaydasıdır (avtomatik ilkin yönləndirmə).
 */
export const CATEGORIES = [
  {
    id: 'tedris',
    label: 'Təhsil və tədris məsələləri',
    unit: 'Tədrisin təşkili və idarə olunması Mərkəzi',
    hint: 'Dərs cədvəli, imtahanlar, qiymətləndirmə, akademik qeydlər, tədris prosesi'
  },
  {
    id: 'elm',
    label: 'Elmi fəaliyyət və tədqiqat',
    unit: 'Elmi fəaliyyətin təşkili və innovasiyalar Mərkəzi',
    hint: 'Elmi işlər, konfranslar, qrantlar, nəşrlər, tədqiqat layihələri'
  },
  {
    id: 'beynelxalq',
    label: 'Beynəlxalq əlaqələr və mübadilə',
    unit: 'Beynəlxalq əlaqələr şöbəsi',
    hint: 'Xarici universitetlərlə əməkdaşlıq, mübadilə proqramları, beynəlxalq layihələr'
  },
  {
    id: 'xarici-telebe',
    label: 'Xarici tələbələrlə bağlı məsələlər',
    unit: 'Xarici tələbələrlə iş şöbəsi',
    hint: 'Xarici tələbələrin qəbulu, qeydiyyatı, təhsili və yaşayışı ilə bağlı məsələlər'
  },
  {
    id: 'sened',
    label: 'Sənədlər, arayışlar və rəsmi müraciətlər',
    unit: 'Sənədlər və müraciətlərlə iş şöbəsi',
    hint: 'Arayış, sənədlərin verilməsi, qeydiyyatı və rəsmiləşdirilməsi'
  },
  {
    id: 'hr',
    label: 'İnsan resursları və əmək münasibətləri',
    unit: 'İnsan resursları şöbəsi',
    hint: 'İşə qəbul, əmək müqaviləsi, kadr məsələləri, məzuniyyət'
  },
  {
    id: 'keyfiyyet',
    label: 'Keyfiyyət təminatı və akkreditasiya',
    unit: 'Keyfiyyət Təminatı Mərkəzi',
    hint: 'Təhsilin keyfiyyəti, akkreditasiya, qiymətləndirmə meyarları'
  },
  {
    id: 'karyera',
    label: 'Karyera, məzunlarla iş və məşğulluq',
    unit: 'Karyera və məzunlarla iş Mərkəzi',
    hint: 'İş elanları, təcrübə proqramları, karyera xidmətləri, məzun əlaqələri'
  },
  {
    id: 'medeniyyet',
    label: 'Mədəniyyət və yaradıcılıq',
    unit: 'Mədəniyyət-yaradıcılıq Mərkəzi',
    hint: 'Tədbirlər, klublar, studiyalar və yaradıcılıq layihələri'
  },
  {
    id: 'idman',
    label: 'İdman və sağlamlıq',
    unit: 'İdman-sağlamlıq Mərkəzi',
    hint: 'İdman bölmələri, yarışlar, sağlamlıq proqramları'
  },
  {
    id: 'psixoloji',
    label: 'Psixoloji yardım',
    unit: 'Psixoloji yardım Sektoru',
    hint: 'Psixoloji dəstək və məsləhət xidməti'
  },
  {
    id: 'telebe-heyati',
    label: 'Tələbə həyatı, təşkilatlar və gənclər siyasəti',
    unit: 'Humanitar məsələlər və gənclər siyasəti şöbəsi',
    hint: 'Tələbə təşkilatları, tədbirlər, könüllülük, sosial məsələlər'
  },
  {
    id: 'kitabxana',
    label: 'Kitabxana və informasiya resursları',
    unit: 'Elmi Kitabxana',
    hint: 'Kitabxana xidmətləri, elektron resurslar, EBSCO, oxu zalları'
  },
  {
    id: 'it',
    label: 'İnformasiya texnologiyaları və texniki məsələlər',
    unit: 'İnformasiya Texnologiyaları Mərkəzi',
    hint: 'Portal, elektron xidmətlər, şəbəkə və avadanlıq problemləri'
  },
  {
    id: 'nesriyyat',
    label: 'Nəşriyyat və çap məsələləri',
    unit: 'BDU-nun Nəşr Evi',
    hint: 'Nəşrlər, dərsliklər, çap işləri'
  },
  {
    id: 'teklif',
    label: 'Təklif və rəylər',
    unit: 'İctimaiyyətlə əlaqələr və informasiya şöbəsi',
    hint: 'Təkliflər, rəylər, təşəbbüslər'
  },
  {
    id: 'sikayet',
    label: 'Şikayət',
    unit: 'Sənədlər və müraciətlərlə iş şöbəsi',
    hint: 'Hüquqların pozulması, davranış, rüsum və digər şikayətlər'
  },
  {
    id: 'diger',
    label: 'Digər',
    unit: 'BDU Rəhbərliyi',
    hint: 'Siyahıda olmayan digər məsələlər'
  }
];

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

export const URGENCIES = [
  { id: 'normal', label: 'Adi', hint: 'Ümumi qaydada baxılır' },
  { id: 'high', label: 'Vacib', hint: 'Qısa müddətdə diqqət tələb edir' },
  { id: 'critical', label: 'Təcili', hint: 'Dərhal müdaxilə tələb edir (təhlükəsizlik, hüquq pozuntusu və s.)' }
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

export const HISTORY_TYPE_LABELS = {
  created: 'Qeydiyyat',
  status: 'Status',
  routed: 'Yönləndirmə',
  reply: 'Cavab',
  note: 'Qeyd',
  user_message: 'Əlavə məlumat'
};
