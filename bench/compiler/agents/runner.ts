// Runs the hidden suite and the acceptance tests of changes 1..STAGE against
// the program, printing "ok NAME" or "fail NAME". A suite that cannot load
// prints nothing for its tests, and run.py counts them as failed.
const stage = Number(process.argv[2] ?? "0");
async function run(path: string, pick: (module: any) => Record<string, () => boolean>[]): Promise<void> {
    let groups: Record<string, () => boolean>[];
    try { groups = pick(await import(path)); } catch (error) { console.log("broken " + path + ": " + String(error).split("\n")[0]); return; }
    for (const group of groups) {
        for (const [name, test] of Object.entries(group)) {
            let passed = false;
            try { passed = test() === true; } catch { passed = false; }
            console.log((passed ? "ok " : "fail ") + name);
        }
    }
}
await run("./hidden.ts", (module) => [module.hidden]);
await run("./accept.ts", (module) => module.accept.slice(0, stage));
