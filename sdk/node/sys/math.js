// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Node leaf of sdk/core/sys/math.giz: libm as JavaScript's Math where it has the function, and C99's definition where
// it has none. A domain error is NaN, as in libm. erf, erfc, tgamma and lgamma are this file's own and may differ from
// libm in the last bits.

export const { floor, ceil, trunc, pow, exp, log, log2, log10, sin, cos, tan, asin, acos, atan, atan2, hypot, cbrt } = Math;
export const { sinh, cosh, tanh, asinh, acosh, atanh, expm1, log1p } = Math;
export function fabs(x) { return Math.abs(x); }
/** C fmod: the remainder with the sign of X, as JavaScript's `%` of numbers. */
export function fmod(x, y) { return x % y; }
export function scalbn(x, exponent) { return x * 2 ** exponent; }
/** Rounds to the nearest integer, a tie to the even one (the default rounding mode). */
export function rint(x) {
    if (!Number.isFinite(x)) { return x; }
    const r = Math.round(x); return Math.abs(x % 1) === 0.5 && r % 2 !== 0 ? r - 1 : r;
}
export function copysign(x, y) { return Math.sign(y) === -1 || Object.is(y, -0) ? -Math.abs(x) : Math.abs(x); }
const bits = new DataView(new ArrayBuffer(8));
/** The next number after X toward Y. */
export function nextafter(x, y) {
    if (Number.isNaN(x) || Number.isNaN(y)) { return NaN; }
    if (x === y) { return y; }
    if (x === 0) { return y > 0 ? Number.MIN_VALUE : -Number.MIN_VALUE; }
    bits.setFloat64(0, x); let u = bits.getBigUint64(0);
    u = (y > x) === (x > 0) ? u + 1n : u - 1n;
    bits.setBigUint64(0, u); return bits.getFloat64(0);
}
/** The error function, to the precision of a double (W. J. Cody's rational approximations, as glibc uses). */
export function erf(x) {
    const a = Math.abs(x);
    if (a < 0.5) {
        const t = x * x;
        return x * (3.20937758913846947e3 + t * (3.77485237685302021e2 + t * (1.13864154151050156e2 + t * (3.16112374387056560 + t * 1.85777706184603153e-1))))
            / (2.84423683343917062e3 + t * (1.28261652607737228e3 + t * (2.44024637934444173e2 + t * (2.36012909523441209e1 + t))));
    }
    return Math.sign(x) * (1 - erfc(a));
}
/** 1 - erf(X), accurate where erf(X) is near 1. */
export function erfc(x) {
    const a = Math.abs(x);
    if (a < 0.5) { return 1 - erf(x); }
    let r;
    if (a < 4) {
        r = Math.exp(-a * a) * (1.23033935479799725e3 + a * (2.05107837782607147e3 + a * (1.71204761263407058e3 + a * (8.81952221241769090e2 + a * (2.98635138197400131e2 + a * (6.61191906371416295e1 + a * (8.88314979438837594 + a * (5.64188496988670089e-1 + a * 2.15311535474403846e-8))))))))
            / (1.23033935480374942e3 + a * (3.43936767414372164e3 + a * (4.36261909014324716e3 + a * (3.29079923573345963e3 + a * (1.62138957456669019e3 + a * (5.37181101862009858e2 + a * (1.17693950891312499e2 + a * (1.57449261107098347e1 + a))))))));
    } else {
        const z = 1 / (a * a);
        const p = z * (-6.58749161529837803e-4 + z * (-1.60837851487422766e-2 + z * (-1.25781726111229246e-1 + z * (-3.60344899949804439e-1 + z * (-3.05326634961232344e-1 + z * -1.63153871373020978e-2)))))
            / (2.33520497626869185e-3 + z * (6.05183413124413191e-2 + z * (5.27905102951428412e-1 + z * (1.87295284992346725 + z * (2.56852019228982242 + z)))));
        r = Math.exp(-a * a) / a * (0.564189583547756287 + p);
    }
    return x < 0 ? 2 - r : r;
}
const LANCZOS = [0.99999999999980993, 676.5203681218851, -1259.1392167224028, 771.32342877765313, -176.61502916214059,
    12.507343278686905, -0.13857109526572012, 9.9843695780195716e-6, 1.5056327351493116e-7];
/** The gamma function (Lanczos, g = 7). */
export function tgamma(x) {
    if (Number.isInteger(x) && x > 0 && x < 172) { let f = 1; for (let i = 2; i < x; i++) { f *= i; } return f; }
    if (x < 0.5) { return Math.PI / (Math.sin(Math.PI * x) * tgamma(1 - x)); }
    x -= 1; let s = LANCZOS[0]; const t = x + 7.5;
    for (let i = 1; i < 9; i++) { s += LANCZOS[i] / (x + i); }
    return Math.sqrt(2 * Math.PI) * t ** (x + 0.5) * Math.exp(-t) * s;
}
/** The logarithm of |gamma(X)|. */
export function lgamma(x) {
    if (x < 0.5) { return Math.log(Math.PI / Math.abs(Math.sin(Math.PI * x))) - lgamma(1 - x); }
    x -= 1; let s = LANCZOS[0]; const t = x + 7.5;
    for (let i = 1; i < 9; i++) { s += LANCZOS[i] / (x + i); }
    return 0.5 * Math.log(2 * Math.PI) + (x + 0.5) * Math.log(t) - t + Math.log(s);
}
