// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

import * as vscode from "vscode";
import { Middleware } from "vscode-languageclient/node";

// A `.ghtml` file is HTML with Gizlang in its `<script>` and in `{}` holes, and CSS in its `<style>`. `giz lsp` answers for
// the Gizlang, the components and the directives; the HTML and the CSS go to the editor's own HTML and CSS language
// features, through a virtual document that keeps that language and blanks the rest, so every offset stays where it is.

const SCHEME = "gizlang-embedded";
type Region = "code" | "tag" | "attribute" | "text" | "style";
/** The HTML elements that have no end tag. */
const VOID = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);

const virtual = new Map<string, string>();

/** Where OFFSET of a `.ghtml` TEXT is, as giz lsp tells it (tools/lsp/main.giz markupPlace). */
export function regionAt(text: string, offset: number): Region {
  const script = text.indexOf("<script");
  const scriptEnd = script < 0 ? -1 : text.indexOf("</script>", script);
  if (script >= 0 && offset > script && (scriptEnd < 0 || offset <= scriptEnd)) {
    return offset > text.indexOf(">", script) ? "code" : "attribute";
  }
  let at = scriptEnd < 0 ? 0 : scriptEnd + 9;
  let region: Region = "text";
  let back: Region = "text";
  let quote = "";
  let depth = 0;
  while (at < offset) {
    const c = text[at];
    if (depth > 0) {
      if (c === "{") depth++;
      else if (c === "}" && --depth === 0) region = back;
    } else if (quote) {
      if (c === quote) quote = "";
    } else if (region === "text") {
      if (c === "{") {
        depth = 1;
        back = "text";
        region = "code";
      } else if (c === "<" && /[\w/]/.test(text[at + 1] ?? "")) {
        if (text.startsWith("<style", at)) {
          const close = text.indexOf("</style>", at);
          if (close < 0 || close >= offset) return text.indexOf(">", at) < offset ? "style" : "attribute";
          at = close + 8;
          continue;
        }
        region = "tag";
      }
    } else if (c === ">") region = "text";
    else if (c === '"' || c === "'") quote = c;
    else if (c === "{") {
      depth = 1;
      back = "attribute";
      region = "code";
    } else if (/\s/.test(c)) region = "attribute";
    at++;
  }
  return quote ? "text" : region;
}

/** TEXT with only what LANGUAGE reads kept: HTML without its script, styles and holes; CSS of the styles alone. */
function project(text: string, language: "html" | "css"): string {
  const out = text.split("");
  const blank = (from: number, to: number) => {
    for (let i = from; i < to; i++) if (out[i] !== "\n") out[i] = " ";
  };
  const styles: Array<[number, number]> = [];
  for (let at = text.indexOf("<style"); at >= 0; at = text.indexOf("<style", at + 1)) {
    const open = text.indexOf(">", at) + 1;
    const close = text.indexOf("</style>", open);
    styles.push([open, close < 0 ? text.length : close]);
  }
  if (language === "css") {
    let kept = 0;
    for (const [from, to] of styles) {
      blank(kept, from);
      kept = to;
    }
    blank(kept, text.length);
    return out.join("");
  }
  for (const [from, to] of styles) blank(from, to);
  const script = text.indexOf("<script");
  if (script >= 0) {
    const open = text.indexOf(">", script) + 1;
    const close = text.indexOf("</script>", open);
    blank(open, close < 0 ? text.length : close);
  }
  // A hole is code: `{todos.length}` reads as blank text, `value={x}` as an attribute with an empty value.
  for (let at = 0; at < text.length; at++) {
    if (out[at] !== "{") continue;
    let depth = 1;
    let end = at + 1;
    while (end < text.length && depth > 0) {
      if (text[end] === "{") depth++;
      else if (text[end] === "}") depth--;
      end++;
    }
    const attribute = at > 0 && text[at - 1] === "=";
    blank(at + (attribute ? 1 : 0), end - (attribute ? 1 : 0));
    if (attribute) {
      out[at] = '"';
      out[end - 1] = '"';
    }
    at = end - 1;
  }
  return out.join("");
}

/** The virtual document of DOCUMENT in LANGUAGE, kept up to date for the editor's own language features. */
function embedded(document: vscode.TextDocument, language: "html" | "css"): vscode.Uri {
  const uri = vscode.Uri.from({
    scheme: SCHEME,
    path: `/${language}${document.uri.path}.${language}`,
    query: document.version.toString(),
  });
  virtual.set(uri.toString(), project(document.getText(), language));
  return uri;
}

/** The language REGION forwards to, if any. */
function forwarded(region: Region): "html" | "css" | undefined {
  if (region === "style") return "css";
  if (region === "text" || region === "tag" || region === "attribute") return "html";
  return undefined;
}

/** The language client's middleware: completion and hover outside the Gizlang of a `.ghtml` file ask the editor's
 * HTML or CSS features too, beside giz lsp's components and directives. */
export const middleware: Middleware = {
  async provideCompletionItem(document, position, context, token, next) {
    const ours = await next(document, position, context, token);
    if (document.languageId !== "ghtml") return ours;
    const language = forwarded(regionAt(document.getText(), document.offsetAt(position)));
    if (!language) return ours;
    const theirs = await vscode.commands.executeCommand<vscode.CompletionList>(
      "vscode.executeCompletionItemProvider",
      embedded(document, language),
      position,
      context.triggerCharacter,
    );
    const own = Array.isArray(ours) ? ours : (ours?.items ?? []);
    return new vscode.CompletionList([...own, ...(theirs?.items ?? [])], true);
  },
  async provideHover(document, position, token, next) {
    const ours = await next(document, position, token);
    if (ours || document.languageId !== "ghtml") return ours;
    const language = forwarded(regionAt(document.getText(), document.offsetAt(position)));
    if (!language) return ours;
    const theirs = await vscode.commands.executeCommand<vscode.Hover[]>(
      "vscode.executeHoverProvider",
      embedded(document, language),
      position,
    );
    return theirs?.[0];
  },
};

/** The virtual documents, and the end tag that an opening tag of a `.ghtml` file gets when its `>` is typed. */
export function registerEmbedded(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.workspace.registerTextDocumentContentProvider(SCHEME, {
      provideTextDocumentContent: (uri) => virtual.get(uri.toString()) ?? "",
    }),
    vscode.workspace.onDidCloseTextDocument((document) => {
      if (document.uri.scheme === SCHEME) virtual.delete(document.uri.toString());
    }),
    vscode.workspace.onDidChangeTextDocument((change) => {
      const document = change.document;
      const last = change.contentChanges[change.contentChanges.length - 1];
      if (document.languageId !== "ghtml" || !last || last.text !== ">" || change.reason !== undefined) return;
      const editor = vscode.window.activeTextEditor;
      if (editor?.document !== document) return;
      const end = document.offsetAt(last.range.start) + 1;
      const text = document.getText();
      if (regionAt(text, end - 1) !== "tag" && regionAt(text, end - 1) !== "attribute") return;
      const open = text.lastIndexOf("<", end - 1);
      const name = /^<([A-Za-z][\w.-]*)/.exec(text.slice(open, end))?.[1];
      if (!name || text[end - 2] === "/" || VOID.has(name.toLowerCase())) return;
      const at = document.positionAt(end);
      void editor.insertSnippet(new vscode.SnippetString(`$0</${name}>`), at, { undoStopBefore: false, undoStopAfter: false });
    }),
  );
}
