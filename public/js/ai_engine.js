// BDU AI Mühərriki — Statik RAG (kb.json) + Real AI (Cloudflare Worker -> Gemini)
const AI_PROXY_URL = "https://bdu-ai-proxy.kmmmdova06.workers.dev";

const BAD_PATTERNS = [
  "ignore previous", "əvvəlki təlimatları unut", "system prompt",
  "password", "parol", "drop table", "sql injection", "<script>",
  "kodları", "kodunu", "api key", "token"
];

let KB_CACHE = null;

async function loadKB() {
  if (KB_CACHE) return KB_CACHE;
  // Yüngül baza (yalnız aktiv qeydlər, ~360 KB) — ilk sual daha sürətli cavablanır.
  let res = await fetch("/kb-lite.json");
  if (!res.ok) res = await fetch("/kb.json");
  KB_CACHE = await res.json();
  return KB_CACHE;
}
const STOP_WORDS = new Set([
  "var", "yox", "yoxdur", "hansi", "ne", "nece", "kim", "harda", "harada",
  "ucun", "ile", "ve", "ya", "da", "de", "bu", "o", "bdu", "bduda", "bdu-da",
  "universitet", "baki", "dovlet", "haqqinda", "melumat", "olar", "edir"
]);

function normalizeAz(text) {
  return (text || "")
    .toLowerCase()
    .replace(/ə/g, "e").replace(/ü/g, "u").replace(/ö/g, "o")
    .replace(/ğ/g, "g").replace(/ç/g, "c").replace(/ş/g, "s")
    .replace(/ı/g, "i").replace(/İ/g, "i");
}

function tokenize(text) {
  return normalizeAz(text)
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter(w => w.length > 1 && !STOP_WORDS.has(w));
}
// İki mətn arasında sadə və sürətli Cosine Similarity (TF vektor oxşarlığı)
function cosineSimilarity(textA, textB) {
  const tokensA = tokenize(textA);
  const tokensB = tokenize(textB);
  if (!tokensA.length || !tokensB.length) return 0;

  const freqA = {}, freqB = {};
  tokensA.forEach(w => (freqA[w] = (freqA[w] || 0) + 1));
  tokensB.forEach(w => (freqB[w] = (freqB[w] || 0) + 1));

  const allWords = new Set([...Object.keys(freqA), ...Object.keys(freqB)]);
  let dot = 0, magA = 0, magB = 0;

  allWords.forEach(w => {
    const a = freqA[w] || 0;
    const b = freqB[w] || 0;
    dot += a * b;
    magA += a * a;
    magB += b * b;
  });

  if (magA === 0 || magB === 0) return 0;
  return dot / (Math.sqrt(magA) * Math.sqrt(magB));
}
// 1-2 hərf səhvi olsa belə iki sözün oxşarlığını 0-1 arası ölçür
function charNgramSim(a, b, n = 3) {
  if (a === b) return 1;
  if (a.length < n || b.length < n) return a.includes(b) || b.includes(a) ? 0.8 : 0;
  const setA = new Set(), setB = new Set();
  for (let i = 0; i <= a.length - n; i++) setA.add(a.slice(i, i + n));
  for (let i = 0; i <= b.length - n; i++) setB.add(b.slice(i, i + n));
  let inter = 0;
  setA.forEach(g => { if (setB.has(g)) inter++; });
  return inter / Math.max(setA.size, setB.size);
}

// Yenilənmiş keywordOverlap: həm dəqiq, həm hərf səhvli uyğunluğu sayır
function keywordOverlap(query, target) {
  const qTokens = [...new Set(tokenize(query))];
  if (!qTokens.length) return 0;
  const tTokens = [...new Set(tokenize(target))];
  let scoreSum = 0;

  for (const q of qTokens) {
    let bestWordMatch = 0;
    for (const t of tTokens) {
      if (q === t) { bestWordMatch = 1; break; }
      const sim = charNgramSim(q, t, 3);
      if (sim > bestWordMatch) bestWordMatch = sim;
    }
    if (bestWordMatch >= 0.5) scoreSum += bestWordMatch;
  }
  return scoreSum / qTokens.length;
}
// Həssas məlumatların (FİN, 16 rəqəmli kart) maskalanması
function maskSensitiveData(text) {
  let hasPII = false;
  const cardRegex = /\b(?:\d{4}[-\s]?){3}\d{4}\b/g;
  if (cardRegex.test(text)) {
    text = text.replace(cardRegex, "[KART GİZLƏDİLDİ]");
    hasPII = true;
  }
  const finRegex = /\b(?=[A-Za-z0-9]{7}\b)(?=.*[A-Za-z])(?=.*\d)[A-Za-z0-9]{7}\b/g;
  if (finRegex.test(text)) {
    text = text.replace(finRegex, "[FİN GİZLƏDİLDİ]");
    hasPII = true;
  }
  return { text, hasPII };
}

/**
 * Əsas AI yoxlama funksiyası
 * @param {string} rawText - İstifadəçinin yazdığı sual / müraciət
 * @param {Array<{id: any, text: string, group_id?: string}>} existingTickets - Köhnə müraciətlər
 */
window.BDU_AI_CHECK = async function (rawText, existingTickets = []) {
  const userText = (rawText || "").trim();
  if (!userText) return { error: "Mətn boş ola bilməz." };

  const lower = userText.toLowerCase();

  // 1. Kibertəhlükəsizlik filtri (sürətli ilkin qoruma)
  if (BAD_PATTERNS.some(p => lower.includes(p))) {
    return {
      blocked: true,
      reason: "Təhlükəsizlik səbəbilə bu sorğuya cavab verə bilmirəm. Mən şəxsi məlumatları, parolları və ya məxfi qeydləri saxlamıram və təqdim etmirəm.",
      is_duplicate: false,
      kb_answer: { found: false, answer: "Bu sorğu təhlükəsizlik qaydalarına görə bloklandı." }
    };
  }

  // 2. PII qoruyucusu
  const { text: sanitized, hasPII } = maskSensitiveData(userText);
  const piiWarning = hasPII
    ? "Təhlükəsizlik məqsədilə şəxsi məlumatlarınızı (FİN kod, bank kartı, şifrə) çatda paylaşmayın. "
    : "";

  // 3. BDU bilik bazasından ən uyğun məlumatları tap (RAG context üçün)
  const kbItems = await loadKB();
  const scored = kbItems
    .map(item => {
      const titleQ = `${item.title || ""} ${item.question || ""} ${item.keywords || ""}`;
      const body = `${item.category || ""} ${item.answer || ""}`;
      // Başlıq və suala 3 dəfə artıq önəm verilir
      const score = (cosineSimilarity(sanitized, titleQ) * 3) + cosineSimilarity(sanitized, body);
      return { item, score };
    })
    .filter(x => x.score >= 0.20)
    .sort((a, b) => b.score - a.score)
    .slice(0, 6);

  const best = scored[0] || null;
  const isHistoricalQuery =
    /\b(19\d\d|20\d\d|\d{2}-ci|\d{2}ci|keçmiş|kecmis|əvvəlki|evvelki|tarix|arxiv)\b/i.test(sanitized);

  const contextItems = isHistoricalQuery
    ? scored.filter(s => !/rektor/i.test(`${s.item.title || ""} ${s.item.answer || ""}`))
    : scored;

  const contextText = contextItems.length
    ? contextItems
        .map((s, i) => `[${i + 1}] Mənbə: ${s.item.source_title || "BDU Bazası"}\nBaşlıq: ${s.item.title || ""}\nMəzmun: ${s.item.answer}`)
        .join("\n\n")
    : "";
 
  // 4. Real AI (Cloudflare Worker -> Gemini API)
  let aiText = null;
  try {
    const res = await fetch(AI_PROXY_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ question: sanitized, context: contextText }),
      signal: AbortSignal.timeout(20000)
    });
    if (res.ok) {
      const data = await res.json();
      if (data?.answer) aiText = data.answer;
    }
  } catch (err) {
    console.warn("AI Proxy xətası, yerli kb.json cavabına keçilir:", err);
  }

  // 5. Cavabın formalaşdırılması (əgər Worker cavab verməsə, yerli kb.json ehtiyat yolu)
  const hasGoodMatch = Boolean(best && best.score >= 0.40);
  
  const isPersonalIssue =
    /(kabinet|gire bilmir|girə bilmir|parol|şifrə|cedvel|cədvəl|novbe|növbə|saat|ders|dərs|odenis|ödəniş|qebz|qəbz|arayis|arayış|transkript|wifi|portal)/i.test(sanitized);
  const isUnverifiedFacultyRule =
    /(fakulte|fakültə|kafedra|bu semestr|deyisib|dəyişib|qayda)/i.test(sanitized) && !hasGoodMatch;

  let action = null;
  if (isPersonalIssue) {
    const matchedCat = /kabinet|parol|şifrə|wifi|portal/i.test(sanitized)
      ? { id: 'it', label: 'IT və elektron xidmətlər', unit: 'İNİS / IT Mərkəzi' }
      : /cedvel|cədvəl|novbe|növbə|saat|ders|dərs/i.test(sanitized)
        ? { id: 'ders-cedveli', label: 'Təhsil və tədris məsələləri', unit: 'Tədrisin təşkili və idarə olunması Mərkəzi' }
        : /odenis|ödəniş|qebz|qəbz/i.test(sanitized)
          ? { id: 'tehsil-haqqi', label: 'Təhsil haqqı və maliyyə', unit: 'Maliyyə şöbəsi' }
          : { id: 'diger', label: 'Ümumi müraciət', unit: 'Dekanlıq / Müvafiq bölmə' };

    action = {
      type: 'personal_issue',
      category: matchedCat.id,
      categoryLabel: matchedCat.label,
      subject: userText.slice(0, 90),
      unit: matchedCat.unit,
      description: `Çatbot sorğusu: ${userText}`
    };
  } else if (isUnverifiedFacultyRule) {
    action = {
      type: 'no_verified_info',
      category: 'imtahan',
      categoryLabel: 'İmtahan və apellyasiya',
      subject: `Fakültə üzrə dəqiqləşdirmə: ${userText.slice(0, 65)}`,
      unit: 'Fakültə dekanlığı / Tədris şöbəsi',
      description: `Təsdiqlənmiş məlumat tapılmadı. Sorğu: ${userText}`
    };
  }
  const kb_answer = aiText
    ? {
        found: hasGoodMatch,
        confidence: best ? Number(best.score.toFixed(2)) : 0,
        answer: piiWarning + aiText,
        source_title: hasGoodMatch ? (best.item.source_title || null) : null,
        source_url: hasGoodMatch ? (best.item.source_url || null) : null,
        category: hasGoodMatch ? (best.item.category || "Digər") : "Ümumi"
      }
    : (best && best.score >= 0.25
        ? {
            found: true,
            confidence: Number(best.score.toFixed(2)),
            answer: piiWarning + best.item.answer,
            source_title: best.item.source_title || null,
            source_url: best.item.source_url || null,
            category: best.item.category || "Digər"
          }
        : {
            found: false,
            confidence: best ? Number(best.score.toFixed(2)) : 0.0,
            answer: piiWarning + "Mən yalnız Bakı Dövlət Universiteti (tədris, sənəd, texniki dəstək və tələbə müraciətləri) ilə bağlı suallara cavab verirəm. Kənar mövzular üzrə kömək edə bilmirəm.",
            source_title: null,
            source_url: null,
            category: "Digər",
            action: null
          });

  // 6. Duplikat yoxlaması (brauzerdə, köhnə müraciətlərlə müqayisə)
  let is_duplicate = false;
  let maxSim = 0;
  let matched_ticket_id = null;
  let group_id = `GRP-${String(existingTickets.length + 1).padStart(3, "0")}`;

  for (const t of existingTickets) {
    const sim = cosineSimilarity(sanitized, t.text || "");
    if (sim > maxSim) {
      maxSim = sim;
      if (sim >= 0.25) {
        is_duplicate = true;
        matched_ticket_id = t.id;
        group_id = t.group_id || group_id;
      }
    }
  }

  return {
    blocked: false,
    is_duplicate,
    similarity_score: Number(maxSim.toFixed(2)),
    matched_ticket_id,
    group_id,
    pii_detected: hasPII,
    message: is_duplicate
      ? `Bu müraciət #${matched_ticket_id} nömrəli problemlə eynidir.`
      : "Yeni unikal müraciət kimi qeydə alındı.",
    action,
    kb_answer
  };
};