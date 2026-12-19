// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Debugging: the debug adapter is `vok debug --dap`, the one adapter of every editor. It builds the `.vok` program of a
// launch with `vok build --debug` (DWARF for its lines and variables) and runs it under gdb (`gdb -i=dap`, gdb 14 or
// later) or lldb-dap. A failed build fails the launch with its message.
import * as path from "path";
import * as vscode from "vscode";

class Adapters implements vscode.DebugAdapterDescriptorFactory {
  constructor(private readonly vok: () => string) {}

  createDebugAdapterDescriptor(session: vscode.DebugSession): vscode.DebugAdapterDescriptor {
    const config = session.configuration;
    const debuggerCommand = config.debuggerPath || config.debugger;
    const args = debuggerCommand ? ["debug", "--dap", "--debugger", debuggerCommand] : ["debug", "--dap"];
    return new vscode.DebugAdapterExecutable(this.vok(), args);
  }
}

/** A launch of SOURCE, a `.vok` file. */
export function launchOf(source: vscode.Uri): vscode.DebugConfiguration {
  return { type: "vok", request: "launch", name: `Debug ${path.basename(source.fsPath)}`, program: source.fsPath };
}

class Configurations implements vscode.DebugConfigurationProvider {
  provideDebugConfigurations(): vscode.DebugConfiguration[] {
    return [{ type: "vok", request: "launch", name: "Debug Vok file", program: "${file}" }];
  }

  resolveDebugConfiguration(
    folder: vscode.WorkspaceFolder | undefined,
    config: vscode.DebugConfiguration,
  ): vscode.DebugConfiguration | undefined {
    // F5 with no launch.json: the open file.
    if (!config.type && !config.request && !config.name) {
      const editor = vscode.window.activeTextEditor;
      if (!editor || editor.document.languageId !== "vok") return undefined;
      config = launchOf(editor.document.uri);
    }
    const program = String(config.program ?? "");
    const cwd = config.cwd ?? folder?.uri.fsPath ?? (path.isAbsolute(program) ? path.dirname(program) : undefined);
    return { ...config, cwd, args: config.args ?? [] };
  }
}

export function registerDebugging(context: vscode.ExtensionContext, vok: () => string, file: (uri?: unknown) => vscode.Uri | undefined): void {
  context.subscriptions.push(
    vscode.debug.registerDebugConfigurationProvider("vok", new Configurations()),
    vscode.debug.registerDebugAdapterDescriptorFactory("vok", new Adapters(vok)),
    vscode.commands.registerCommand("vok.debugFile", (uri?: unknown) => {
      const source = file(uri);
      if (!source) return undefined;
      return vscode.debug.startDebugging(vscode.workspace.getWorkspaceFolder(source), launchOf(source));
    }),
  );
}
