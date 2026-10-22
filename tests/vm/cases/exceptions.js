// try, catch, finally, throw of any value, built-in errors and their messages.
function f(x) { if (x > 2) { throw new RangeError("too big: " + x); } return x; }
for (const v of [1, 3]) { try { console.log("ok", f(v)); } catch (e) { console.log("caught", e.name, e.message); } finally { console.log("finally", v); } }
function g() { try { return "try"; } finally { console.log("cleanup"); } }
console.log(g());
function h() { for (let i = 0; i < 3; i++) { try { if (i === 1) { continue; } if (i === 2) { break; } console.log("body", i); } finally { console.log("fin", i); } } return "h"; }
console.log(h());
try { throw 42; } catch (e) { console.log("number", e); }
try { throw { code: 7 }; } catch ({ code }) { console.log("code", code); }
try { null.x; } catch (e) { console.log(e instanceof TypeError, e.message); }
try { undefined.foo(); } catch (e) { console.log(e.constructor.name, e.message); }
try { notDefined; } catch (e) { console.log(e.name, e.message); }
try { (void 0)(); } catch (e) { console.log(e.name); }
try { let o = {}; o.method(); } catch (e) { console.log(e.message); }
try { new Array(-1); } catch (e) { console.log(e.name, e.message); }
try { JSON.parse("{bad"); } catch (e) { console.log(e.name); }
try { try { throw new Error("inner"); } finally { console.log("inner finally"); } } catch (e) { console.log("outer", e.message); }
try { try { throw new Error("a"); } catch (e) { throw new Error("b from " + e.message); } } catch (e) { console.log(e.message); }
const e = new Error("msg", { cause: "why" });
console.log(e.message, e.cause, e instanceof Error, Object.prototype.toString.call(e), String(new TypeError("t")));
function deep(n) { return n === 0 ? 0 : 1 + deep(n - 1); }
console.log(deep(5000));
try { (function r() { r(); })(); } catch (err) { console.log(err instanceof RangeError, err.message); }
console.log("done");
