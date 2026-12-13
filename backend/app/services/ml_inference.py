import json
import math
import re
from collections import Counter
from pathlib import Path
from typing import Any
import numpy as np
from app.config import ML_ARTIFACTS_DIR

STOPWORDS = {
    "a", "about", "above", "after", "again", "against", "all", "am", "an", "and",
    "any", "are", "as", "at", "be", "because", "been", "before", "being", "below",
    "between", "both", "but", "by", "can", "could", "did", "do", "does", "doing",
    "down", "during", "each", "few", "for", "from", "further", "had", "has", "have",
    "having", "he", "her", "here", "hers", "herself", "him", "himself", "his", "how",
    "i", "if", "in", "into", "is", "it", "its", "itself", "just", "me", "more", "most",
    "my", "myself", "no", "nor", "not", "now", "of", "off", "on", "once", "only", "or",
    "other", "our", "ours", "ourselves", "out", "over", "own", "s", "same", "she",
    "should", "so", "some", "such", "t", "than", "that", "the", "their", "theirs",
    "them", "themselves", "then", "there", "these", "they", "this", "those", "through",
    "to", "too", "under", "until", "up", "very", "was", "we", "were", "what", "when",
    "where", "which", "while", "who", "whom", "why", "will", "with", "would", "you",
    "your", "yours", "yourself", "yourselves", "state", "city", "company", "name",
}


class ResumeMLModel:
    def __init__(self, artifacts_dir: Path = ML_ARTIFACTS_DIR):
        self.artifacts_dir = Path(artifacts_dir)
        self.loaded = False
        self.W = None
        self.b = None
        self.idf = None
        self.category_centroids = None
        self.classes: list[str] = []
        self.vocab: dict[str, int] = {}
        self.category_keywords: dict[str, list[str]] = {}
        self.metrics_summary: dict[str, Any] = {}
        self._load()

    def _load(self):
        npz_path = self.artifacts_dir / "resume_classifier_model.npz"
        meta_path = self.artifacts_dir / "resume_classifier_meta.json"
        if not npz_path.exists() or not meta_path.exists():
            return
        data = np.load(npz_path)
        self.W = data["W"]
        self.b = data["b"]
        self.idf = data["idf"]
        self.category_centroids = data["category_centroids"]
        with open(meta_path, "r", encoding="utf-8") as f:
            meta = json.load(f)
        self.classes = meta["classes"]
        self.vocab = meta["vocab"]
        self.category_keywords = meta.get("category_keywords", {})
        self.metrics_summary = meta.get("metrics_summary", {})
        self.loaded = True

    @staticmethod
    def tokenize(text: str) -> list[str]:
        if not text:
            return []
        text = text.lower()
        text = re.sub(r"[^a-z0-9+#.\s]", " ", text)
        tokens = [t.strip(".") for t in text.split() if len(t.strip(".")) >= 2]
        tokens = [t for t in tokens if t not in STOPWORDS and not t.isdigit()]
        bigrams = [f"{tokens[i]}_{tokens[i+1]}" for i in range(len(tokens) - 1)]
        return tokens + bigrams

    def vectorize(self, text: str) -> np.ndarray:
        if not self.loaded:
            return np.zeros(1, dtype=np.float32)
        tokens = self.tokenize(text)
        vec = np.zeros(len(self.vocab), dtype=np.float32)
        counts = Counter(t for t in tokens if t in self.vocab)
        for tok, cnt in counts.items():
            idx = self.vocab[tok]
            vec[idx] = (1.0 + math.log(cnt)) * self.idf[idx]
        norm = np.linalg.norm(vec)
        if norm > 0:
            vec /= norm
        return vec

    def predict_category(self, cv_text: str) -> dict[str, Any]:
        if not self.loaded or not cv_text.strip():
            return {
                "predicted_category": "INFORMATION-TECHNOLOGY",
                "confidence": 0.0,
                "top_categories": [],
            }
        vec = self.vectorize(cv_text)
        logits = vec @ self.W + self.b
        shifted = logits - np.max(logits)
        probs = np.exp(shifted) / np.sum(np.exp(shifted))
        top_idx = np.argsort(probs)[-3:][::-1]
        top_cats = [
            {"category": self.classes[int(i)], "confidence": round(float(probs[int(i)]) * 100, 1)}
            for i in top_idx
        ]
        return {
            "predicted_category": top_cats[0]["category"],
            "confidence": top_cats[0]["confidence"],
            "top_categories": top_cats,
        }

    def semantic_job_similarity(self, cv_text: str, job_text: str) -> float:
        if not self.loaded or not cv_text.strip() or not job_text.strip():
            return 0.0
        v_cv = self.vectorize(cv_text)
        v_job = self.vectorize(job_text)
        cos = float(np.dot(v_cv, v_job))
        # Scale cosine similarity in sparse TF-IDF space to an intuitive 0..100 semantic match score
        scaled = min(100.0, max(0.0, cos * 220.0))
        return round(scaled, 1)


ml_model = ResumeMLModel()
