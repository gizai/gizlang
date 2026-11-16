// Node's path, url, fs, crypto and zlib modules give the same answers on giz as on Node and Bun.
import { basename, dirname, extname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { existsSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, statSync, watch, writeFileSync, type FSWatcher } from "node:fs";
import { createHash } from "node:crypto";
import { gzipSync } from "node:zlib";

console.log(join("a", "b/../c", "d.ts"), dirname("/a/b/c"), basename("/x/page.ghtml", ".ghtml"), extname("a/b.tar.gz"));
console.log(relative("/a/b", "/a/c/d"), resolve("/a", "b", "../c"));
console.log(fileURLToPath("file:///tmp/a%20b.txt"), pathToFileURL("/tmp/a b.txt").href);

// Scratch folders go under TMPDIR, one a process: in the case's own folder, a suite that copied the folder at that
// moment (tests/language/hosts) met a file that was gone.
const scratch = join(process.env.TMPDIR ?? "/tmp", `node-modules-${process.pid}`);
mkdirSync(scratch, { recursive: true });
const folder = join(scratch, "case");
rmSync(folder, { recursive: true, force: true });
mkdirSync(join(folder, "deep", "er"), { recursive: true });
writeFileSync(join(folder, "one.txt"), "first");
renameSync(join(folder, "one.txt"), join(folder, "two.txt"));
console.log(readdirSync(folder).toSorted((a, b) => a.localeCompare(b)).join(","), statSync(join(folder, "deep")).isDirectory(), statSync(join(folder, "two.txt")).isFile());
console.log(readFileSync(join(folder, "two.txt"), "utf8"), statSync(join(folder, "two.txt")).size);
rmSync(folder, { recursive: true });
console.log(existsSync(folder));

console.log(createHash("sha256").update("ab").update("c").digest("hex"));
console.log(createHash("sha1").update("abc").digest("base64"));
const packed = gzipSync("hello hello hello");
console.log(packed[0], packed[1], process.pid > 0);
console.log(basename(process.argv[1]), process.argv.length >= 2);

const watched = join(scratch, "watch");
rmSync(watched, { recursive: true, force: true });
mkdirSync(watched);
const heard: string[] = [];
const watcher: FSWatcher = watch(watched, (_event, name) => { heard.push(String(name ?? "")); });
writeFileSync(join(watched, "saved.txt"), "x");
setTimeout(() => {
    watcher.close();
    rmSync(scratch, { recursive: true });
    console.log(heard.includes("saved.txt"));
}, 300);
