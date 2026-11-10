# SPDX-FileCopyrightText: 2026 Giz Inc.
# SPDX-License-Identifier: Apache-2.0

# Python on the Gizlang VM.
def counts(text: str) -> str:
    seen = {}
    for word in text.split():
        seen[word] = seen.get(word, 0) + 1
    return " ".join(f"{word}={n}" for word, n in sorted(seen.items()))
