"""Fits the 80 letters in the post. No gradients: every step tries all usable letters in one place and keeps the best.

The model
    memory   h = 0 at the start of a name, then h = (h << 12) ^ E[last letter]
    score    miss(k) = popcount(h ^ V1[k] ^ (V2[k] << 12))
    choice   P(k) is proportional to base ** -miss(k), for k = end of name, a, b, ... z
E, V1 and V2 are tables of 12-bit numbers. Each number is written as the Unicode letter with that code point.
E[0] is always zero (empty memory), so there are 26 + 27 + 27 = 80 letters to choose.

Usage: python train.py names.txt base seconds seed out.json
The posted copy:      python train.py data/names-all.txt       1.5 60 <seed> out.json
The back-tested copy: python train.py data/names-2005-2022.txt 1.5 60 102    out.json
The search stops on a clock, so a different computer gets different letters of about the same quality.
"""
import json
import sys
import time
import unicodedata as u
from pathlib import Path

import numpy as np

A = 27  # end of name, a-z


def usable():
    """Letters below 4096 that X counts as one character and that survive copying, normalising and display."""
    out = []
    for c in range(0x80, 4096):
        ch = chr(c)
        if u.category(ch) not in ("Lu", "Ll", "Lo") or u.bidirectional(ch) != "L":
            continue
        if any(u.normalize(f, ch) != ch for f in ("NFC", "NFKC")):
            continue
        if u.normalize("NFC", u.normalize("NFD", ch)) != ch:
            continue
        if c >= 0x530 and u.ucd_3_2_0.category(ch) == "Cn":  # old enough to be in everyone's fonts
            continue
        out.append(c)
    return out


X = np.array(usable())
PC = np.array([bin(i).count("1") for i in range(4096)], dtype=np.float32)


def read(path):
    return Path(path).read_text(encoding="utf-8").split()


def counts(words):
    """C[letter before last, last letter, next letter]; every name starts with an empty memory."""
    c = np.zeros((A, A, A), np.float32)
    for w in words:
        s = [0, 0] + [ord(ch) - 96 for ch in w] + [0]
        for i in range(2, len(s)):
            c[s[i - 2], s[i - 1], s[i]] += 1
    return c


def prob(rows, base):
    E, V1, V2 = (np.array(t) for t in rows)
    miss = PC[E[:, None] ^ V1[None]][None] + PC[E[:, None] ^ V2[None]][:, None]
    P = np.exp(-np.log(base) * miss.astype(float))
    return P / P.sum(2, keepdims=True)


def bits(P, C):
    """Cross-entropy, bits per letter."""
    return float(-(C * np.log2(P)).sum() / C.sum())


class Search:
    def __init__(self, C, base, rng):
        self.base, self.lb, self.rng, self.C = base, float(np.log(base)), rng, C
        self.N = C.sum(2)
        self.C1, self.C2 = C.sum(0), C.sum(1)
        self.i2, self.i1 = np.nonzero(self.N)
        self.w = self.N[self.i2, self.i1]
        self.E, self.V1, self.V2 = (rng.choice(X, A) for _ in range(3))
        self.E[0] = 0

    def outputs(self, first):
        """Best letter for each entry of V1 (or V2), everything else held still."""
        lb, E = self.lb, self.E
        V, other = (self.V1, self.V2) if first else (self.V2, self.V1)
        C = self.C1 if first else self.C2
        mine, his = (self.i1, self.i2) if first else (self.i2, self.i1)
        fo = np.exp(-lb * PC[E[:, None] ^ other[None]])
        fv = np.exp(-lb * PC[E[:, None] ^ V[None]])
        cell = fv[mine] * fo[his]
        Z = cell.sum(1)
        cost = PC[X[:, None] ^ E[None]].astype(np.int64)
        pw = np.exp(-lb * np.arange(13))
        costf = cost.astype(np.float32)
        col = np.arange(A)[None]
        for k in self.rng.permutation(A):
            rest = np.maximum(Z - cell[:, k], 1e-12).astype(float)
            # a popcount can only be 0..12, so take the 13 logs first and look them up for every letter
            L = self.w[:, None] * np.log(rest[:, None] + pw[None] * fo[his, k][:, None])
            T = np.zeros((A, 13))
            np.add.at(T, mine, L)
            j = int((-lb * (costf @ C[:, k]) - T[col, cost].sum(1)).argmax())
            V[k] = X[j]
            cell[:, k] = pw[cost[j, mine]] * fo[his, k]
            Z = rest + cell[:, k]

    def inputs(self):
        """Best letter for each entry of E."""
        lb = self.lb
        c1, c2 = PC[X[:, None] ^ self.V1[None]], PC[X[:, None] ^ self.V2[None]]
        g1, g2 = np.exp(-lb * c1), np.exp(-lb * c2)
        both = np.log((g1 * g2).sum(1))
        for c in self.rng.permutation(np.arange(1, A)):
            f1 = np.exp(-lb * PC[self.E[:, None] ^ self.V1[None]])
            f2 = np.exp(-lb * PC[self.E[:, None] ^ self.V2[None]])
            o = np.arange(A) != c
            a = np.log(g1 @ f2[o].T) @ self.N[o, c]
            b = np.log(g2 @ f1[o].T) @ self.N[c, o]
            J = -lb * (c1 @ self.C1[c] + c2 @ self.C2[c]) - a - b - self.N[c, c] * both
            self.E[c] = X[int(J.argmax())]

    def rows(self):
        return [self.E.copy(), self.V1.copy(), self.V2.copy()]

    def descend(self, until, tol=3e-4):
        last = 99.0
        while True:
            self.inputs()
            self.outputs(True)
            self.outputs(False)
            cur = bits(prob(self.rows(), self.base), self.C)
            if last - cur < tol or time.time() > until:
                return cur
            last = cur

    def kick(self, n):
        """Replace n random letters in each table, then search again from there."""
        for t in (self.E, self.V1, self.V2):
            t[self.rng.choice(np.arange(1, A), n, replace=False)] = self.rng.choice(X, n)


def letters(rows):
    """The string that goes in the post: V1, V2, then E[1..26]."""
    E, V1, V2 = (list(t) for t in rows)
    return "".join(map(chr, V1 + V2 + E[1:]))


if __name__ == "__main__":
    names, base, seconds, seed, out = sys.argv[1:6]
    until = time.time() + float(seconds)
    s = Search(counts(read(names)), float(base), np.random.default_rng(int(seed)))
    best = first = s.descend(until)
    keep, tries = s.rows(), 1
    while time.time() < until:
        s.E, s.V1, s.V2 = (t.copy() for t in keep)
        s.kick(int(s.rng.integers(1, 5)))
        cur = s.descend(until)
        tries += 1
        if cur < best:
            best, keep = cur, s.rows()
    print(f"{len(X)} usable letters, first descent {first:.4f}, best of {tries} {best:.4f} bits per letter")
    Path(out).write_text(json.dumps({"base": float(base), "seed": int(seed), "bits_per_letter": best,
                                     "letters": letters(keep)}, ensure_ascii=False), encoding="utf-8")
