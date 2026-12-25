# Scoring rule, fixed on December 25, 2026

The program: [post.js](../post.js), exactly as posted.

The names: every company in the Winter 2027 batch at `https://yc-oss.github.io/api/batches/winter-2027.json` on April 30, 2027, minus

- the ones listed in [public-2026-12-25.txt](public-2026-12-25.txt),
- names that are not a single word made of the letters a to z,
- names shorter than four letters, which the program never prints,
- names already in its training list, [names-all.txt](../data/names-all.txt).

The measure: how many different names on that list appear among the first 100,000 names of four or more letters that the program prints. One run. Next to it we give the exact average worked out from the weights, the same average for random letters, and the number matched by the 10,000 most common English words.

What to expect: a batch adds about 100 names like that. On the companies funded from 2024 on, the earlier copy matched 65 out of 1,412 on average, so a fair guess is four or five here, and about one for random letters. Numbers this small move a lot by luck, which is why the exact average gets reported too.

If the address above is gone by then, we use the names on Y Combinator's own company directory.

## Snapshot

Taken 2026-12-25 16:01 UTC: 37 companies. SHA-256 of the file we downloaded: `46937f7bc02fdfd087bec4a6b929856268ba7f2ec4f4f99a7278ba2375328270`.
