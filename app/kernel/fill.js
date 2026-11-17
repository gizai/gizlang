// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

t=>{const d=t.ownerDocument,e=d.querySelector('[data-k="'+CSS.escape(t.dataset.fill)+'"]'),s=t.nextElementSibling;if(e)e.replaceWith(t.content);if(s&&s.localName=="script")s.remove();t.remove()}