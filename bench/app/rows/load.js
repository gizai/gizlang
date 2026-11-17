// Runs in a page just opened with ?rows=1000: when its first paint and its
// DOMContentLoaded came, from the start of the navigation (by then each
// version shows its rows and is interactive), and the script it ran.
() => {
  const n = performance.getEntriesByType("navigation")[0];
  const fcp = performance.getEntriesByName("first-contentful-paint")[0];
  const scripts = performance.getEntriesByType("resource").filter((r) => r.initiatorType === "script" || r.name.endsWith(".wasm"));
  return {
    rows: document.querySelectorAll("tbody tr").length,
    fcp: Math.round((fcp ? fcp.startTime : -1) * 10) / 10,
    ready: Math.round(n.domContentLoadedEventEnd * 10) / 10,
    html: n.decodedBodySize,
    script: scripts.reduce((s, r) => s + r.decodedBodySize, 0),
  };
}
