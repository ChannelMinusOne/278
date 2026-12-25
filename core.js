"use strict";
// Shared by the page and the worker. Symbols: 0 is the end of a name, 1 to 26 are a to z.
const A = 27;

const pop = n => {
  n -= n >>> 1 & 0x55555555;
  n = (n & 0x33333333) + (n >>> 2 & 0x33333333);
  return Math.imul(n + (n >>> 4) & 0x0f0f0f0f, 0x01010101) >>> 24;
};

// What the program text says: its weights and the number each wrong bit divides the chance by.
const parse = code => {
  const w = /"([^"]*)"/.exec(code), base = /s\*=(\d+(?:\.\d+)?)/.exec(code);
  return w && base && { letters: w[1], base: +base[1] };
};

// C[(before last, last, next)]. Every name starts with an empty memory.
const counts = words => {
  const c = new Float64Array(A ** 3);
  for (const word of words) {
    let a = 0, b = 0;
    for (let i = 0; i <= word.length; i++) {
      const k = i < word.length ? word.charCodeAt(i) - 96 : 0;
      c[(a * A + b) * A + k]++;
      a = b;
      b = k;
    }
  }
  return c;
};

// Cross-entropy of the program on the counted names, in bits per letter. Same integer arithmetic as the post.
const loss = (letters, base, C) => {
  const w = i => letters.charCodeAt(i) | 0, q = new Float64Array(A);
  let bits = 0, n = 0;
  for (let a = 0; a < A; a++) for (let b = 0; b < A; b++) {
    const row = (a * A + b) * A;
    let total = 0;
    for (let k = 0; k < A; k++) total += C[row + k];
    if (!total) continue;
    const h = b && (a && w(a + 53) << 20) ^ w(b + 53);
    let z = 0;
    for (let k = 0; k < A; k++) z += q[k] = base ** -pop(h ^ w(k) ^ w(k + 27) << 20);
    for (let k = 0; k < A; k++) if (C[row + k]) bits -= C[row + k] * Math.log2(q[k] / z);
    n += total;
  }
  return bits / n;
};

const toWords = text => [...new Set(
  text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().split(/[\n,;\t]+/)
    .map(s => s.trim()).filter(s => /^[a-z]{3,14}$/.test(s)))];
