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
let output: vscode.LogOutputChannel;

function settings() {
  return vscode.workspace.getConfiguration("gizlang");
}

// The native launcher the installer and the npm package put in ~/.giz/bin (GIZ_INSTALL elsewhere): on PATH the npm
// package's giz is a Node.js script that starts Node.js before every language server and task.
function giz(): string {
  const set = settings().get<string>("path", "");
  if (set !== "" && set !== "giz") return set;
  const native = path.join(process.env.GIZ_INSTALL || path.join(os.homedir(), ".giz"), "bin", "giz");
  return fs.existsSync(native) ? native : "giz";
}

async function startServer(context: vscode.ExtensionContext): Promise<void> {
  const args = settings().get<string[]>("server.args", ["lsp"]);
  const serverOptions: ServerOptions = { command: giz(), args };
  const clientOptions: LanguageClientOptions = {
    documentSelector: [{ scheme: "file", language: "gizlang" }, { scheme: "file", language: "ghtml" }],
    outputChannel: output,
    middleware,
  };
  client = new LanguageClient("gizlang", "Gizlang", serverOptions, clientOptions);
  context.subscriptions.push(client);
  await client.start();
}

async function stopServer(): Promise<void> {
  const running = client;
  client = undefined;
  if (running) await running.stop();
}

function activeFile(): string | undefined {
  const editor = vscode.window.activeTextEditor;
  if (!editor || editor.document.languageId !== "gizlang") return undefined;
  return editor.document.uri.fsPath;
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

function runOnActiveFile(command: string): () => Thenable<unknown> | undefined {
  return () => {
    const file = activeFile();
    if (!file) {
      vscode.window.showWarningMessage("Open a Gizlang file first.");
      return undefined;
    }
    return vscode.tasks.executeTask(gizTask(command, file));
  };
}

export async function activate(context: vscode.ExtensionContext): Promise<void> {
  output = vscode.window.createOutputChannel("Gizlang", { log: true });
  context.subscriptions.push(
    output,
    vscode.tasks.registerTaskProvider("giz", new GizTasks()),
    vscode.commands.registerCommand("gizlang.restartServer", async () => {
      await stopServer();
      await startServer(context);
    }),
    vscode.commands.registerCommand("gizlang.runFile", runOnActiveFile("run")),
    vscode.commands.registerCommand("gizlang.checkFile", runOnActiveFile("check")),
    vscode.commands.registerCommand("gizlang.testFile", runOnActiveFile("test")),
    vscode.commands.registerCommand("gizlang.showOutput", () => output.show(true)),
    vscode.workspace.onDidChangeConfiguration(async (change) => {
      if (change.affectsConfiguration("gizlang.path") || change.affectsConfiguration("gizlang.server")) {
        await stopServer();
        await startServer(context);
      }
    }),
  );
  registerTests(context, giz);
  registerEmbedded(context);
  registerDebugging(context, giz, () => output);
  await startServer(context);
}

export function deactivate(): Thenable<void> | undefined {
  return client?.stop();
}
