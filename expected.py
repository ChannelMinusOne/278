"""How many startups should 100,000 made-up names match? Computed exactly from the letters in the program, no sampling.

Usage: python expected.py program-2022.js data/companies-2024-on.csv [words.txt]
words.txt is optional: https://raw.githubusercontent.com/first20hours/google-10000-english/master/google-10000-english.txt
"""
import csv
import re
import sys
from pathlib import Path

import numpy as np

from train import A, prob, read

SIZES = (10_000, 100_000, 1_000_000)
SHORTEST = 4  # the program drops names of three letters or fewer


def tables(js):
    w = [ord(c) for c in re.search(r'"([^"]{60,})"', js).group(1)]
    return [[0] + w[54:80], w[:27], w[27:54]]


def share_long_enough(P):
    """Share of the model's names that have at least SHORTEST letters."""
    f = np.zeros((A, A))
    f[0, 0] = 1.0
    short = 0.0
    for _ in range(SHORTEST):
        short += (f * P[:, :, 0]).sum()
        f = np.einsum("ab,abk->bk", f, P)
        f[:, 0] = 0
    return 1 - short


def chance(P, name):
    s = [0, 0] + [ord(c) - 96 for c in name] + [0]
    return float(np.prod([P[s[i - 2], s[i - 1], s[i]] for i in range(2, len(s))]))


def expected(p, n):
    return float(-np.expm1(n * np.log1p(-np.asarray(p))).sum())


if __name__ == "__main__":
    js = Path(sys.argv[1]).read_text(encoding="utf-8")
    with open(sys.argv[2], encoding="utf-8", newline="") as f:
        names = [r["name"].lower() for r in csv.DictReader(f)]
    names = [n for n in names if len(n) >= SHORTEST]
    P = prob(tables(js), 2.0)
    q = share_long_enough(P)
    model = [chance(P, n) / q for n in names]

    seen = [w for w in read(Path(__file__).parent / "data/names-2005-2022.txt") if len(w) >= SHORTEST]
    length = np.bincount([len(w) for w in seen], minlength=40) / len(seen)
    letter = np.bincount([ord(c) - 97 for w in seen for c in w], minlength=26) / sum(map(len, seen))
    random = [length[len(n)] * np.prod([letter[ord(c) - 97] for c in n]) for n in names]

    print(f"{len(names)} one-word names of {SHORTEST}+ letters, funded from 2024 on")
    print("made-up names      " + "".join(f"{n:>12,}" for n in SIZES))
    print("model, expected    " + "".join(f"{expected(model, n):12.2f}" for n in SIZES))
    print("random, expected   " + "".join(f"{expected(random, n):12.2f}" for n in SIZES))
    if len(sys.argv) > 3:
        words = {w for w in read(sys.argv[3]) if len(w) >= SHORTEST}
        print(f"dictionary          {len(words):,} words match {len(words & set(names))}")
