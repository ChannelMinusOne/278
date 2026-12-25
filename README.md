# A language model in one post

278 characters, weights included. It makes up startup names. This is all of it:

```js
w=i=>"ӊඎॠΠૠಎʠΠԇආୡȩӕǠùಏŨୡÝȀȘএαũϽབରӛĂՒƒљƢହռΤČͷৱфęѤĆŨͷфƛӑĦȩହଶքவÐಇЏಊØҖҏఊҸඏҊಞಎຊÉҎƏಊЊҎØಎಎҊÊಎ".charCodeAt(i);for(o="",h=p=0;!o[299];o+=(p+9).toString(36))for(m=0,k=27,h=p&&h<<20^w(p+53);k--;(v=Math.random()**s)>m&&(m=v,p=k))for(s=1,x=h^w(k)^w(k+27)<<20;x;x&=x-1)s*=2;o.match(/\D{4,}/g)
```

[Run it, check it or train your own in the browser.](https://channelminusone.github.io/278/) The post itself is [here](https://x.com/ChannelMinusOne/status/2136495074397528447). You can also paste it into the console of a blank tab. Read it first. It makes no network calls.

## The test

A copy trained only on companies Y Combinator funded from 2005 to 2022 ([program-2022.js](program-2022.js)) made up 100,000 names. We checked them against companies funded from 2024 on: 1,412 of them have a one-word name of four or more letters.

| | guesses | startups matched |
|---|---:|---:|
| this program, our run | 100,000 | 69 |
| this program, three repeats | 100,000 | 62, 69, 56 |
| this program, exact average | 100,000 | 65.3 |
| random letters, same lengths and letter frequencies, exact average | 100,000 | 11.7 |
| the 10,000 most common English words | 8,906 | 136 |

The dictionary wins. It also takes 274 posts, against one. 53 of the 69 matches are not among its words.

Things worth knowing before you quote the 69:

- The model was chosen on 2023 companies and looked at the later ones once, after everything was fixed.
- That look gave 42. The exact calculation said 65. Random numbers raised to huge powers were rounding to zero, and the program repeated its last letter whenever that happened. Two shifts changed from 12 to 20, the weights and settings did not, and the second run gave 69. Both lists of matches are in [data](data).
- "Matched" means the same spelling. Many startups use a word or a first name, so many matches are words and first names too.
- The company list shows today's names. A company that renamed itself appears under its new name in its old batch.
- The program in the post is a later version, trained on every batch up to Fall 2026. The 69 belongs to the earlier copy.

## How it works

The program remembers the last two letters it wrote, packed into one 32-bit integer. For each of the 27 possible next symbols it counts the bits where that memory disagrees with the symbol's own two numbers, and every wrong bit halves the symbol's chance. The numbers are the code points of 80 letters, 12 bits each.

```
h        = E[last] ^ E[one before] << 20         (0 at the start of a name)
wrong(k) = popcount(h ^ V1[k] ^ V2[k] << 20)
P(k)     ~ 2 ** -wrong(k)
```

To draw from those chances in few characters, every candidate gets `Math.random() ** (2 ** wrong)` and the largest wins. That is weighted sampling by Efraimidis and Spirakis (2006).

Training has no gradients. [train.py](train.py) goes through the 80 positions, tries all 1,592 letters that survive copying and count as one character on X, keeps the best, and repeats until nothing improves. Then it shakes a few letters loose and goes again. The browser page does the same thing in JavaScript.

```
python train.py data/names-2005-2022.txt 1.5 60 102 out.json
python expected.py program-2022.js data/companies-2024-on.csv
```

Both need numpy.

## The next test

Most of YC's Winter 2027 batch is not public yet. [winter-2027](winter-2027) holds the names that were public on December 25, 2026 and the scoring rule. We score the program on April 30, 2027 and post the result whatever it is.

## Before us

- [Tweetifiers](https://www.rossboczar.com/tweetifiers.html), song classifiers in 140 characters, from the staff of a Berkeley course, 2016
- [net280](https://github.com/AyazAI/net280), handwritten digit recognition in 280 characters
- [This QR code is a language model](https://q.shayon.work/home/), by Shayon

Company names come from [yc-oss/api](https://github.com/yc-oss/api), the word list from [google-10000-english](https://github.com/first20hours/google-10000-english). We are not affiliated with Y Combinator.

Channel −1 · [@ChannelMinusOne](https://x.com/ChannelMinusOne) · code under the MIT license
