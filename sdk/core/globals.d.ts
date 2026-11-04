// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// The Gizlang types that a TypeScript file names without an import (docs/reference/typescript.md "TypeScript files").
// The compiler gives each its Gizlang meaning (compiler/checker.giz primitiveType, narrowName; parser.giz returnType,
// parameterType). Node, Bun and tsc read them as written here, so the same file runs unchanged on each host.
// A name added to the compiler's list is added here in the same change.
export {};

declare global {
    /** A 64-bit integer. In JavaScript a number: a program that runs on giz without a fault stays below 2^53. */
    type i64 = number;
    type u64 = number;
    type i32 = number;
    type u32 = number;
    type i16 = number;
    type u16 = number;
    type i8 = number;
    type u8 = number;
    type f64 = number;
    type f32 = number;
    type f16 = number;
    type bool = boolean;
    type bytes = Uint8Array;
    type Vec<T> = T[];
    /** `T throws E` of a .giz file: a function that returns T or throws E. A call of it passes the failure on. */
    type Throws<T, E> = T;
    /** `mut T` of a .giz file: a parameter whose changes the caller sees. */
    type Mut<T> = T;
}
