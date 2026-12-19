"""BDU AI köməkçi servisi (FastAPI).

Endpoint-lər:
    GET  /              — servis sağlamlıq yoxlaması
    POST /check-ticket  — sorğunu BDU bilik bazası ilə müqayisə edir, mənbəli
                          cavab qaytarır və oxşar sorğuları aşkar edir.

İşə salma (Render): uvicorn app:app --host 0.0.0.0 --port $PORT
"""
from __future__ import annotations

import json
import os
import re
from pathlib import Path
from typing import Dict, List, Optional

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

BASE_DIR = Path(__file__).resolve().parent
KB_FILE = Path(os.environ.get("BDU_KB_FILE") or (BASE_DIR / "BDU_bilik_bazasi.jsonl"))

# Uyğunluq hədləri
KB_THRESHOLD = float(os.environ.get("BDU_KB_THRESHOLD", "0.15"))
DUPLICATE_THRESHOLD = float(os.environ.get("BDU_DUPLICATE_THRESHOLD", "0.25"))
MAX_TICKETS = 500

BAD_PATTERNS = [
    "ignore previous",
    "ignore all previous",
    "əvvəlki təlimatları unut",
    "system prompt",
    "drop table",
    "delete from",
]


def load_knowledge_base(path: Path) -> List[Dict]:
    """JSONL bilik bazasını oxuyur; yalnız aktiv (default_enabled) qeydləri saxlayır."""
    items: List[Dict] = []
    if not path.exists():
        return items
    with path.open("r", encoding="utf-8") as fh:
        for line in fh:
            line = line.strip()
            if not line:
                continue
            try:
                item = json.loads(line)
            except json.JSONDecodeError:
                continue
            if item.get("default_enabled", True):
                items.append(item)
    return items


def kb_text(item: Dict) -> str:
    parts = [
        str(item.get("title") or ""),
        str(item.get("question") or ""),
        str(item.get("keywords") or ""),
        str(item.get("answer") or ""),
    ]
    for key in ("aliases", "alternate_questions"):
        value = item.get(key)
        if isinstance(value, list):
            parts.extend(str(v) for v in value)
        elif value:
            parts.append(str(value))
    return " ".join(p for p in parts if p)


KB_ITEMS: List[Dict] = load_knowledge_base(KB_FILE)
_kb_texts = [kb_text(item) for item in KB_ITEMS]
if _kb_texts:
    kb_vectorizer = TfidfVectorizer()
    kb_matrix = kb_vectorizer.fit_transform(_kb_texts)
else:
    kb_vectorizer = None
    kb_matrix = None

TICKETS: List[Dict] = []

app = FastAPI(title="BDU AI Köməkçi API", version="2.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class TicketRequest(BaseModel):
    text: str


def _is_blocked(text: str) -> bool:
    lowered = text.lower()
    return any(p in lowered for p in BAD_PATTERNS)


def _find_answer(text: str) -> Dict:
    """Bilik bazasında ən yaxın qeydi tapır və mənbəli cavab qaytarır."""
    if kb_vectorizer is None or kb_matrix is None or not KB_ITEMS:
        return {
            "found": False,
            "confidence": 0.0,
            "answer": "Bilik bazası yüklənməyib.",
            "source_title": None,
            "source_url": None,
            "category": None,
            "source_note": None,
        }

    query_vec = kb_vectorizer.transform([text])
    sims = cosine_similarity(query_vec, kb_matrix).flatten()
    best_idx = int(sims.argmax())
    best_score = float(sims[best_idx])

    if best_score < KB_THRESHOLD:
        return {
            "found": False,
            "confidence": round(best_score, 2),
            "answer": "Bu barədə rəsmi bazada məlumat tapılmadı.",
            "source_title": None,
            "source_url": None,
            "category": None,
            "source_note": None,
        }

    item = KB_ITEMS[best_idx]
    note = item.get("source_note") or item.get("locator") or ""
    return {
        "found": True,
        "confidence": round(best_score, 2),
        "answer": str(item.get("answer") or "").strip(),
        "source_title": item.get("source_title") or item.get("title"),
        "source_url": item.get("source_url"),
        "category": item.get("category"),
        "source_note": note or None,
    }


def _check_duplicate(text: str) -> Dict:
    """Yaddaşdakı sorğularla oxşarlığı yoxlayır (eyni məsələ təkrar göndərilibmi)."""
    result = {
        "is_duplicate": False,
        "similarity_score": 0.0,
        "matched_ticket_id": None,
        "group_id": f"GRP-{len(TICKETS) + 1:03d}",
    }
    if not TICKETS:
        return result

    texts = [t["text"] for t in TICKETS] + [text]
    try:
        vectorizer = TfidfVectorizer()
        matrix = vectorizer.fit_transform(texts)
        sims = cosine_similarity(matrix[-1], matrix[:-1]).flatten()
    except ValueError:
        return result

    max_idx = int(sims.argmax())
    score = float(sims[max_idx])
    result["similarity_score"] = round(score, 2)
    if score >= DUPLICATE_THRESHOLD:
        result["is_duplicate"] = True
        result["matched_ticket_id"] = TICKETS[max_idx]["id"]
        result["group_id"] = TICKETS[max_idx]["group_id"]
    return result


@app.get("/")
def root() -> Dict:
    return {
        "status": "ok",
        "service": "bdu-ai-backend",
        "kb_count": len(KB_ITEMS),
        "tickets_count": len(TICKETS),
    }


@app.get("/health")
def health() -> Dict:
    return {"status": "ok", "kb_count": len(KB_ITEMS)}


@app.post("/check-ticket")
def check_ticket(req: TicketRequest) -> Dict:
    user_text = re.sub(r"\s+", " ", (req.text or "")).strip()
    if not user_text:
        return {"error": "Mətn boş ola bilməz."}

    if _is_blocked(user_text):
        return {
            "blocked": True,
            "reason": "Təhlükəsizlik filtri: şablon xarici və ya zərərli sorğu aşkarlandı.",
            "is_duplicate": False,
            "similarity_score": 0.0,
            "matched_ticket_id": None,
            "group_id": None,
            "message": "Sorğu təhlükəsizlik qaydalarına görə bloklandı.",
            "kb_answer": {
                "found": False,
                "confidence": 0.0,
                "answer": "Bu sorğu təhlükəsizlik qaydalarına görə bloklandı.",
                "source_title": None,
                "source_url": None,
                "category": None,
                "source_note": None,
            },
        }

    kb_response = _find_answer(user_text)
    dup = _check_duplicate(user_text)

    ticket = {
        "id": len(TICKETS) + 1,
        "text": user_text,
        "group_id": dup["group_id"],
    }
    TICKETS.append(ticket)
    if len(TICKETS) > MAX_TICKETS:
        del TICKETS[: len(TICKETS) - MAX_TICKETS]

    return {
        "ticket_id": ticket["id"],
        "is_duplicate": dup["is_duplicate"],
        "similarity_score": dup["similarity_score"],
        "matched_ticket_id": dup["matched_ticket_id"],
        "group_id": dup["group_id"],
        "message": (
            f"Bu sorğu #{dup['matched_ticket_id']} nömrəli sorğu ilə oxşardır."
            if dup["is_duplicate"]
            else "Yeni unikal sorğu kimi qeydə alındı."
        ),
        "kb_answer": kb_response,
    }
