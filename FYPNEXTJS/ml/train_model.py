"""
ML Training Pipeline for Smart Resume Analyzer
Trains a TF-IDF + L2-Regularized Multinomial Logistic Regression classifier
and semantic category matcher on the uploaded Resume.csv dataset (2,484 resumes, 24 categories).
Pure NumPy + Pandas implementation so the trained model runs reliably anywhere without
version-mismatch issues.
"""

import json
import os
import re
import sys
import math
from collections import Counter
from datetime import datetime, timezone
import numpy as np
import pandas as pd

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
    "january", "february", "march", "april", "may", "june", "july", "august",
    "september", "october", "november", "december", "current", "present", "summary",
    "experience", "education", "skills", "work", "job", "using", "used", "new", "also",
    "including", "well", "within", "across", "various", "multiple", "per", "etc",
}


def clean_and_tokenize(text: str) -> list[str]:
    if not isinstance(text, str):
        return []
    text = text.lower()
    text = re.sub(r"[^a-z0-9+#.\s]", " ", text)
    tokens = [t.strip(".") for t in text.split() if len(t.strip(".")) >= 2]
    tokens = [t for t in tokens if t not in STOPWORDS and not t.isdigit()]
    # Add bigrams for strong domain phrases (e.g., "machine learning", "software engineering")
    bigrams = [f"{tokens[i]}_{tokens[i+1]}" for i in range(len(tokens) - 1)]
    return tokens + bigrams


def build_tfidf(docs_tokens: list[list[str]], max_features: int = 6000, min_df: int = 3):
    n_docs = len(docs_tokens)
    df_counts = Counter()
    for tokens in docs_tokens:
        for tok in set(tokens):
            df_counts[tok] += 1

    # Filter by min_df and max_df (85% of docs)
    max_df_count = int(0.85 * n_docs)
    vocab_items = [
        (tok, df)
        for tok, df in df_counts.items()
        if min_df <= df <= max_df_count
    ]
    # Keep top max_features by document frequency
    vocab_items.sort(key=lambda x: (-x[1], x[0]))
    vocab_items = vocab_items[:max_features]

    vocab = {tok: idx for idx, (tok, _) in enumerate(vocab_items)}
    idf = np.zeros(len(vocab), dtype=np.float32)
    for tok, df in vocab_items:
        idf[vocab[tok]] = math.log((1.0 + n_docs) / (1.0 + df)) + 1.0

    X = transform_tfidf(docs_tokens, vocab, idf)
    return vocab, idf, X


def transform_tfidf(docs_tokens: list[list[str]], vocab: dict[str, int], idf: np.ndarray) -> np.ndarray:
    n_docs = len(docs_tokens)
    n_feat = len(vocab)
    X = np.zeros((n_docs, n_feat), dtype=np.float32)
    for i, tokens in enumerate(docs_tokens):
        counts = Counter(t for t in tokens if t in vocab)
        if not counts:
            continue
        for tok, cnt in counts.items():
            idx = vocab[tok]
            X[i, idx] = (1.0 + math.log(cnt)) * idf[idx]
        norm = np.linalg.norm(X[i])
        if norm > 0:
            X[i] /= norm
    return X


def stratified_split(y: np.ndarray, test_ratio: float = 0.2, seed: int = 42):
    rng = np.random.default_rng(seed)
    train_idx, test_idx = [], []
    for cls in np.unique(y):
        idx = np.where(y == cls)[0]
        rng.shuffle(idx)
        n_test = max(1, int(len(idx) * test_ratio))
        test_idx.extend(idx[:n_test])
        train_idx.extend(idx[n_test:])
    rng.shuffle(train_idx)
    rng.shuffle(test_idx)
    return np.array(train_idx), np.array(test_idx)


def softmax(logits: np.ndarray) -> np.ndarray:
    shifted = logits - np.max(logits, axis=1, keepdims=True)
    exps = np.exp(shifted)
    return exps / np.sum(exps, axis=1, keepdims=True)


def train_multinomial_logreg(
    X_train: np.ndarray,
    y_train: np.ndarray,
    n_classes: int,
    lr: float = 2.5,
    reg: float = 1e-4,
    epochs: int = 350,
    batch_size: int = 256,
):
    n_samples, n_features = X_train.shape
    W = np.zeros((n_features, n_classes), dtype=np.float32)
    b = np.zeros(n_classes, dtype=np.float32)

    # Class weights for balanced learning across categories
    cls_counts = np.bincount(y_train, minlength=n_classes).astype(np.float32)
    cls_weights = n_samples / (n_classes * np.maximum(cls_counts, 1.0))

    Y_onehot = np.zeros((n_samples, n_classes), dtype=np.float32)
    Y_onehot[np.arange(n_samples), y_train] = 1.0
    sample_weights = cls_weights[y_train][:, None]

    # Momentum SGD
    vW = np.zeros_like(W)
    vb = np.zeros_like(b)
    momentum = 0.9
    rng = np.random.default_rng(42)

    for epoch in range(epochs):
        perm = rng.permutation(n_samples)
        cur_lr = lr * (0.992 ** epoch)
        for start in range(0, n_samples, batch_size):
            idx = perm[start : start + batch_size]
            Xb = X_train[idx]
            Yb = Y_onehot[idx]
            wb = sample_weights[idx]

            logits = Xb @ W + b
            probs = softmax(logits)
            diff = (probs - Yb) * wb / len(idx)

            gW = Xb.T @ diff + reg * W
            gb = np.sum(diff, axis=0)

            vW = momentum * vW - cur_lr * gW
            vb = momentum * vb - cur_lr * gb
            W += vW
            b += vb

    return W, b


def compute_metrics(y_true: np.ndarray, y_pred: np.ndarray, classes: list[str]):
    accuracy = float(np.mean(y_true == y_pred))
    per_class = {}
    f1s = []
    supports = []
    for i, cls in enumerate(classes):
        tp = int(np.sum((y_true == i) & (y_pred == i)))
        fp = int(np.sum((y_true != i) & (y_pred == i)))
        fn = int(np.sum((y_true == i) & (y_pred != i)))
        support = int(np.sum(y_true == i))
        prec = tp / (tp + fp) if (tp + fp) > 0 else 0.0
        rec = tp / (tp + fn) if (tp + fn) > 0 else 0.0
        f1 = (2 * prec * rec / (prec + rec)) if (prec + rec) > 0 else 0.0
        per_class[cls] = {
            "precision": round(prec, 4),
            "recall": round(rec, 4),
            "f1_score": round(f1, 4),
            "support": support,
        }
        f1s.append(f1)
        supports.append(support)

    macro_f1 = float(np.mean(f1s))
    weighted_f1 = float(np.average(f1s, weights=supports))
    return {
        "accuracy": round(accuracy, 4),
        "macro_f1": round(macro_f1, 4),
        "weighted_f1": round(weighted_f1, 4),
        "per_class": per_class,
    }


def train_and_save(csv_path: str, artifacts_dir: str):
    os.makedirs(artifacts_dir, exist_ok=True)
    print(f"[ML] Loading dataset from: {csv_path}")
    df = pd.read_csv(csv_path)
    df = df.dropna(subset=["Resume_str", "Category"]).reset_index(drop=True)
    print(f"[ML] Loaded {len(df)} resumes across {df['Category'].nunique()} categories.")

    classes = sorted(df["Category"].unique().tolist())
    cls_to_idx = {c: i for i, c in enumerate(classes)}
    y = np.array([cls_to_idx[c] for c in df["Category"]], dtype=np.int32)

    print("[ML] Tokenizing resumes (unigrams + bigrams)...")
    docs_tokens = [clean_and_tokenize(txt) for txt in df["Resume_str"].tolist()]

    train_idx, test_idx = stratified_split(y, test_ratio=0.2, seed=42)
    train_tokens = [docs_tokens[i] for i in train_idx]
    test_tokens = [docs_tokens[i] for i in test_idx]
    y_train, y_test = y[train_idx], y[test_idx]

    print("[ML] Building TF-IDF vocabulary on training split...")
    vocab, idf, X_train = build_tfidf(train_tokens, max_features=6000, min_df=3)
    X_test = transform_tfidf(test_tokens, vocab, idf)
    print(f"[ML] Feature matrix shape: train={X_train.shape}, test={X_test.shape}")

    print("[ML] Training L2-regularized Multinomial Logistic Regression...")
    W, b = train_multinomial_logreg(X_train, y_train, len(classes), lr=2.8, reg=8e-5, epochs=320)

    test_probs = softmax(X_test @ W + b)
    y_pred = np.argmax(test_probs, axis=1)
    top3_acc = float(np.mean([y_test[i] in np.argsort(test_probs[i])[-3:] for i in range(len(y_test))]))
    metrics = compute_metrics(y_test, y_pred, classes)
    metrics["top3_accuracy"] = round(top3_acc, 4)
    metrics["train_samples"] = int(len(train_idx))
    metrics["test_samples"] = int(len(test_idx))
    metrics["total_samples"] = int(len(df))
    metrics["num_classes"] = len(classes)
    metrics["vocab_size"] = len(vocab)
    metrics["trained_at"] = datetime.now(timezone.utc).isoformat()

    print(f"[ML] Validation Accuracy: {metrics['accuracy']*100:.2f}% | Top-3 Accuracy: {metrics['top3_accuracy']*100:.2f}% | Macro F1: {metrics['macro_f1']*100:.2f}%")

    # Compute category centroids & top discriminative keywords per category for explainable CV analysis
    inv_vocab = {idx: tok for tok, idx in vocab.items()}
    category_centroids = np.zeros((len(classes), len(vocab)), dtype=np.float32)
    category_keywords = {}
    for c_idx, cls in enumerate(classes):
        cls_vecs = X_train[y_train == c_idx]
        centroid = np.mean(cls_vecs, axis=0)
        norm = np.linalg.norm(centroid)
        if norm > 0:
            centroid /= norm
        category_centroids[c_idx] = centroid
        top_feat_idx = np.argsort(W[:, c_idx])[-20:][::-1]
        category_keywords[cls] = [inv_vocab[int(i)].replace("_", " ") for i in top_feat_idx]

    # Save binary weights & vectors
    npz_path = os.path.join(artifacts_dir, "resume_classifier_model.npz")
    np.savez_compressed(
        npz_path,
        W=W,
        b=b,
        idf=idf,
        category_centroids=category_centroids,
    )

    meta = {
        "classes": classes,
        "vocab": vocab,
        "category_keywords": category_keywords,
        "metrics_summary": {
            "accuracy": metrics["accuracy"],
            "top3_accuracy": metrics["top3_accuracy"],
            "macro_f1": metrics["macro_f1"],
            "weighted_f1": metrics["weighted_f1"],
            "total_samples": metrics["total_samples"],
            "num_classes": metrics["num_classes"],
            "vocab_size": metrics["vocab_size"],
            "trained_at": metrics["trained_at"],
        },
    }
    meta_path = os.path.join(artifacts_dir, "resume_classifier_meta.json")
    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(meta, f)

    report_path = os.path.join(artifacts_dir, "training_report.json")
    with open(report_path, "w", encoding="utf-8") as f:
        json.dump(metrics, f, indent=2)

    print(f"[ML] Saved model artifacts to {artifacts_dir}")
    print(f"     - {npz_path} ({os.path.getsize(npz_path)/1024:.1f} KB)")
    print(f"     - {meta_path} ({os.path.getsize(meta_path)/1024:.1f} KB)")
    print(f"     - {report_path}")


if __name__ == "__main__":
    if len(sys.argv) < 2:
        raise SystemExit("Usage: python ml/train_model.py <resume-csv> [artifacts-directory]")
    csv_arg = sys.argv[1]
    out_arg = sys.argv[2] if len(sys.argv) > 2 else os.path.join(os.path.dirname(__file__), "artifacts")
    train_and_save(csv_arg, out_arg)
