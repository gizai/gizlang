// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import type { Props } from "@giz/app";

/** /private answers 403 before any page runs. */
export async function before(props: Props): Promise<Response | undefined> {
    return props.url.pathname === "/private" ? new Response("no", { status: 403 }) : undefined;
}
