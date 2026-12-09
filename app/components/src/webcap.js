// SPDX-FileCopyrightText: 2026 Giz Inc.
// SPDX-License-Identifier: Apache-2.0

// Orthogonal browser capability helpers for secure (HTTPS/localhost) and non-secure (LAN HTTP) contexts.
// Single source of truth for clipboard, mediaDevices, and AudioWorklet across GizApp components.

function execCopy(text) {
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.cssText = "position:fixed;opacity:0;left:-9999px";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try { ok = document.execCommand("copy"); } catch {}
  document.body.removeChild(ta);
  return ok;
}

/** Copies text to the clipboard on both HTTPS/localhost and plain LAN HTTP. */
export function copyText(text) {
  if (navigator.clipboard && window.isSecureContext) {
    return navigator.clipboard.writeText(text).catch(() => {
      if (!execCopy(text)) throw new Error("The browser did not allow copying.");
    });
  }
  return execCopy(text)
    ? Promise.resolve()
    : Promise.reject(new Error("The browser did not allow copying."));
}

/** Reads text from the clipboard, returning a clear error on non-HTTPS origins. */
export function readText() {
  if (!navigator.clipboard?.readText || !window.isSecureContext) {
    return Promise.reject(new Error("Clipboard paste requires HTTPS or localhost."));
  }
  return navigator.clipboard.readText();
}

/** Opens user media (mic/camera), returning a clear error when non-HTTPS blocks mediaDevices. */
export function getUserMedia(constraints) {
  if (!navigator.mediaDevices?.getUserMedia) {
    return Promise.reject(new Error("Microphone/camera access requires HTTPS or localhost."));
  }
  return navigator.mediaDevices.getUserMedia(constraints);
}
