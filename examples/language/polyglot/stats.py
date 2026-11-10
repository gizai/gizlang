# SPDX-FileCopyrightText: 2026 Giz Inc.
# SPDX-License-Identifier: Apache-2.0

# Python on the Gizlang VM: the program runs in the VM's interpreter and JIT.
import json

counts = {}
for word in "the cat and the dog".split():
    counts[word] = counts.get(word, 0) + 1
print(json.dumps(counts, sort_keys=True))
