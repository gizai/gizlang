// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import * as fs from "fs";
import * as os from "os";
import * as path from "path";
import * as vscode from "vscode";
import { LanguageClient, LanguageClientOptions, ServerOptions } from "vscode-languageclient/node";
import { registerDebugging } from "./debug";
import { middleware, registerEmbedded } from "./embedded";
import { registerTests } from "./tests";

let client: LanguageClient | undefined;
let watcher: vscode.FileSystemWatcher | undefined;
let output: vscode.LogOutputChannel;

function settings() {
  return vscode.workspace.getConfiguration("gizlang");
}

// The toolchain, gizlang, in ~/.giz/bin (GIZ_INSTALL elsewhere), where the installer and the npm package's first
// Gizlang command put it; else gizlang on PATH. The npm package's giz would start Node.js before every server and task.
function giz(): string {
  const set = settings().get<string>("path", "");
  if (set !== "" && set !== "gizlang") return set;
  const program = process.platform === "win32" ? "giz.exe" : "gizlang";
  const native = path.join(process.env.GIZ_INSTALL || path.join(os.homedir(), ".giz"), "bin", program);
  return fs.existsSync(native) ? native : (process.platform === "win32" ? "giz" : "gizlang");
}

/** Starts giz lsp, after it stops the one that runs: the one path of the first start, the restart command and a
 * changed setting. */
async function startServer(): Promise<void> {
  const running = client;
  client = undefined;
  if (running) await running.stop();
  watcher?.dispose();
  watcher = vscode.workspace.createFileSystemWatcher("**/*.{giz,ghtml}");
  const args = settings().get<string[]>("server.args", ["lsp"]);
  const serverOptions: ServerOptions = { command: giz(), args };
  const clientOptions: LanguageClientOptions = {
    documentSelector: [{ scheme: "file", language: "gizlang" }, { scheme: "file", language: "ghtml" }],
    // A file that changes outside the editor (a git checkout, a generator) is checked again with its importers.
    synchronize: { fileEvents: watcher },
    outputChannel: output,
    middleware: middleware(() => client),
  };
  const started = new LanguageClient("gizlang", "Gizlang", serverOptions, clientOptions);
  try {
    await started.start();
    client = started;
  } catch (error) {
    // Without giz the rest of the extension still works (highlighting, snippets); say how to fix the command.
    const choice = await vscode.window.showErrorMessage(
      `Cannot start the Gizlang language server (${giz()} ${args.join(" ")}): ${error instanceof Error ? error.message : error}`,
      "Set gizlang.path",
      "Show Output",
    );
    if (choice === "Set gizlang.path") void vscode.commands.executeCommand("workbench.action.openSettings", "gizlang.path");
    if (choice === "Show Output") output.show(true);
  }
}

/** The `.giz` file of a command: the URI that a code lens or a menu passes, else the active editor's file. */
function fileOf(uri?: unknown): vscode.Uri | undefined {
  if (uri instanceof vscode.Uri) return uri;
  if (typeof uri === "string") return vscode.Uri.parse(uri);
  const editor = vscode.window.activeTextEditor;
  if (editor && editor.document.languageId === "gizlang") return editor.document.uri;
  vscode.window.showWarningMessage("Open a Gizlang file first.");
  return undefined;
}

function gizTask(command: string, file: string | undefined, args: string[] = []): vscode.Task {
  const folder = file ? vscode.workspace.getWorkspaceFolder(vscode.Uri.file(file)) : vscode.workspace.workspaceFolders?.[0];
  const parts = [command, ...(file ? [file] : []), ...args];
  const execution = new vscode.ShellExecution(giz(), parts);
  const task = new vscode.Task(
    { type: "giz", command, file, args },
    folder ?? vscode.TaskScope.Workspace,
    `${command}${file ? " " + path.basename(file) : ""}`,
    "giz",
    execution,
    command === "run" ? [] : "$gizlang",
  );
  task.presentationOptions = { reveal: vscode.TaskRevealKind.Always, clear: true };
  if (command === "build") task.group = vscode.TaskGroup.Build;
  if (command === "test") task.group = vscode.TaskGroup.Test;
  return task;
}

class GizTasks implements vscode.TaskProvider {
  provideTasks(): vscode.Task[] {
    return ["check", "test", "build"].map((command) => gizTask(command, undefined));
  }
  resolveTask(task: vscode.Task): vscode.Task | undefined {
    const definition = task.definition as { command?: string; file?: string; args?: string[] };
    if (!definition.command) return undefined;
    return gizTask(definition.command, definition.file, definition.args);
  }
}

/** The command that runs `giz COMMAND` on a file (fileOf) as a task. */
function onFile(command: string): (uri?: unknown) => Thenable<unknown> | undefined {
  return (uri?: unknown) => {
    const file = fileOf(uri);
    return file ? vscode.tasks.executeTask(gizTask(command, file.fsPath)) : undefined;
  };
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  output = vscode.window.createOutputChannel("Gizlang", { log: true });
  context.subscriptions.push(
    output,
    vscode.tasks.registerTaskProvider("giz", new GizTasks()),
    vscode.commands.registerCommand("gizlang.restartServer", startServer),
    vscode.commands.registerCommand("gizlang.runFile", onFile("run")),
    vscode.commands.registerCommand("gizlang.checkFile", onFile("check")),
    vscode.commands.registerCommand("gizlang.testFile", onFile("test")),
    vscode.commands.registerCommand("gizlang.showOutput", () => output.show(true)),
    vscode.workspace.onDidChangeConfiguration((change) => {
      if (change.affectsConfiguration("gizlang.path") || change.affectsConfiguration("gizlang.server")) void startServer();
    }),
  );
  registerTests(context, giz);
  registerEmbedded(context, () => client);
  registerDebugging(context, giz, fileOf);
  await startServer();
}

export function deactivate(): Thenable<void> | undefined {
  watcher?.dispose();
  watcher = undefined;
  return client?.stop();
}
