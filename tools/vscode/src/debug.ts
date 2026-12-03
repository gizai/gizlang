// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Debugging: the debug adapter is `giz debug --dap`, the one adapter of every editor. It builds the `.giz` program of a
// launch with `giz build --debug` (DWARF for its lines and variables) and runs it under gdb (`gdb -i=dap`, gdb 14 or
// later) or lldb-dap. A failed build fails the launch with its message.
import * as path from "path";
import * as vscode from "vscode";

class Adapters implements vscode.DebugAdapterDescriptorFactory {
  constructor(private readonly giz: () => string) {}

  createDebugAdapterDescriptor(session: vscode.DebugSession): vscode.DebugAdapterDescriptor {
    const config = session.configuration;
    const debuggerCommand = config.debuggerPath || config.debugger;
    const args = debuggerCommand ? ["debug", "--dap", "--debugger", debuggerCommand] : ["debug", "--dap"];
    return new vscode.DebugAdapterExecutable(this.giz(), args);
  }
}

/** A launch of SOURCE, a `.giz` file. */
export function launchOf(source: vscode.Uri): vscode.DebugConfiguration {
  return { type: "gizlang", request: "launch", name: `Debug ${path.basename(source.fsPath)}`, program: source.fsPath };
}

class Configurations implements vscode.DebugConfigurationProvider {
  provideDebugConfigurations(): vscode.DebugConfiguration[] {
    return [{ type: "gizlang", request: "launch", name: "Debug Gizlang file", program: "${file}" }];
  }

  resolveDebugConfiguration(
    folder: vscode.WorkspaceFolder | undefined,
    config: vscode.DebugConfiguration,
  ): vscode.DebugConfiguration | undefined {
    // F5 with no launch.json: the open file.
    if (!config.type && !config.request && !config.name) {
      const editor = vscode.window.activeTextEditor;
      if (!editor || editor.document.languageId !== "gizlang") return undefined;
      config = launchOf(editor.document.uri);
    }
    const program = String(config.program ?? "");
    const cwd = config.cwd ?? folder?.uri.fsPath ?? (path.isAbsolute(program) ? path.dirname(program) : undefined);
    return { ...config, cwd, args: config.args ?? [] };
  }
}

export function registerDebugging(context: vscode.ExtensionContext, giz: () => string, file: (uri?: unknown) => vscode.Uri | undefined): void {
  context.subscriptions.push(
    vscode.debug.registerDebugConfigurationProvider("gizlang", new Configurations()),
    vscode.debug.registerDebugAdapterDescriptorFactory("gizlang", new Adapters(giz)),
    vscode.commands.registerCommand("gizlang.debugFile", (uri?: unknown) => {
      const source = file(uri);
      if (!source) return undefined;
      return vscode.debug.startDebugging(vscode.workspace.getWorkspaceFolder(source), launchOf(source));
    }),
  );
}
