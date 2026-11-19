// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import * as vscode from "vscode";
import { BaseLanguageClient, Middleware } from "vscode-languageclient";

// A `.ghtml` file is HTML with Gizlang in its `<script>` and in `{}` holes, and CSS in its `<style>`. `giz lsp` answers for
// the Gizlang, the components and the directives; the HTML and the CSS go to the editor's own HTML and CSS language
// features, through a virtual document that keeps that language and blanks the rest, so every offset stays where it is.

const SCHEME = "gizlang-embedded";
type Region = "code" | "tag" | "attribute" | "text" | "style";
type Language = "html" | "css";

const virtual = new Map<string, string>();

/** The answer of giz lsp to METHOD about DOCUMENT with PARAMS (tools/lsp/main.giz): one scanner of `.ghtml`, the
 * server's. */
function ask<T>(client: BaseLanguageClient, method: string, document: vscode.TextDocument, params: object): Promise<T> {
  return client.sendRequest<T>(method, { textDocument: { uri: client.code2ProtocolConverter.asUri(document.uri) }, ...params });
}

/** Where POSITION of a `.ghtml` DOCUMENT is (`gizlang/place`). */
async function placeAt(client: BaseLanguageClient | undefined, document: vscode.TextDocument, position: vscode.Position): Promise<Region> {
  if (!client) return "code";
  return (await ask<{ place: Region }>(client, "gizlang/place", document, { position: client.code2ProtocolConverter.asPosition(position) })).place;
}

/** The virtual document of DOCUMENT in LANGUAGE for the editor's own language features: the file with only what
 * LANGUAGE reads, the rest blank, so every position stays (`gizlang/embedded`). Its URI carries the version, so the
 * editor reads each version once; the map keeps only the last one of each document. */
async function embedded(client: BaseLanguageClient, document: vscode.TextDocument, language: Language): Promise<vscode.Uri> {
  const kept = `/${language}${document.uri.path}.${language}`;
  virtual.set(kept, (await ask<{ text: string }>(client, "gizlang/embedded", document, { language })).text);
  return vscode.Uri.from({ scheme: SCHEME, path: kept, query: document.version.toString() });
}

/** The language of the editor that answers at POSITION of DOCUMENT beside giz lsp, and its virtual document; none in
 * Gizlang code, outside a `.ghtml` file and without a server. */
async function other(
  client: BaseLanguageClient | undefined,
  document: vscode.TextDocument,
  position: vscode.Position,
): Promise<vscode.Uri | undefined> {
  if (!client || document.languageId !== "ghtml") return undefined;
  const region = await placeAt(client, document, position);
  if (region === "code") return undefined;
  return embedded(client, document, region === "style" ? "css" : "html");
}

/** The language client's middleware: completion and hover outside the Gizlang of a `.ghtml` file ask the editor's
 * HTML or CSS features too, beside giz lsp's components and directives. CLIENT is the running client. */
export function middleware(client: () => BaseLanguageClient | undefined): Middleware {
  return {
    async provideCompletionItem(document, position, context, token, next) {
      const ours = await next(document, position, context, token);
      const there = await other(client(), document, position);
      if (!there || token.isCancellationRequested) return ours;
      const theirs = await vscode.commands.executeCommand<vscode.CompletionList>(
        "vscode.executeCompletionItemProvider",
        there,
        position,
        context.triggerCharacter,
      );
      const own = Array.isArray(ours) ? ours : (ours?.items ?? []);
      return new vscode.CompletionList([...own, ...(theirs?.items ?? [])], true);
    },
    async provideHover(document, position, token, next) {
      const ours = await next(document, position, token);
      if (ours) return ours;
      const there = await other(client(), document, position);
      if (!there || token.isCancellationRequested) return ours;
      return (await vscode.commands.executeCommand<vscode.Hover[]>("vscode.executeHoverProvider", there, position))?.[0];
    },
  };
}

/** The virtual documents, and the end tag that an opening tag of a `.ghtml` file gets when its `>` is typed. */
export function registerEmbedded(context: vscode.ExtensionContext, client: () => BaseLanguageClient | undefined): void {
  context.subscriptions.push(
    vscode.workspace.registerTextDocumentContentProvider(SCHEME, {
      provideTextDocumentContent: (uri) => virtual.get(uri.path) ?? "",
    }),
    vscode.workspace.onDidCloseTextDocument((document) => {
      if (document.languageId !== "ghtml") return;
      for (const language of ["html", "css"]) virtual.delete(`/${language}${document.uri.path}.${language}`);
    }),
    vscode.workspace.onDidChangeTextDocument(async (change) => {
      const document = change.document;
      const last = change.contentChanges[change.contentChanges.length - 1];
      const running = client();
      if (!running || document.languageId !== "ghtml" || !last || last.text !== ">" || change.reason !== undefined) return;
      const editor = vscode.window.activeTextEditor;
      if (editor?.document !== document) return;
      const version = document.version;
      const after = last.range.start.translate(0, 1);
      const end = await ask<{ text: string }>(running, "gizlang/endTag", document, {
        position: running.code2ProtocolConverter.asPosition(after),
      });
      // The document may have changed while the server answered: the end tag goes only into the text it answered for.
      if (end.text === "" || document.version !== version) return;
      void editor.insertSnippet(new vscode.SnippetString(`$0${end.text.replace(/[$}\\]/g, "\\$&")}`), after, {
        undoStopBefore: false,
        undoStopAfter: false,
      });
    }),
  );
}
