// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Debugging: a `gizlang` launch builds the file with `giz build --debug` (DWARF for its .giz lines and variables), then
// runs it under gdb's Debug Adapter Protocol mode (`gdb -i=dap`, gdb 14 or later) or under lldb-dap.
import { ChildProcess, execFile, spawn } from "child_process";
import * as os from "os";
import * as path from "path";
import * as vscode from "vscode";

type Message = { seq?: number; type: string; command?: string; [key: string]: unknown };

// gdb 15 starts the program at `launch`, before VS Code has sent the breakpoints, so a breakpoint near the start was
// missed. This adapter holds `launch` until `configurationDone` and then sends both, as the protocol intends.
class GdbAdapter implements vscode.DebugAdapter {
  private readonly sent = new vscode.EventEmitter<vscode.DebugProtocolMessage>();
  readonly onDidSendMessage = this.sent.event;
  private readonly gdb: ChildProcess;
  private buffer = Buffer.alloc(0);
  private held: Message | undefined;
  private configured = false;

  constructor(command: string) {
    this.gdb = spawn(command, ["-q", "-i=dap"], { stdio: ["pipe", "pipe", "pipe"] });
    this.gdb.stdout!.on("data", (data: Buffer) => this.read(data));
    this.gdb.stderr!.on("data", (data: Buffer) =>
      this.sent.fire({ type: "event", event: "output", body: { category: "stderr", output: data.toString() } }),
    );
    this.gdb.on("error", (error) =>
      this.sent.fire({
        type: "event",
        event: "output",
        body: { category: "stderr", output: `Cannot start ${command}: ${error.message}\n` },
      }),
    );
    this.gdb.on("exit", () => this.sent.fire({ type: "event", event: "terminated" }));
  }

  private read(data: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, data]);
    for (;;) {
      const end = this.buffer.indexOf("\r\n\r\n");
      if (end < 0) return;
      const length = Number(/Content-Length: *(\d+)/i.exec(this.buffer.subarray(0, end).toString())?.[1] ?? -1);
      if (length < 0 || this.buffer.length < end + 4 + length) return;
      const body = this.buffer.subarray(end + 4, end + 4 + length).toString();
      this.buffer = this.buffer.subarray(end + 4 + length);
      this.sent.fire(JSON.parse(body));
    }
  }

  private write(message: Message): void {
    const body = Buffer.from(JSON.stringify(message));
    this.gdb.stdin!.write(`Content-Length: ${body.length}\r\n\r\n`);
    this.gdb.stdin!.write(body);
  }

  handleMessage(message: vscode.DebugProtocolMessage): void {
    const request = message as Message;
    if (request.type === "request" && request.command === "launch" && !this.configured) {
      this.held = request;
      return;
    }
    if (request.type === "request" && request.command === "configurationDone") {
      this.configured = true;
      if (this.held) this.write(this.held);
      this.held = undefined;
    }
    this.write(request);
  }

  dispose(): void {
    this.gdb.kill();
    this.sent.dispose();
  }
}

class Adapters implements vscode.DebugAdapterDescriptorFactory {
  createDebugAdapterDescriptor(session: vscode.DebugSession): vscode.DebugAdapterDescriptor {
    const config = session.configuration;
    if (config.debugger === "lldb-dap") return new vscode.DebugAdapterExecutable(config.debuggerPath || "lldb-dap");
    return new vscode.DebugAdapterInlineImplementation(new GdbAdapter(config.debuggerPath || "gdb"));
  }
}

class Configurations implements vscode.DebugConfigurationProvider {
  constructor(
    private readonly giz: () => string,
    private readonly output: () => vscode.LogOutputChannel,
  ) {}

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
      return { type: "gizlang", request: "launch", name: "Debug Gizlang file", program: editor.document.uri.fsPath };
    }
    return config;
  }

  async resolveDebugConfigurationWithSubstitutedVariables(
    folder: vscode.WorkspaceFolder | undefined,
    config: vscode.DebugConfiguration,
  ): Promise<vscode.DebugConfiguration | undefined> {
    const source = String(config.program ?? "");
    if (!source.endsWith(".giz")) {
      vscode.window.showErrorMessage("Set `program` to the .giz file to debug.");
      return undefined;
    }
    const cwd = config.cwd ?? folder?.uri.fsPath ?? path.dirname(source);
    const folderOfBuilds = path.join(os.tmpdir(), "gizlang-debug");
    const binary = path.join(folderOfBuilds, path.basename(source, ".giz"));
    const log = this.output();
    log.info(`giz build --debug ${source} -o ${binary}`);
    const built = await vscode.window.withProgress(
      { location: vscode.ProgressLocation.Window, title: `Building ${path.basename(source)} for debugging` },
      () =>
        new Promise<string | undefined>((resolve) => {
          execFile(this.giz(), ["build", "--debug", source, "-o", binary], { cwd }, (error, stdout, stderr) => {
            if (stdout) log.info(stdout.trimEnd());
            if (stderr) log.warn(stderr.trimEnd());
            resolve(error ? stderr || error.message : undefined);
          });
        }),
    );
    if (built !== undefined) {
      log.show(true);
      vscode.window.showErrorMessage(`giz build --debug failed: ${built.split("\n")[0]}`);
      return undefined;
    }
    return { ...config, program: binary, cwd, args: config.args ?? [] };
  }
}

export function registerDebugging(
  context: vscode.ExtensionContext,
  giz: () => string,
  output: () => vscode.LogOutputChannel,
): void {
  context.subscriptions.push(
    vscode.debug.registerDebugConfigurationProvider("gizlang", new Configurations(giz, output)),
    vscode.debug.registerDebugAdapterDescriptorFactory("gizlang", new Adapters()),
    vscode.commands.registerCommand("gizlang.debugFile", () => {
      const editor = vscode.window.activeTextEditor;
      if (!editor || editor.document.languageId !== "gizlang") {
        vscode.window.showWarningMessage("Open a Gizlang file first.");
        return undefined;
      }
      return vscode.debug.startDebugging(vscode.workspace.getWorkspaceFolder(editor.document.uri), {
        type: "gizlang",
        request: "launch",
        name: "Debug Gizlang file",
        program: editor.document.uri.fsPath,
      });
    }),
  );
}
