// Runs in the page: each js-framework-benchmark operation `runs` times after
// its setup, timed from the click to when the DOM shows the result (a
// MutationObserver sees it) and to the frame after it (the next animation
// frame). The answer is {operation: [median DOM ms, median frame ms]}.
async (runs) => {
  const rows = () => document.querySelector("tbody").querySelectorAll("tr");
  const click = (s) => document.querySelector(s).click();
  const frame = () => new Promise((r) => requestAnimationFrame(() => setTimeout(r, 0)));
  const until = (test) => new Promise((resolve) => {
    const ok = () => { try { return test(); } catch (e) { return false; } };
    if (ok()) { resolve(); return; }
    const o = new MutationObserver(() => { if (ok()) { o.disconnect(); resolve(); } });
    o.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true });
  });
  const step = async (s, ok) => { click(s); await until(ok); await frame(); };
  const timed = async (act, ok) => {
    const t = performance.now(); act(); await until(ok);
    const dom = performance.now() - t; await frame();
    return [dom, performance.now() - t];
  };
  const empty = () => step("#clear", () => rows().length === 0);
  const run = async () => { await empty(); await step("#run", () => rows().length === 1000); };
  const id = (i) => rows()[i]?.cells[0].textContent;
  // [setup, act and its check made after the setup]
  const ops = {
    "create 1,000 rows": [empty, () => [() => click("#run"), () => rows().length === 1000]],
    "replace 1,000 rows": [run, () => { const was = id(0); return [() => click("#run"), () => rows().length === 1000 && id(0) !== was]; }],
    "partial update (every 10th)": [run, () => [() => click("#update"), () => rows()[990].cells[1].textContent.endsWith(" !!!")]],
    "select row": [run, () => [() => rows()[1].cells[1].querySelector("button").click(), () => rows()[1].className === "danger"]],
    "swap rows": [run, () => { const a = id(1); return [() => click("#swaprows"), () => id(998) === a]; }],
    "remove row": [run, () => [() => rows()[4].cells[2].querySelector("button").click(), () => rows().length === 999]],
    "create 10,000 rows": [empty, () => [() => click("#runlots"), () => rows().length === 10000]],
    "append 1,000 to 1,000": [run, () => [() => click("#add"), () => rows().length === 2000]],
    "clear 1,000 rows": [run, () => [() => click("#clear"), () => rows().length === 0]],
  };
  const median = (v) => { v.sort((a, b) => a - b); return Math.round(v[v.length >> 1] * 10) / 10; };
  const out = {};
  for (const [name, [setup, make]] of Object.entries(ops)) {
    const dom = [], painted = [];
    for (let i = 0; i < runs + 2; i++) {
      await setup();
      const [act, ok] = make();
      const [d, p] = await timed(act, ok);
      if (i >= 2) { dom.push(d); painted.push(p); }
    }
    out[name] = [median(dom), median(painted)];
  }
  return out;
}
