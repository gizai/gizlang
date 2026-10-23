import { spawn } from "child_process";
import * as path from "path";
import * as vscode from "vscode";

// The Test Explorer: each `export function test...` and each vitest `test("name", ...)` (or `it`) of a `*.test.giz`
// file is a test. A run runs `giz test FILE` once for each file; its output is the file's line (`✓ FILE  N passed` or
// `✗ FILE  N failed, ...`), then each failed test (`  ✗ NAME  CODE`, then its indented trace), so every other test of the
// file passed.

const TEST = /^export\s+(?:async\s+)?function\s+(test\w*)\s*\(/;
const VITEST = /^\s*(?:test|it)(?:\.only)?\(\s*(["'])(.*?)\1\s*,/;
const FAILED = /^  ✗ (.+?)  (.*)$/;
const SUMMARY = /^[✓✗] \S.*  /;
const SITE = /\(([^():]+\.test\.giz):(\d+)\)/;

export function registerTests(context: vscode.ExtensionContext, giz: () => string): void {
  const controller = vscode.tests.createTestController("gizlang", "Gizlang");
  context.subscriptions.push(controller);

  function fileItem(uri: vscode.Uri): vscode.TestItem {
    const existing = controller.items.get(uri.toString());
    if (existing) return existing;
    const item = controller.createTestItem(uri.toString(), path.basename(uri.fsPath), uri);
    item.canResolveChildren = true;
    controller.items.add(item);
    return item;
  }

  function parse(item: vscode.TestItem, text: string): void {
    const children: vscode.TestItem[] = [];
    text.split("\n").forEach((line, index) => {
      const found = TEST.exec(line);
      const named = VITEST.exec(line);
      const label = found ? found[1] : named ? named[2] : undefined;
      if (label === undefined || !item.uri) return;
      const test = controller.createTestItem(`${item.uri.toString()}#${label}`, label, item.uri);
      test.range = new vscode.Range(index, 0, index, line.length);
      children.push(test);
    });
    item.children.replace(children);
  }

  async function load(uri: vscode.Uri): Promise<void> {
    const open = vscode.workspace.textDocuments.find((doc) => doc.uri.toString() === uri.toString());
    const text = open ? open.getText() : Buffer.from(await vscode.workspace.fs.readFile(uri)).toString("utf8");
    parse(fileItem(uri), text);
  }

  controller.resolveHandler = async (item) => {
    if (item) {
      if (item.uri) await load(item.uri);
      return;
    }
    for (const uri of await vscode.workspace.findFiles("**/*.test.giz", "**/node_modules/**")) await load(uri);
  };

  const watcher = vscode.workspace.createFileSystemWatcher("**/*.test.giz");
  context.subscriptions.push(
    watcher,
    watcher.onDidCreate((uri) => load(uri)),
    watcher.onDidChange((uri) => load(uri)),
    watcher.onDidDelete((uri) => controller.items.delete(uri.toString())),
    vscode.workspace.onDidChangeTextDocument((change) => {
      if (change.document.uri.fsPath.endsWith(".test.giz")) parse(fileItem(change.document.uri), change.document.getText());
    }),
  );

  controller.createRunProfile("Run", vscode.TestRunProfileKind.Run, async (request, token) => {
    const run = controller.createTestRun(request);
    const files = new Map<string, vscode.TestItem[]>();
    const wanted: vscode.TestItem[] = [];
    if (request.include) request.include.forEach((item) => wanted.push(item));
    else controller.items.forEach((item) => wanted.push(item));
    for (const item of wanted) {
      const file = item.parent ?? item;
      if (file.uri) await load(file.uri);
      const tests: vscode.TestItem[] = [];
      if (item.parent) tests.push(item);
      else item.children.forEach((child) => tests.push(child));
      const key = file.uri!.fsPath;
      files.set(key, [...(files.get(key) ?? []), ...tests.filter((test) => !request.exclude?.includes(test))]);
    }
    for (const [file, tests] of files) {
      if (token.isCancellationRequested) break;
      tests.forEach((test) => run.started(test));
      const result = await runFile(giz(), file, token);
      run.appendOutput(result.output.replace(/\r?\n/g, "\r\n"));
      for (const test of tests) {
        const failure = result.failures.get(test.label);
        if (failure) {
          const message = new vscode.TestMessage(failure.text);
          if (failure.line > 0 && test.uri) message.location = new vscode.Location(test.uri, new vscode.Position(failure.line - 1, 0));
          run.failed(test, message);
        } else if (result.finished) {
          run.passed(test);
        } else {
          run.errored(test, new vscode.TestMessage(result.output.trim() || "giz test ended without a summary"));
        }
      }
    }
    run.end();
  }, true);
}

type Failure = { text: string; line: number };
type FileRun = { output: string; failures: Map<string, Failure>; finished: boolean };

function runFile(giz: string, file: string, token: vscode.CancellationToken): Promise<FileRun> {
  return new Promise((resolve) => {
    const child = spawn(giz, ["test", path.basename(file)], { cwd: path.dirname(file) });
    let output = "";
    child.stdout.on("data", (data) => (output += data.toString()));
    child.stderr.on("data", (data) => (output += data.toString()));
    token.onCancellationRequested(() => child.kill());
    const done = () => resolve(parseRun(output));
    child.on("close", done);
    child.on("error", (error) => {
      output += `${error.message}\n`;
      done();
    });
  });
}

export function parseRun(output: string): FileRun {
  const failures = new Map<string, Failure>();
  let finished = false;
  let current: { name: string; failure: Failure } | undefined;
  for (const line of output.split(/\r?\n/)) {
    const failed = FAILED.exec(line);
    if (failed) {
      current = { name: failed[1], failure: { text: line, line: 0 } };
      failures.set(current.name, current.failure);
      continue;
    }
    if (current && line.startsWith("    ")) {
      current.failure.text += `\n${line.trim()}`;
      const site = SITE.exec(line);
      if (site && current.failure.line === 0) current.failure.line = Number(site[2]);
      continue;
    }
    current = undefined;
    if (SUMMARY.test(line.trim())) finished = true;
  }
  return { output, failures, finished };
}
