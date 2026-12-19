import json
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
            # Yalnız default_enabled: true olanları (arxiv olmayanları) aktiv saxlayırıq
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

class TicketRequest(BaseModel):
    text: str

@app.get("/")
def root():
    return {"status": "ok", "kb_count": len(KB_ITEMS), "tickets_count": len(TICKETS)}

@app.post("/check-ticket")
def check_ticket(req: TicketRequest):
    user_text = req.text.strip()
    if not user_text:
        return {"error": "Mətn boş ola bilməz."}

    # Kibertəhlükəsizlik filtri bura gəlir 
    BAD_PATTERNS = ["ignore previous", "əvvəlki təlimatları unut", "system prompt", "password", "parol", "drop table"]
    lower_text = user_text.lower()
    if any(p in lower_text for p in BAD_PATTERNS):
        return {
            "blocked": True,
            "reason": "Təhlükəsizlik filtri: şablon xarici və ya zərərli sorğu aşkarlandı.",
            "is_duplicate": False,
            "kb_answer": {"found": False, "answer": "Bu sorğu təhlükəsizlik qaydalarına görə bloklandı."}
        }

    # A) BDU bazasından mənbəli cavab axtarışı (RAG / KB)
    query_vec = kb_vectorizer.transform([user_text])
    kb_sims = cosine_similarity(query_vec, kb_matrix).flatten()
    best_kb_idx = kb_sims.argmax()
    best_kb_score = float(kb_sims[best_kb_idx])

    if best_kb_score >= 0.15:
        best_item = KB_ITEMS[best_kb_idx]
        kb_response = {
            "found": True,
            "confidence": round(best_kb_score, 2),
            "answer": best_item["answer"],
            "source_title": best_item.get("source_title"),
            "source_url": best_item.get("source_url"),
            "category": best_item.get("category"),
            "source_note": best_item.get("source_note"),
        }
    else:
        kb_response = {
            "found": False,
            "confidence": round(best_kb_score, 2),
            "answer": "Bu barədə rəsmi bazada məlumat tapılmadı.",
            "source_title": None,
            "source_url": None,
        }

    # B) AI Duplicate Detection (köhnə müraciətlərlə müqayisə)
    is_duplicate = False
    similarity_score = 0.0
    matched_ticket_id = None
    group_id = f"GRP-{len(TICKETS) + 1:03d}"

    if TICKETS:
        ticket_texts = [t["text"] for t in TICKETS]
        dup_vectorizer = TfidfVectorizer()
        all_texts = ticket_texts + [user_text]
        tfidf_matrix = dup_vectorizer.fit_transform(all_texts)
        sims = cosine_similarity(tfidf_matrix[-1], tfidf_matrix[:-1]).flatten()
        max_idx = sims.argmax()
        similarity_score = float(sims[max_idx])

        # 0.50-dən yuxarı oxşardırsa duplikat sayırıq (demo üçün ideal hədd)
        if similarity_score >= 0.25:
            is_duplicate = True
            matched_ticket_id = TICKETS[max_idx]["id"]
            group_id = TICKETS[max_idx]["group_id"]

    new_ticket = {
        "id": len(TICKETS) + 1,
        "text": user_text,
        "group_id": group_id,
    }
    TICKETS.append(new_ticket)

    return {
        "ticket_id": new_ticket["id"],
        "is_duplicate": is_duplicate,
        "similarity_score": round(similarity_score, 2),
        "matched_ticket_id": matched_ticket_id,
        "group_id": group_id,
        "message": (
            f"Bu müraciət #{matched_ticket_id} nömrəli problemlə eynidir."
            if is_duplicate
            else "Yeni unikal müraciət kimi qeydə alındı."
        ),
        "kb_answer": kb_response,
    }