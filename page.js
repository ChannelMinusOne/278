"use strict";
const $ = id => document.getElementById(id);
const text = path => fetch(path).then(r => r.ok ? r.text() : Promise.reject(path));
const comma = n => n.toLocaleString("en-US");

let post, copy2022, alphabet, seen, companies, startups; // files
let C, busy = null, trace = [];

// ---- one worker, replaced when edited code hangs ----

let worker, waiting = new Map(), next = 0;
const start = () => {
  worker = new Worker("worker.js");
  worker.onmessage = ({ data }) => waiting.get(data.id)?.(data);
};
const ask = (kind, data, onAnswer) => {
  const id = ++next;
  waiting.set(id, onAnswer);
  worker.postMessage({ ...data, kind, id });
  return id;
};

// ---- the box ----

const code = $("code");
const draw = () => {
  const t = code.value, m = /"([^"]*)"/.exec(t), show = $("show");
  show.textContent = "";
  if (m) {
    const em = document.createElement("em"), from = m.index + 1;
    em.textContent = m[1];
    show.append(t.slice(0, from), em, t.slice(from + m[1].length) + "\n");
  } else show.textContent = t + "\n";
  $("length").textContent = [...t].length;
  const model = parse(t), l = model && loss(model.letters, model.base, C);
  $("loss").textContent = Number.isFinite(l) ? l.toFixed(3) : "?";
};
const put = t => { code.value = t; draw(); };
const swap = letters => post.replace(/"[^"]*"/, () => `"${letters}"`);

const list = (where, names) => {
  where.textContent = "";
  for (const n of names) {
    const s = document.createElement("span");
    s.textContent = n;
    where.append(s, " ");
  }
};
const say = message => { $("names").textContent = message; };

const go = () => {
  const id = ask("run", { code: code.value }, data => {
    clearTimeout(timer);
    waiting.delete(id);
    if (data.kind === "error") return say(data.message);
    const names = Array.isArray(data.names) ? data.names : [];
    names.length ? list($("names"), names) : say("Not one name of four letters or more. Run it again, or fix a weight.");
  });
  const timer = setTimeout(() => {
    worker.terminate();
    waiting.clear();
    start();
    say("That version never stops. Undo your last change.");
  }, 4000);
};

const chart = () => {
  const top = Math.max(...trace), low = Math.min(...trace), span = top - low || 1;
  const line = trace.map((y, i) => `${(i / Math.max(1, trace.length - 1) * 200).toFixed(1)},${(2 + (top - y) / span * 28).toFixed(1)}`);
  $("chart").firstElementChild.setAttribute("points", line.join(" "));
  $("chart").toggleAttribute("hidden", trace.length < 2);
};

const lock = on => {
  for (const id of ["run", "scramble", "back", "use", "test"]) $(id).disabled = on;
  code.readOnly = on;
  $("train").textContent = on ? "Stop" : "Train";
};

const train = words => {
  if (busy) return worker.postMessage({ kind: "stop" });
  const base = parse(code.value)?.base ?? 2;
  if (!(base > 1)) return say("Training needs a number above 1 after s*=.");
  trace = [];
  lock(true);
  let shown = 0;
  busy = ask("train", { words, base, letters: alphabet, seconds: 40 }, data => {
    if (data.kind === "error") { say(data.message); data.done = true; }
    if (data.letters) {
      trace.push(data.best);
      chart();
      put(swap(data.letters).replace("s*=2", `s*=${base}`));
      if (data.done || Date.now() - shown > 350) { shown = Date.now(); peek(); }
    }
    if (data.done) { waiting.delete(busy); busy = null; lock(false); }
  });
};

// While training, the page itself runs the program, so names keep up with the weights.
const peek = () => {
  const names = (0, eval)(code.value);
  names ? list($("names"), names) : say("");
};

// ---- your own words ----

const learn = (words, what) => {
  C = counts(words);
  $("what").textContent = what;
  const letters = new Float64Array(A);
  for (let i = 0; i < C.length; i++) letters[i % A] += C[i];
  const n = letters.reduce((a, b) => a + b);
  $("floor").textContent = letters.reduce((t, c) => c ? t - c / n * Math.log2(c / n) : t, 0).toFixed(2);
};

$("use").onclick = () => {
  const words = toWords($("words").value);
  $("note").textContent = "";
  if (words.length < 20) return $("note").textContent = `Found ${words.length} usable words. It needs at least 20, made of 3 to 14 letters from a to z.`;
  learn(words, `your ${comma(words.length)} words`);
  current = words;
  $("note").textContent = `${comma(words.length)} words.` + (words.length < 200 ? " With so few it will mostly mumble." : "");
  scrollTo({ top: 0, behavior: "smooth" });
  train(words);
};

// ---- the back-test ----

$("test").onclick = () => {
  $("result").hidden = false;
  $("found").textContent = "";
  $("random").hidden = true;
  $("test").disabled = $("train").disabled = $("use").disabled = true;
  const id = ask("backtest", { code: copy2022, companies, seen, size: 100000 }, data => {
    if (data.kind === "error") { $("found").textContent = data.message; data.done = true; }
    else {
      $("bar").value = data.made;
      $("made").textContent = comma(data.made);
      $("hits").textContent = data.hits;
      for (const [name, batch] of data.fresh) {
        const s = document.createElement("span"), small = document.createElement("small");
        s.textContent = name;
        small.textContent = batch;
        s.append(small);
        $("found").append(s, " ");
      }
    }
    if (data.done) {
      waiting.delete(id);
      $("random").lastElementChild.textContent = data.random ?? "?";
      $("random").hidden = false;
      $("test").disabled = $("train").disabled = $("use").disabled = false;
    }
  });
};

// ---- buttons ----

let current;
$("run").onclick = go;
$("scramble").onclick = () => {
  put(swap(Array.from({ length: 80 }, () => alphabet[Math.random() * alphabet.length | 0]).join("")));
  trace = [];
  chart();
  go();
};
$("train").onclick = () => train(current);
$("back").onclick = () => {
  current = startups;
  learn(startups, `${comma(startups.length)} real startup names`);
  $("note").textContent = "";
  trace = [];
  chart();
  put(post);
  go();
};
$("copy").onclick = async () => {
  try {
    await navigator.clipboard.writeText(code.value);
    $("copy").textContent = "Copied";
  } catch {
    code.focus();
    code.select();
    $("copy").textContent = "Selected, now copy it";
  }
  setTimeout(() => { $("copy").textContent = "Copy"; }, 1600);
};
code.oninput = draw;

(async () => {
  const words = t => t.split(/\s+/).filter(Boolean);
  const [a, b, l, s, n, c] = await Promise.all(["post.js", "program-2022.js", "data/letters.txt", "data/names-2005-2022.txt", "data/names-all.txt", "data/companies-2024-on.csv"].map(text));
  post = a;
  copy2022 = b;
  alphabet = l.trim();
  seen = words(s);
  current = startups = words(n);
  companies = c.trim().split("\n").slice(1).map(r => r.split(","));
  learn(startups, `${comma(startups.length)} real startup names`);
  start();
  put(post);
  go();
})().catch(e => say(`Could not load ${e}. Reload the page.`));
