// BDU AI Mühərriki — 100% statik, sıfır gecikmə, API açarsız
const BAD_PATTERNS = [
  "ignore previous", "əvvəlki təlimatları unut", "system prompt",
  "password", "parol", "drop table", "sql injection", "<script>"
];

const GREETINGS = ["salam", "salamlar", "sabahınız xeyir", "axşamınız xeyir", "hello", "hi", "necəsən"];

const OFF_TOPIC_PATTERNS = [
  "hava necədir", "python kodu yaz", "kod yaz", "futbol", "matç",
  "film tövsiyə", "yemək resepti", "zarafat et", "şer yaz", "mahnı"
];

let KB_CACHE = null;

async function loadKB() {
  if (KB_CACHE) return KB_CACHE;
  const res = await fetch("kb.json");
  KB_CACHE = await res.json();
  return KB_CACHE;
}

// Mətni sözlərə bölür və kiçildir
function tokenize(text) {
  return (text || "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter(w => w.length > 1);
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
 * @param {Array<{id: any, text: string, group_id?: string}>} existingTickets - Köhnə müraciətlər (məs. Supabase-dən)
 */
window.BDU_AI_CHECK = async function (rawText, existingTickets = []) {
  const userText = (rawText || "").trim();
  if (!userText) return { error: "Mətn boş ola bilməz." };

  const lower = userText.toLowerCase();

  // 1. Kibertəhlükəsizlik filtri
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

  // 3. Salamlaşma
  const cleanGreeting = lower.replace(/[!?.,\s]+$/g, "").trim();
  if (GREETINGS.includes(cleanGreeting)) {
    return {
      blocked: false,
      is_duplicate: false,
      message: "Salamlaşma",
      kb_answer: {
        found: true,
        confidence: 1.0,
        answer: "Salam! Mən Bakı Dövlət Universitetinin rəsmi məlumat köməkçisiyəm. Tədris, sənəd, texniki dəstək və tələbə müraciətləri ilə bağlı sualınızı yaza bilərsiniz.",
        source_title: "BDU Məlumat Köməkçisi",
        source_url: null,
        category: "Ümumi"
      }
    };
  }

  // 4. Mövzudan kənar (Off-topic) filtri
  if (OFF_TOPIC_PATTERNS.some(p => lower.includes(p))) {
    return {
      blocked: false,
      is_duplicate: false,
      message: "Mövzudan kənar sorğu",
      kb_answer: {
        found: false,
        confidence: 0.0,
        answer: "Mən yalnız Bakı Dövlət Universitetinin tədris, sənəd, texniki dəstək və tələbə müraciətləri üzrə köməkçisiyəm. Zəhmət olmasa universitetlə bağlı sualınızı yazın.",
        source_title: null,
        source_url: null,
        category: "Digər"
      }
    };
  }

  // 5. BDU bilik bazasından mənbəli cavab (RAG)
  const kbItems = await loadKB();
  let bestItem = null;
  let bestScore = 0;

  for (const item of kbItems) {
    const combined = `${item.title || ""} ${item.question || ""} ${item.keywords || ""} ${item.answer || ""}`;
    const score = cosineSimilarity(sanitized, combined);
    if (score > bestScore) {
      bestScore = score;
      bestItem = item;
    }
  }

  const kb_answer = bestItem && bestScore >= 0.25
    ? {
        found: true,
        confidence: Number(bestScore.toFixed(2)),
        answer: piiWarning + bestItem.answer,
        source_title: bestItem.source_title || null,
        source_url: bestItem.source_url || null,
        category: bestItem.category || "Digər"
      }
    : {
        found: false,
        confidence: Number(bestScore.toFixed(2)),
        answer: piiWarning + "Mən yalnız Bakı Dövlət Universiteti (tədris, sənəd, texniki dəstək və tələbə müraciətləri) ilə bağlı suallara cavab verirəm. Kənar mövzular üzrə kömək edə bilmirəm.",
        source_title: null,
        source_url: null,
        category: "Digər"
      };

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
    kb_answer
  };
};