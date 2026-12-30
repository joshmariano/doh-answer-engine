"""Trains the question matcher: which service is this question about?

A logistic regression over two views of the question: averaged word vectors
(so "file" is near "records") and TF-IDF words and word pairs. Training data is
cards/examples.json plus each card's keywords. Some examples repeat questions from
older evaluation sets, so only a set written after the last training run gives an
honest score.
Runs in the page as plain arithmetic (engine/answer.mjs, predictService).

Usage: python -m engine.train_matcher      (needs numpy and scikit-learn)
"""
import base64
import json
import re
import unicodedata
from pathlib import Path

import numpy as np
from scipy import sparse
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression

ROOT = Path(__file__).resolve().parent.parent
SMOOTH = 1000  # words more common than rank ~1000 count less


def tokens(s, es):
    s = "".join(c for c in unicodedata.normalize("NFD", s.lower()) if not unicodedata.combining(c)).replace("’", "'")
    out = []
    for t in re.sub(r"[^a-z0-9' ]", " ", s).split():
        t = es.get(re.sub(r"'s?$", "", t), re.sub(r"'s?$", "", t))
        if t:
            out.append(t)
    return out


def main():
    wv = json.loads((ROOT / "data" / "word_vectors.json").read_text())
    words = wv["words"].split(" ")
    vec = np.frombuffer(base64.b64decode(wv["vectors"]), dtype=np.int8).reshape(len(words), wv["dim"]).astype(float)
    rank = {w: i for i, w in enumerate(words)}
    es = json.loads((ROOT / "cards" / "spanish_words.json").read_text())
    ex = json.loads((ROOT / "cards" / "examples.json").read_text())
    X, y = [], []
    for sid, qs in ex["examples"].items():
        X += qs
        y += [sid] * len(qs)
    X += ex["not_ours"]
    y += ["none"] * len(ex["not_ours"])
    for c in json.loads((ROOT / "cards" / "cards.json").read_text()):
        if c["id"] in ex["examples"]:
            X += c["keywords"]
            y += [c["id"]] * len(c["keywords"])

    def embed(s):
        v = np.zeros(wv["dim"])
        for t in tokens(s, es):
            if t in rank:
                v += vec[rank[t]] * (rank[t] + 3) / (rank[t] + 3 + SMOOTH)
        n = np.linalg.norm(v)
        return v / n if n else v

    tf = TfidfVectorizer(tokenizer=lambda s: tokens(s, es), token_pattern=None, lowercase=False, sublinear_tf=True, ngram_range=(1, 2))
    lex = tf.fit_transform(X)
    F = sparse.hstack([sparse.csr_matrix(np.array([embed(s) for s in X])), lex]).tocsr()
    m = LogisticRegression(C=10, max_iter=3000, class_weight="balanced").fit(F, y)
    scale = 127 / np.abs(m.coef_).max()
    q = np.round(m.coef_ * scale).astype(np.int8)
    out = {"classes": list(m.classes_), "bias": [round(float(b), 4) for b in m.intercept_], "scale": round(float(1 / scale), 8), "smooth": SMOOTH,
           "features": list(tf.get_feature_names_out()), "idf": [round(float(i), 3) for i in tf.idf_], "weights": base64.b64encode(q.tobytes()).decode(),
           "es": es, "dim": wv["dim"], "words": wv["words"], "vectors": wv["vectors"]}
    (ROOT / "data" / "matcher.json").write_text(json.dumps(out, ensure_ascii=False))
    print(f"matcher: {len(X)} examples, {len(m.classes_)} classes, {len(out['features'])} features, {(ROOT / 'data' / 'matcher.json').stat().st_size // 1024} KB")


if __name__ == "__main__":
    main()
