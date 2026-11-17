// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import type { Props } from "gizapp";

export async function GET(props: Props): Promise<Response> { return Response.json({ id: props.params.get("id") }); }
