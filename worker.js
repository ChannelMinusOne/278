"use strict";
importScripts("core.js?5");

// The post is sloppy-mode code that leaves its variables lying around, so it gets run the way a console would run it.
const run = code => (0, eval)(code);

// The posted program stops after 300 symbols. This makes it write more before it stops and drops the unfinished last name.
const longer = code => code.replace("o[299]", "o[6000]").replace(/o\.match\(.*$/, 'o.slice(0,o.lastIndexOf("9"))');

// ---- training: the same search as train.py ----

const shuffled = (from, to) => {
  const a = Array.from({ length: to - from }, (_, i) => i + from);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.random() * (i + 1) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

class Search {
  constructor(C, base, X, from) {
    this.C = C; this.X = X; this.base = base; this.lb = Math.log(base);
    this.pw = Float64Array.from({ length: 13 }, (_, d) => base ** -d);
    this.N = new Float64Array(A * A); this.C1 = new Float64Array(A * A); this.C2 = new Float64Array(A * A);
    for (let a = 0; a < A; a++) for (let b = 0; b < A; b++) for (let k = 0; k < A; k++) {
      const n = C[(a * A + b) * A + k];
      this.N[a * A + b] += n; this.C1[b * A + k] += n; this.C2[a * A + k] += n;
    }
    this.ctx = [];
    for (let i = 0; i < A * A; i++) if (this.N[i]) this.ctx.push(i);
    this.E = this.random(); this.V1 = this.random(); this.V2 = this.random();
    if (from) {
      const w = Array.from(from, c => c.charCodeAt(0));
      this.V1.set(w.slice(0, A)); this.V2.set(w.slice(A, 2 * A)); this.E.set(w.slice(2 * A), 1);
    }
    this.E[0] = 0;
  }
  pick() { return this.X[Math.random() * this.X.length | 0]; }
  random() { return Int32Array.from({ length: A }, () => this.pick()); }
  letters() { return String.fromCharCode(...this.V1, ...this.V2, ...this.E.slice(1)); }
  loss() { return loss(this.letters(), this.base, this.C); }

  outputs(first) {
    const { E, X, C, N, pw, lb, ctx } = this, M = X.length;
    const V = first ? this.V1 : this.V2, other = first ? this.V2 : this.V1, Ck = first ? this.C1 : this.C2;
    const n = ctx.length, cell = new Float64Array(n * A), fo = new Float64Array(n * A), Z = new Float64Array(n), mine = new Int32Array(n);
    ctx.forEach((id, i) => {
      const b = id % A, a = (id - b) / A, his = first ? a : b;
      mine[i] = first ? b : a;
      for (let k = 0; k < A; k++) {
        fo[i * A + k] = pw[pop(E[his] ^ other[k])];
        Z[i] += cell[i * A + k] = pw[pop(E[mine[i]] ^ V[k])] * fo[i * A + k];
      }
    });
    const cost = new Uint8Array(M * A), S = new Float64Array(A * 13);
    for (let j = 0; j < M; j++) for (let m = 0; m < A; m++) cost[j * A + m] = pop(X[j] ^ E[m]);
    for (const k of shuffled(0, A)) {
      for (let m = 0; m < A; m++) for (let d = 0; d < 13; d++) S[m * 13 + d] = -lb * Ck[m * A + k] * d;
      for (let i = 0; i < n; i++) {
        const rest = Math.max(Z[i] - cell[i * A + k], 1e-12), f = fo[i * A + k], w = N[ctx[i]], s = mine[i] * 13;
        for (let d = 0; d < 13; d++) S[s + d] -= w * Math.log(rest + pw[d] * f);
      }
      let best = 0, top = -Infinity;
      for (let j = 0; j < M; j++) {
        let t = 0;
        for (let m = 0, c = j * A; m < A; m++) t += S[m * 13 + cost[c + m]];
        if (t > top) { top = t; best = j; }
      }
      V[k] = X[best];
      for (let i = 0; i < n; i++) {
        const now = pw[cost[best * A + mine[i]]] * fo[i * A + k];
        Z[i] += now - cell[i * A + k];
        cell[i * A + k] = now;
      }
    }
  }

  inputs() {
    const { E, V1, V2, X, N, C1, C2, pw, lb } = this, M = X.length;
    const g1 = new Float64Array(A), g2 = new Float64Array(A), f1 = new Float64Array(A * A), f2 = new Float64Array(A * A);
    const fill = c => { for (let k = 0; k < A; k++) { f1[c * A + k] = pw[pop(E[c] ^ V1[k])]; f2[c * A + k] = pw[pop(E[c] ^ V2[k])]; } };
    for (let c = 0; c < A; c++) fill(c);
    for (const c of shuffled(1, A)) {
      let best = 0, top = -Infinity;
      for (let j = 0; j < M; j++) {
        let t = 0, both = 0;
        for (let k = 0; k < A; k++) {
          const d1 = pop(X[j] ^ V1[k]), d2 = pop(X[j] ^ V2[k]);
          g1[k] = pw[d1]; g2[k] = pw[d2];
          both += g1[k] * g2[k];
          t -= lb * (d1 * C1[c * A + k] + d2 * C2[c * A + k]);
        }
        if (N[c * A + c]) t -= N[c * A + c] * Math.log(both);
        for (let o = 0; o < A; o++) if (o !== c) {
          const na = N[o * A + c], nb = N[c * A + o];
          if (na) { let z = 0; for (let k = 0, r = o * A; k < A; k++) z += g1[k] * f2[r + k]; t -= na * Math.log(z); }
          if (nb) { let z = 0; for (let k = 0, r = o * A; k < A; k++) z += g2[k] * f1[r + k]; t -= nb * Math.log(z); }
        }
        if (t > top) { top = t; best = j; }
      }
      E[c] = X[best];
      fill(c);
    }
  }

  keep() { return [this.E.slice(), this.V1.slice(), this.V2.slice()]; }
  restore([E, V1, V2]) { this.E = E.slice(); this.V1 = V1.slice(); this.V2 = V2.slice(); }
  kick() {
    const n = 1 + (Math.random() * 4 | 0);
    for (const t of [this.E, this.V1, this.V2]) for (const i of shuffled(1, A).slice(0, n)) t[i] = this.pick();
  }
}

const breathe = () => new Promise(r => setTimeout(r));
let stop = false;

async function train({ id, words, base, letters, from, seconds }) {
  const s = new Search(counts(words), base, Int32Array.from(letters, c => c.charCodeAt(0)), from);
  const until = Date.now() + seconds * 1000;
  let best = s.loss(), kept = s.keep(), round = 0;
  stop = false;
  const tell = (now, done) => postMessage({ id, kind: "train", letters: s.letters(), loss: now, best, round, done });
  tell(best);
  while (!stop && Date.now() < until) {
    let last = s.loss();
    for (;;) {
      for (const step of [() => s.inputs(), () => s.outputs(true), () => s.outputs(false)]) {
        step();
        if (!round) tell(s.loss());
        await breathe();
        if (stop) break;
      }
      const now = s.loss();
      if (stop || last - now < 3e-4 || Date.now() > until) break;
      last = now;
    }
    const now = s.loss();
    if (now < best) { best = now; kept = s.keep(); }
    s.restore(kept);
    round++;
    tell(best);
    s.kick();
  }
  s.restore(kept);
  tell(best, true);
}

// ---- the back-test ----

async function backtest({ id, code, companies, seen, size }) {
  const target = new Map(companies.filter(([n]) => n.length > 3).map(([n, b]) => [n.toLowerCase(), [n, b]]));
  const text = longer(code), hits = new Set();
  let made = 0;
  while (made < size) {
    const fresh = [];
    for (const n of run(text).match(/[a-z]{4,}/g)) {
      if (made === size) break;
      made++;
      if (target.has(n) && !hits.has(n)) { hits.add(n); fresh.push(target.get(n)); }
    }
    postMessage({ id, kind: "backtest", made, hits: hits.size, fresh });
    await breathe();
  }
  // Random letters, with the lengths and letter frequencies of the names the copy was trained on.
  const long = seen.filter(n => n.length > 3), pool = long.join(""), lucky = new Set();
  for (let i = 0; i < size; i++) {
    let n = "";
    for (let l = long[Math.random() * long.length | 0].length; l--;) n += pool[Math.random() * pool.length | 0];
    if (target.has(n)) lucky.add(n);
  }
  postMessage({ id, kind: "backtest", made, hits: hits.size, fresh: [], random: lucky.size, done: true });
}

onmessage = async ({ data }) => {
  try {
    if (data.kind === "run") {
      postMessage({ id: data.id, kind: "started" }); // the page gives up on a program 4 seconds after this
      postMessage({ id: data.id, kind: "run", names: run(data.code) });
    }
    if (data.kind === "train") await train(data);
    if (data.kind === "stop") stop = true;
    if (data.kind === "backtest") await backtest(data);
  } catch (e) {
    postMessage({ id: data.id, kind: "error", message: String(e) });
  }
};
