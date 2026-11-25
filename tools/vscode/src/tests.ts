// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import { spawn } from "child_process";
import * as path from "path";
import * as vscode from "vscode";
import { launchOf } from "./debug";

// The Test Explorer: the tests of a `*.test.giz` file are its symbols whose detail is "test", the kind that the
// compiler's outline gives through the language server. No second test rule lives here. A run runs
// `giz test --json FILE` once for each file: one JSON line with each test's status, time, failure and line.

/** One test of `giz test --json` (tools/cli/test.giz TestResult). */
type Result = { name: string; status: string; ms: number; message: string; line: number };
/** One file of `giz test --json`: its tests, or the error that kept them from running. */
type FileRun = { tests: Result[]; error: string };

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

  // A file's tests are read when it is expanded or run, not when the workspace opens: each read checks the file.
  async function load(uri: vscode.Uri): Promise<void> {
    const item = fileItem(uri);
    const symbols = await vscode.commands.executeCommand<vscode.DocumentSymbol[] | undefined>(
      "vscode.executeDocumentSymbolProvider",
      uri,
    );
    const children: vscode.TestItem[] = [];
    for (const symbol of symbols ?? []) {
      if (symbol.detail !== "test") continue;
      const test = controller.createTestItem(`${uri.toString()}#${symbol.name}`, symbol.name, uri);
      test.range = symbol.selectionRange;
      children.push(test);
    }
    item.children.replace(children);
  }

  controller.resolveHandler = async (item) => {
    if (item) {
      if (item.uri) await load(item.uri);
      return;
    }
    for (const uri of await vscode.workspace.findFiles("**/*.test.giz", "**/node_modules/**")) fileItem(uri);
  };

  const watcher = vscode.workspace.createFileSystemWatcher("**/*.test.giz");
  context.subscriptions.push(
    watcher,
    watcher.onDidCreate((uri) => fileItem(uri)),
    watcher.onDidDelete((uri) => controller.items.delete(uri.toString())),
    vscode.workspace.onDidSaveTextDocument((doc) => {
      if (doc.uri.fsPath.endsWith(".test.giz")) void load(doc.uri);
    }),
  );

  /** The tests REQUEST asks for, by file. */
  async function selected(request: vscode.TestRunRequest): Promise<Map<vscode.Uri, vscode.TestItem[]>> {
    const files = new Map<string, { uri: vscode.Uri; tests: vscode.TestItem[] }>();
    const wanted: vscode.TestItem[] = [];
    if (request.include) request.include.forEach((item) => wanted.push(item));
    else controller.items.forEach((item) => wanted.push(item));
    for (const item of wanted) {
      const file = item.parent ?? item;
      if (!file.uri) continue;
      if (!item.parent) await load(file.uri);
      const tests: vscode.TestItem[] = [];
      if (item.parent) tests.push(item);
      else item.children.forEach((child) => tests.push(child));
      const entry = files.get(file.id) ?? { uri: file.uri, tests: [] };
      entry.tests.push(...tests.filter((test) => !request.exclude?.includes(test)));
      files.set(file.id, entry);
    }
    return new Map([...files.values()].map((entry) => [entry.uri, entry.tests]));
  }

  controller.createRunProfile("Run", vscode.TestRunProfileKind.Run, async (request, token) => {
    const run = controller.createTestRun(request);
    for (const [uri, tests] of await selected(request)) {
      if (token.isCancellationRequested) break;
      tests.forEach((test) => run.started(test));
      const result = await runFile(giz(), uri.fsPath, token);
      if (result.error !== "") run.appendOutput(result.error.replace(/\r?\n/g, "\r\n") + "\r\n");
      for (const test of tests) {
        // A test inside `describe` is named by its labels joined with " > "; the outline names it by its own label.
        const found = result.tests.find((t) => t.name === test.label || t.name.endsWith(` > ${test.label}`));
        if (!found) {
          run.errored(test, new vscode.TestMessage(result.error || "giz test did not report this test"));
        } else if (found.status === "failed") {
          const message = new vscode.TestMessage(found.message);
          if (found.line > 0) message.location = new vscode.Location(uri, new vscode.Position(found.line - 1, 0));
          run.failed(test, message, found.ms);
        } else if (found.status === "passed" || found.status === "cached") {
          run.passed(test, found.ms);
        } else {
          run.skipped(test);
        }
      }
    }
    run.end();
  }, true);

  // Debug a test: the file under the debugger (`giz debug --dap`), with its breakpoints.
  controller.createRunProfile("Debug", vscode.TestRunProfileKind.Debug, async (request) => {
    for (const uri of (await selected(request)).keys()) {
      await vscode.debug.startDebugging(vscode.workspace.getWorkspaceFolder(uri), launchOf(uri));
    }
  });
}

function runFile(giz: string, file: string, token: vscode.CancellationToken): Promise<FileRun> {
  return new Promise((resolve) => {
    const child = spawn(giz, ["test", "--json", path.basename(file)], { cwd: path.dirname(file) });
    let output = "";
    let errors = "";
    child.stdout.on("data", (data) => (output += data.toString()));
    child.stderr.on("data", (data) => (errors += data.toString()));
    const cancel = token.onCancellationRequested(() => child.kill());
    const done = () => {
      cancel.dispose();
      const line = output.split("\n").find((l) => l.startsWith("{"));
      if (!line) return resolve({ tests: [], error: (errors + output).trim() || "giz test wrote no result" });
      // A line that is no JSON (a program's own output) is the run's error: the throw left the promise open for good.
      let told: FileRun;
      try { told = JSON.parse(line) as FileRun; } catch { return resolve({ tests: [], error: (errors + output).trim() }); }
      resolve({ tests: told.tests, error: [told.error, errors.trim()].filter((s) => s !== "").join("\n") });
    };
    child.on("close", done);
    child.on("error", (error) => {
      errors += `${error.message}\n`;
      done();
    });
  });
}
