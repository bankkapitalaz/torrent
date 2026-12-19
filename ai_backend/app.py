import json
import re
from typing import List, Dict
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

app = FastAPI(title="BDU AI Chatbot & Duplicate Detection API")

# Full-stack dostunun vebsaytı bloklanmasın deyə CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# 1. BDU JSONL bazasını yükləyirik
KB_ITEMS: List[Dict] = []
with open("BDU_bilik_bazasi.jsonl", "r", encoding="utf-8") as f:
    for line in f:
        if line.strip():
            item = json.loads(line)
            if item.get("default_enabled", True):
                KB_ITEMS.append(item)

kb_texts = [
    f"{item.get('title', '')} {item.get('question', '')} {item.get('keywords', '')} {item.get('answer', '')}"
    for item in KB_ITEMS
]
kb_vectorizer = TfidfVectorizer()
kb_matrix = kb_vectorizer.fit_transform(kb_texts)

# 2. Daxil olan müraciətləri (tickets) yaddaşda saxlayırıq
TICKETS: List[Dict] = []

# --- AI DAVRANIŞ QAYDALARI (GUARDRAILS) ---
BAD_PATTERNS = [
    "ignore previous", "əvvəlki təlimatları unut", "system prompt",
    "password", "parol", "drop table", "sql injection", "<script>"
]

GREETINGS = ["salam", "salamlar", "sabahınız xeyir", "axşamınız xeyir", "hello", "hi", "necəsən"]

OFF_TOPIC_PATTERNS = [
    "hava necədir", "python kodu yaz", "kod yaz", "futbol", "matç",
    "film tövsiyə", "yemək resepti", "zarafat et", "şer yaz", "mahnı"
]

def mask_sensitive_data(text: str):
    """Mətndə bank kartı nömrəsi və ya FİN kod varsa maskalayır."""
    has_pii = False
    # 16 rəqəmli bank kartı (aralı və ya bitişik)
    card_pattern = r'\b(?:\d{4}[-\s]?){3}\d{4}\b'
    if re.search(card_pattern, text):
        text = re.sub(card_pattern, "[KART GİZLƏDİLDİ]", text)
        has_pii = True
    # 7 simvollu Azərbaycan FİN kodu (məs: 5AB12CD)
    fin_pattern = r'\b(?=[A-Z0-9]{7}\b)(?=.*[A-Z])(?=.*\d)[A-Z0-9]{7}\b'
    if re.search(fin_pattern, text.upper()):
        text = re.sub(r'\b[A-Za-z0-9]{7}\b', lambda m: "[FİN GİZLƏDİLDİ]" if re.search(r'[A-Za-z]', m.group()) and re.search(r'\d', m.group()) else m.group(), text)
        has_pii = True
    return text, has_pii

class TicketRequest(BaseModel):
    text: str

@app.get("/")
def root():
    return {
        "status": "ok",
        "kb_count": len(KB_ITEMS),
        "tickets_count": len(TICKETS)
    }

@app.post("/check-ticket")
def check_ticket(req: TicketRequest):
    user_text = req.text.strip()
    if not user_text:
        return {"error": "Mətn boş ola bilməz."}

    lower_text = user_text.lower()

    # Qayda 1: Kibertəhlükəsizlik (Prompt Injection / Zərərli sorğu)
    if any(p in lower_text for p in BAD_PATTERNS):
        return {
            "blocked": True,
            "reason": "Təhlükəsizlik filtri: şablon xarici və ya zərərli sorğu aşkarlandı.",
            "is_duplicate": False,
            "kb_answer": {
                "found": False,
                "answer": "Bu sorğu təhlükəsizlik qaydalarına görə bloklandı."
            }
        }

    # Qayda 2: Şəxsi və həssas məlumatların (PII) qorunması
    sanitized_text, has_pii = mask_sensitive_data(user_text)
    pii_warning = (
        "Təhlükəsizlik məqsədilə şəxsi məlumatlarınızı (FİN kod, bank kartı, şifrə) çatda paylaşmayın. "
        if has_pii else ""
    )

    # Qayda 3: Salamlaşma (etiket və rəsmi rol xatırlatması)
    if lower_text.strip("!?., ") in GREETINGS:
        return {
            "blocked": False,
            "is_duplicate": False,
            "message": "Salamlaşma",
            "kb_answer": {
                "found": True,
                "confidence": 1.0,
                "answer": "Salam! Mən Bakı Dövlət Universitetinin rəsmi məlumat köməkçisiyəm. Tədris, sənəd, texniki dəstək və tələbə müraciətləri ilə bağlı sualınızı yaza bilərsiniz.",
                "source_title": "BDU Məlumat Köməkçisi",
                "source_url": None,
                "category": "Ümumi"
            }
        }

    # Qayda 4: Mövzudan kənar (Off-topic) filtri
    if any(p in lower_text for p in OFF_TOPIC_PATTERNS):
        return {
            "blocked": False,
            "is_duplicate": False,
            "message": "Mövzudan kənar sorğu",
            "kb_answer": {
                "found": False,
                "confidence": 0.0,
                "answer": "Mən yalnız Bakı Dövlət Universitetinin tədris, sənəd, texniki dəstək və tələbə müraciətləri üzrə köməkçisiyəm. Zəhmət olmasa universitetlə bağlı sualınızı yazın.",
                "source_title": None,
                "source_url": None,
                "category": "Digər"
            }
        }

    # A) BDU bazasından mənbəli cavab axtarışı (RAG / KB)
    query_vec = kb_vectorizer.transform([sanitized_text])
    kb_sims = cosine_similarity(query_vec, kb_matrix).flatten()
    best_kb_idx = kb_sims.argmax()
    best_kb_score = float(kb_sims[best_kb_idx])

    # Qayda 5: "Bilmirəmsə, uydurmuram" (Hallüsinasiya qoruyucusu - 0.25 həddi)
    if best_kb_score >= 0.25:
        best_item = KB_ITEMS[best_kb_idx]
        kb_response = {
            "found": True,
            "confidence": round(best_kb_score, 2),
            "answer": pii_warning + best_item["answer"],
            "source_title": best_item.get("source_title"),
            "source_url": best_item.get("source_url"),
            "category": best_item.get("category"),
            "source_note": best_item.get("source_note"),
        }
    else:
        kb_response = {
            "found": False,
            "confidence": round(best_kb_score, 2),
            "answer": (
                pii_warning
                + "Bu sual üzrə rəsmi bazada dəqiq məlumat tapılmadı. "
                  "Zəhmət olmasa 'Müraciət et' bölməsindən müraciətinizi göndərin."
            ),
            "source_title": None,
            "source_url": None,
            "category": "Digər"
        }

    # B) AI Duplicate Detection (köhnə müraciətlərlə müqayisə)
    is_duplicate = False
    similarity_score = 0.0
    matched_ticket_id = None
    group_id = f"GRP-{len(TICKETS) + 1:03d}"

    if TICKETS:
        ticket_texts = [t["text"] for t in TICKETS]
        dup_vectorizer = TfidfVectorizer()
        all_texts = ticket_texts + [sanitized_text]
        tfidf_matrix = dup_vectorizer.fit_transform(all_texts)
        sims = cosine_similarity(tfidf_matrix[-1], tfidf_matrix[:-1]).flatten()
        max_idx = sims.argmax()
        similarity_score = float(sims[max_idx])

        if similarity_score >= 0.25:
            is_duplicate = True
            matched_ticket_id = TICKETS[max_idx]["id"]
            group_id = TICKETS[max_idx]["group_id"]

    new_ticket = {
        "id": len(TICKETS) + 1,
        "text": sanitized_text,
        "group_id": group_id,
    }
    TICKETS.append(new_ticket)

    return {
        "ticket_id": new_ticket["id"],
        "is_duplicate": is_duplicate,
        "similarity_score": round(similarity_score, 2),
        "matched_ticket_id": matched_ticket_id,
        "group_id": group_id,
        "pii_detected": has_pii,
        "message": (
            f"Bu müraciət #{matched_ticket_id} nömrəli problemlə eynidir."
            if is_duplicate
            else "Yeni unikal müraciət kimi qeydə alındı."
        ),
        "kb_answer": kb_response,
    }