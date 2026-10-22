// Experiment B, the JavaScript side: three hot functions of real packages on generated, realistic inputs.
// The inputs come from the LCG of LangArena's helper, so bench.giz builds the same ones; the checksums agree.
//   node|bun bench.mjs MODE PKGDIR [WARM_MS TIMED_MS [ONLY]]
// MODE start: load the packages and exit. none: also build the inputs. once: also call each workload once.
// warm: build, run each workload WARM_MS untimed, then TIMED_MS timed; print ns per workload call.
// ONLY names one workload (once, warm); all of them by default.
// PKGDIR holds node_modules with fast-deep-equal@3.1.3, ms@2.1.3 and cookie@0.7.2.
import { createRequire } from "node:module";
import path from "node:path";

const [mode, pkgDir, warmArg, timedArg, only] = process.argv.slice(2);
const req = createRequire(path.join(path.resolve(pkgDir), "x.js"));
const equal = req("fast-deep-equal");
const ms = req("ms");
const cookie = req("cookie");
if (mode === "start") process.exit(0);

let last = 42;
function rnd(max) { last = (last * 3877 + 29573) % 139968; return Math.floor((last / 139968) * max); }
function djb2(h, s) { for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) >>> 0; return h; }

const WORDS = ["alpha", "bravo", "charlie", "delta", "echo", "foxtrot", "golf", "hotel", "india", "juliet", "kilo", "lima", "mike", "november", "oscar", "papa"];
const CITIES = ["Seoul", "Busan", "Austin", "Berlin", "Paris", "Tokyo", "Lima", "Oslo"];

// fast-deep-equal: 2,000 user records; every 50th has one more field (a second shape).
function makeUsers(n) {
  last = 42;
  const out = [];
  for (let i = 0; i < n; i++) {
    const name = WORDS[rnd(16)] + " " + WORDS[rnd(16)];
    const email = WORDS[rnd(16)] + i + "@example.com";
    const age = 18 + rnd(60);
    const active = rnd(2) === 1;
    const score = rnd(10000) / 100;
    const ntags = 1 + rnd(4);
    const tags = [];
    for (let t = 0; t < ntags; t++) tags.push(WORDS[rnd(16)]);
    const street = (rnd(999) + 1) + " " + WORDS[rnd(16)] + " St";
    const city = CITIES[rnd(8)];
    const zip = String(10000 + rnd(89999));
    const address = { street, city, zip };
    if (i % 50 === 49) {
      const nickname = WORDS[rnd(16)];
      out.push({ id: i, name, email, age, active, score, tags, address, nickname });
    } else {
      out.push({ id: i, name, email, age, active, score, tags, address });
    }
  }
  return out;
}

// ms: 1,000 strings to parse and 1,000 numbers to format (half of them long).
const SHORT = ["ms", "s", "m", "h", "d", "w", "y"];
const LONG = ["milliseconds", "seconds", "minutes", "hours", "days", "weeks", "years", "msecs", "secs", "mins", "hrs", "yrs"];
const UPPER = ["MS", "S", "M", "H", "D", "W", "Y"];
const POW = [1, 10, 100, 1000, 10000, 100000, 1000000, 10000000, 100000000];
function makeDurations() {
  last = 42;
  const texts = [];
  for (let i = 0; i < 1000; i++) {
    const n = rnd(1000);
    const form = rnd(6);
    if (form === 0) texts.push(String(n));
    else if (form === 1) texts.push(n + SHORT[rnd(7)]);
    else if (form === 2) texts.push(n + " " + LONG[rnd(12)]);
    else if (form === 3) { const a = rnd(100); const b = rnd(10); texts.push(a + "." + b + SHORT[rnd(7)]); }
    else if (form === 4) texts.push("-" + n + SHORT[rnd(7)]);
    else texts.push(n + UPPER[rnd(7)]);
  }
  const numbers = [];
  for (let i = 0; i < 1000; i++) {
    let v = rnd(1000) * POW[rnd(9)];
    if (rnd(10) === 0) v = v / 8;
    if (rnd(4) === 0) v = -v;
    numbers.push(v);
  }
  return { texts, numbers };
}

// cookie: 200 Cookie headers of 5 to 25 pairs, some quoted, percent-encoded, spaced or repeated.
const NAMES = ["_ga", "_gid", "session", "theme", "lang", "csrftoken", "prefs", "cart", "_fbp", "ajs_user_id", "consent", "tz"];
const ALNUM = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
function token(n) { let s = ""; for (let i = 0; i < n; i++) s += ALNUM[rnd(62)]; return s; }
function makeHeaders() {
  last = 42;
  const out = [];
  for (let h = 0; h < 200; h++) {
    const pairs = 5 + rnd(21);
    let s = "";
    for (let p = 0; p < pairs; p++) {
      let name = NAMES[rnd(12)];
      if (rnd(3) === 0) name = name + "_" + token(3);
      const kind = rnd(10);
      let value;
      if (kind === 0) value = "%7B%22id%22%3A" + rnd(100000) + "%2C%22v%22%3A%22" + token(6) + "%22%7D";
      else if (kind === 1) value = "\"" + token(12) + "\"";
      else if (kind === 2) value = "GA1.2." + rnd(1000000000) + "." + (1690000000 + rnd(9999999));
      else if (kind === 3) value = token(4) + "%20" + token(4);
      else if (kind === 4 && rnd(5) === 0) value = "bad%ZZ" + token(3);
      else value = token(8 + rnd(57));
      if (p > 0) s += rnd(4) === 0 ? ";" : "; ";
      s += name + "=" + value;
    }
    out.push(s);
  }
  return out;
}

const usersA = makeUsers(2000), usersB = makeUsers(2000), usersC = makeUsers(2000);
usersC[0].tags = usersC[0].tags.concat(["zulu"]);
const durations = makeDurations();
const headers = makeHeaders();
if (mode === "none") process.exit(0);

// The specialization of bench.giz written in JavaScript, to separate what the shape guard removes from what
// native code adds: fields compared in reverse key order, the generic equal() for the other shape.
function equalAddressHand(a, b) { return a.zip === b.zip && a.city === b.city && a.street === b.street; }
function equalNumberHand(a, b) { return a === b || (a !== a && b !== b); }
function equalTagsHand(a, b) {
  const length = a.length;
  if (length !== b.length) return false;
  for (let i = length; i-- !== 0;) if (a[i] !== b[i]) return false;
  return true;
}
function equalUserHand(a, b) {
  return equalAddressHand(a.address, b.address) && equalTagsHand(a.tags, b.tags) && equalNumberHand(a.score, b.score) &&
    a.active === b.active && equalNumberHand(a.age, b.age) && a.email === b.email && a.name === b.name && equalNumberHand(a.id, b.id);
}
function equalUsersHand(a, b) {
  const length = a.length;
  if (length !== b.length) return false;
  for (let i = length; i-- !== 0;) {
    const x = a[i], y = b[i];
    if (x.nickname === undefined && y.nickname === undefined ? !equalUserHand(x, y) : !equal(x, y)) return false;
  }
  return true;
}

const LONG_OPT = { long: true };
const workloads = {
  "fast-deep-equal": () => (equal(usersA, usersB) ? 1 : 0) + (equal(usersA, usersC) ? 2 : 0),
  "fast-deep-equal-hand": () => (equalUsersHand(usersA, usersB) ? 1 : 0) + (equalUsersHand(usersA, usersC) ? 2 : 0),
  ms: () => {
    let sum = 0, h = 5381;
    for (const t of durations.texts) sum += ms(t);
    const ns = durations.numbers;
    for (let i = 0; i < ns.length; i++) h = djb2(h, i % 2 === 0 ? ms(ns[i]) : ms(ns[i], LONG_OPT));
    return sum + " " + h;
  },
  cookie: () => {
    let h = 5381, n = 0;
    for (const header of headers) {
      const o = cookie.parse(header);
      for (const k in o) { h = djb2(h, k); h = djb2(h, o[k]); n++; }
    }
    return n + " " + h;
  },
};

const now = () => performance.now();
for (const [name, fn] of Object.entries(workloads)) {
  if (only && only !== "all" && only !== name) continue;
  if (mode === "once") {
    const t0 = now();
    const c = fn();
    console.log(name, "first-call-us", ((now() - t0) * 1000).toFixed(0), "checksum", c);
    continue;
  }
  const warmMs = Number(warmArg || 1000), timedMs = Number(timedArg || 2000);
  let c, t0 = now();
  while (now() - t0 < warmMs) c = fn();
  let calls = 0;
  t0 = now();
  let t = t0;
  while (t - t0 < timedMs) { c = fn(); calls++; t = now(); }
  console.log(name, "ns-per-call", (((t - t0) * 1e6) / calls).toFixed(0), "calls", calls, "checksum", c);
}
