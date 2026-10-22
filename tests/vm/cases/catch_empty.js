// A catch without a binding and with an empty body, in each tier.
function g(fail) { if (fail) throw new Error('x'); return 1; }
function f(a, fail) { try { g(fail); } catch { } return a + 2; }
function h(e) { if (e) { try { g(0); } catch { } throw e; } return 1; }
let t = 0;
for (let i = 0; i < 50; i++) t += f(i, i % 7 === 0);
console.log(t, h(0));
try { h(new Error('boom')); } catch (e) { console.log(e.message); }
