// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// vokapp on Node, Bun and Deno: the package's main module, whose `app(...).listen(port)` first compiles the pages folder
// beside the program (`node app.ts`) into .vokapp/ with the VHTML compiler (tools/cli/vhtml.vok javascriptSite), then serves
// its site. On vok the build passes the site to `app` instead (tools/cli/sources.vok vokappApp). Vok has no dynamic
// import, so this file is JavaScript.
import * as path from "node:path";
import { pathToFileURL } from "node:url";
import { ambient } from "vok/system";
import * as Start from "../_vok_lib_app__start.js";
import { javascriptSite } from "../_vok_lib_tools__cli__vhtml.js";

export * from "../_vok_lib_app.js";

// The generated code reads the ambient System as the free name `sys` (compiler/projection.vok prints it as written), and a
// free name in a module finds only the global object. The name is bound here, before any app runs.
globalThis.sys = ambient();

/** The app of OPTIONS over the pages folder beside the program. */
export function app(options = undefined, site = undefined) {
    return {
        async listen(port = 8080) {
            if (site !== undefined) return Start.App$listen(Start.app(options, site), port);
            const folder = path.dirname(path.resolve(process.argv[1]));
            const routes = await javascriptSite(folder);
            if (routes === "") { return Start.App$listen(Start.app(options), port); }
            const found = await import(pathToFileURL(routes).href);
            return Start.App$listen(Start.app(options, found.site), port);
        },
    };
}
