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
  return vscode.workspace.getConfiguration("vok");
}

// The installed toolchain, ~/.giz/bin/vok (VOK_INSTALL elsewhere), where the installer and the npm package's first
// Vok command put it; else vok on PATH. The npm package's vok would start Node.js before every server and task.
function vok(): string {
  const set = settings().get<string>("path", "");
  if (set !== "" && set !== "vok") return set;
  const program = process.platform === "win32" ? "vok.exe" : "vok";
  const native = path.join(process.env.VOK_INSTALL || path.join(os.homedir(), ".vok"), "bin", program);
  return fs.existsSync(native) ? native : "vok";
}

/** Starts vok lsp, after it stops the one that runs: the one path of the first start, the restart command and a
 * changed setting. */
async function startServer(): Promise<void> {
  const running = client;
  client = undefined;
  if (running) await running.stop();
  watcher?.dispose();
  watcher = vscode.workspace.createFileSystemWatcher("**/*.{vok,vhtml}");
  const args = settings().get<string[]>("server.args", ["lsp"]);
  const serverOptions: ServerOptions = { command: vok(), args };
  const clientOptions: LanguageClientOptions = {
    documentSelector: [{ scheme: "file", language: "vok" }, { scheme: "file", language: "vhtml" }],
    // A file that changes outside the editor (a git checkout, a generator) is checked again with its importers.
    synchronize: { fileEvents: watcher },
    outputChannel: output,
    middleware: middleware(() => client),
  };
  const started = new LanguageClient("vok", "Vok", serverOptions, clientOptions);
  try {
    await started.start();
    client = started;
  } catch (error) {
    // Without vok the rest of the extension still works (highlighting, snippets); say how to fix the command.
    const choice = await vscode.window.showErrorMessage(
      `Cannot start the Vok language server (${vok()} ${args.join(" ")}): ${error instanceof Error ? error.message : error}`,
      "Set vok.path",
      "Show Output",
    );
    if (choice === "Set vok.path") void vscode.commands.executeCommand("workbench.action.openSettings", "vok.path");
    if (choice === "Show Output") output.show(true);
  }
}

/** The `.vok` file of a command: the URI that a code lens or a menu passes, else the active editor's file. */
function fileOf(uri?: unknown): vscode.Uri | undefined {
  if (uri instanceof vscode.Uri) return uri;
  if (typeof uri === "string") return vscode.Uri.parse(uri);
  const editor = vscode.window.activeTextEditor;
  if (editor && editor.document.languageId === "vok") return editor.document.uri;
  vscode.window.showWarningMessage("Open a Vok file first.");
  return undefined;
}

function vokTask(command: string, file: string | undefined, args: string[] = []): vscode.Task {
  const folder = file ? vscode.workspace.getWorkspaceFolder(vscode.Uri.file(file)) : vscode.workspace.workspaceFolders?.[0];
  const parts = [command, ...(file ? [file] : []), ...args];
  const execution = new vscode.ShellExecution(vok(), parts);
  const task = new vscode.Task(
    { type: "vok", command, file, args },
    folder ?? vscode.TaskScope.Workspace,
    `${command}${file ? " " + path.basename(file) : ""}`,
    "vok",
    execution,
    command === "run" ? [] : "$vok",
  );
  task.presentationOptions = { reveal: vscode.TaskRevealKind.Always, clear: true };
  if (command === "build") task.group = vscode.TaskGroup.Build;
  if (command === "test") task.group = vscode.TaskGroup.Test;
  return task;
}

class VokTasks implements vscode.TaskProvider {
  provideTasks(): vscode.Task[] {
    return ["check", "test", "build"].map((command) => vokTask(command, undefined));
  }
  resolveTask(task: vscode.Task): vscode.Task | undefined {
    const definition = task.definition as { command?: string; file?: string; args?: string[] };
    if (!definition.command) return undefined;
    return vokTask(definition.command, definition.file, definition.args);
  }
}

/** The command that runs `vok COMMAND` on a file (fileOf) as a task. */
function onFile(command: string): (uri?: unknown) => Thenable<unknown> | undefined {
  return (uri?: unknown) => {
    const file = fileOf(uri);
    return file ? vscode.tasks.executeTask(vokTask(command, file.fsPath)) : undefined;
  };
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  output = vscode.window.createOutputChannel("Vok", { log: true });
  context.subscriptions.push(
    output,
    vscode.tasks.registerTaskProvider("vok", new VokTasks()),
    vscode.commands.registerCommand("vok.restartServer", startServer),
    vscode.commands.registerCommand("vok.runFile", onFile("run")),
    vscode.commands.registerCommand("vok.checkFile", onFile("check")),
    vscode.commands.registerCommand("vok.testFile", onFile("test")),
    vscode.commands.registerCommand("vok.showOutput", () => output.show(true)),
    vscode.workspace.onDidChangeConfiguration((change) => {
      if (change.affectsConfiguration("vok.path") || change.affectsConfiguration("vok.server")) void startServer();
    }),
  );
  registerTests(context, vok);
  registerEmbedded(context, () => client);
  registerDebugging(context, vok, fileOf);
  await startServer();
}

export function deactivate(): Thenable<void> | undefined {
  watcher?.dispose();
  watcher = undefined;
  return client?.stop();
}
