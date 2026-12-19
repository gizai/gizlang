//#region src/terminal/ui.js
function e(e, t = {}, ...n) {
	let [r, ...i] = e.split("."), a = document.createElement(r || "div");
	i.length && (a.className = i.join(" "));
	for (let [e, n] of Object.entries(t || {})) n != null && n !== !1 && (e.startsWith("on") ? a.addEventListener(e.slice(2), n) : e === "dataset" ? Object.assign(a.dataset, n) : e === "text" ? a.textContent = n : a.setAttribute(e, n === !0 ? "" : n));
	for (let e of n.flat()) e != null && e !== !1 && a.append(e.nodeType ? e : document.createTextNode(String(e)));
	return a;
}
var t = {
	plus: "M12 5v14M5 12h14",
	x: "M18 6 6 18M6 6l12 12",
	search: "m21 21-4.3-4.3M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14",
	more: "M5 12h.01M12 12h.01M19 12h.01",
	split: "M3 5h18v14H3zM12 5v14",
	keyboard: "M3 6h18v12H3zM7 10h.01M11 10h.01M15 10h.01M7 14h10",
	upload: "M12 16V4M7 9l5-5 5 5M4 20h16",
	mic: "M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3",
	full: "M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5",
	unfull: "M9 4v5H4M15 4v5h5M9 20v-5H4M15 20v-5h5",
	copy: "M9 9h11v11H9zM5 15V4h11",
	paste: "M9 4h6v3H9zM7 5H5v16h14V5h-2",
	reconnect: "M4 12a8 8 0 0 1 14-5l2 2M20 4v5h-5M20 12a8 8 0 0 1-14 5l-2-2M4 20v-5h5",
	down: "m6 9 6 6 6-6",
	up: "m18 15-6-6-6 6",
	left: "m15 18-6-6 6-6",
	right: "m9 18 6-6-6-6",
	send: "M5 12l14-7-5 14-2-6z",
	enter: "M20 5v7a3 3 0 0 1-3 3H5M9 11l-4 4 4 4",
	menu: "M4 7h16M4 12h16M4 17h16",
	list: "M8 6h13M8 12h13M8 18h13M3 6h.01M3 12h.01M3 18h.01",
	edit: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z",
	eraser: "m7 21-4-4 11-11 7 7-8 8zM13 21h8M9 8l7 7",
	check: "m5 12 5 5 9-10",
	select: "M4 7V4h3M17 4h3v3M20 17v3h-3M7 20H4v-3M9 12h6",
	awake: "M17 8h1a3 3 0 0 1 0 6h-1M3 8h14v7a4 4 0 0 1-4 4H7a4 4 0 0 1-4-4zM7 2v3M11 2v3",
	font: "M4 20 10 4l6 16M6.5 14h7M17 20l2-6 2 6M17.6 18h2.8",
	theme: "M12 3a9 9 0 1 0 9 9c-5 0-9-4-9-9z",
	computer: "M3 5h18v11H3zM8 20h8M12 16v4",
	desktop: "M3 4h18v12H3zM8 20h8M12 16v4",
	apps: "M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z",
	monitor: "M3 12h4l3-8 4 16 3-8h4",
	log: "M6 3h12v18H6zM9 8h6M9 12h6M9 16h4",
	jump: "M12 5v14M6 13l6 6 6-6",
	trash: "M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3",
	help: "M12 17h.01M9.1 9a3 3 0 0 1 5.8 1c0 2-3 2.5-3 4M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18z"
};
function n(e) {
	let n = document.createElementNS("http://www.w3.org/2000/svg", "svg");
	n.setAttribute("viewBox", "0 0 24 24"), n.setAttribute("aria-hidden", "true"), n.setAttribute("class", "ui-icon gt-i");
	let r = document.createElementNS("http://www.w3.org/2000/svg", "path");
	return r.setAttribute("d", t[e] || t.more), n.append(r), n;
}
function r(t, r, i, a = {}) {
	return e("button.gt-btn", {
		type: "button",
		"aria-label": r,
		title: r,
		onclick: i,
		...a
	}, n(t));
}
var i = class {
	constructor(t) {
		this.root = t, this.current = null, this.scrim = e("div.gt-scrim", {
			hidden: !0,
			onpointerdown: (e) => {
				e.target === this.scrim && this.close();
			}
		}), t.append(this.scrim), this.keydown = (e) => {
			e.key === "Escape" && this.current && (e.preventDefault(), e.stopPropagation(), this.close());
		}, t.addEventListener("keydown", this.keydown, !0);
	}
	get isOpen() {
		return !!this.current;
	}
	open(t, { anchor: n, label: r = "", onclose: i, wide: a = !1 } = {}) {
		this.close();
		let o = e("div.gt-panel", {
			role: "dialog",
			"aria-label": r,
			dataset: { wide: a ? "1" : "0" }
		}, t);
		this.scrim.hidden = !1, this.scrim.replaceChildren(o), this.returnTo = document.activeElement, this.current = {
			panel: o,
			onclose: i
		};
		let s = this.root.clientWidth < 640;
		if (this.scrim.dataset.mode = s ? "sheet" : "popover", !s && n) {
			let e = n.getBoundingClientRect(), t = this.root.getBoundingClientRect();
			o.style.top = `${Math.min(e.bottom - t.top + 4, t.height - 80)}px`;
			let r = Math.max(8, t.right - e.right);
			o.style.right = `${Math.min(r, t.width - 280)}px`;
		}
		return queueMicrotask(() => (o.querySelector("[autofocus], input, button:not([disabled])") || o).focus?.({ preventScroll: !0 })), o;
	}
	close() {
		if (!this.current) return;
		let { onclose: e } = this.current;
		this.current = null, this.scrim.hidden = !0, this.scrim.replaceChildren(), e?.(), this.returnTo?.focus?.({ preventScroll: !0 });
	}
};
function a(t, r) {
	return e("div.gt-menu", { role: "menu" }, t.filter(Boolean).map((t) => t === "-" ? e("hr") : t.head ? e("p.gt-head", { text: t.head }) : e("button.gt-row", {
		type: "button",
		role: t.checked === void 0 ? "menuitem" : "menuitemcheckbox",
		"aria-checked": t.checked === void 0 ? void 0 : String(!!t.checked),
		disabled: t.disabled,
		dataset: { danger: t.danger ? "1" : "0" },
		onclick: () => {
			r.close(), t.run?.();
		}
	}, t.icon ? n(t.icon) : e("span.gt-i"), e("span.gt-label", { text: t.label }), t.hint ? e("kbd", { text: t.hint }) : null, t.checked ? n("check") : null)));
}
//#endregion
//#region src/terminal/link.js
var o = (e) => new Promise((t) => setTimeout(t, e));
async function s(e, t, n) {
	if (n) return await n() || {};
	let r = await fetch(e, {
		method: "POST",
		credentials: "same-origin",
		cache: "no-store",
		headers: {
			accept: "application/json",
			"content-type": "application/json"
		},
		body: t
	});
	if (r.status === 401 || r.status === 403) throw Error("signed out");
	let i = await r.json().catch(() => ({}));
	if (!r.ok) throw Error(i.message || `the app answered ${r.status}`);
	return i.value || {};
}
var c = class {
	constructor(e, t, n, r) {
		this.url = e, this.ask = t, this.opener = r, this.pool = n ? [{
			t: n,
			at: performance.now()
		}] : [], this.fetching = null;
	}
	fresh() {
		let e = performance.now();
		this.pool = this.pool.filter((t) => e - t.at < 45e3);
	}
	async take() {
		this.fresh(), this.pool.length === 0 && await this.refill();
		let e = this.pool.shift();
		if (!e) throw Error("no ticket for the terminal");
		return e.t;
	}
	async refill() {
		this.fetching ||= (async () => {
			try {
				let e = await s(this.url, this.ask, this.opener), t = performance.now();
				for (let n of e.tickets || []) this.pool.push({
					t: n,
					at: t
				});
			} finally {
				this.fetching = null;
			}
		})(), await this.fetching;
	}
};
function l(e, t, n) {
	return `${e}${t}?${Object.entries(n).map(([e, t]) => `${e}=${encodeURIComponent(t)}`).join("&")}`;
}
var u = class extends EventTarget {
	constructor(e, t, n) {
		super(), this.base = e, this.name = t, this.tickets = n, this.ws = null, this.next = 1, this.waiting = /* @__PURE__ */ new Map(), this.stopped = !1, this.failures = 0, this.open = !1;
	}
	start() {
		!this.stopped && !this.ws && this.connect();
	}
	async connect() {
		if (!(this.ws || this.connecting)) {
			this.connecting = !0;
			try {
				await this.dial();
			} finally {
				this.connecting = !1;
			}
		}
	}
	async dial() {
		let e;
		try {
			e = await this.tickets.take();
		} catch (e) {
			if (String(e.message).includes("signed out")) {
				this.dispatchEvent(new Event("signedout"));
				return;
			}
			return this.retry();
		}
		if (this.stopped) return;
		let t = new WebSocket(l(this.base, "/cell/terminal/control", {
			name: this.name,
			t: e
		}));
		t.binaryType = "arraybuffer", this.ws = t;
		let n = !1;
		t.onopen = () => {
			this.open = !0;
		}, t.onmessage = (e) => {
			if (typeof e.data != "string") return;
			let t;
			try {
				t = JSON.parse(e.data);
			} catch {
				return;
			}
			if (n || (n = !0, this.failures = 0, this.dispatchEvent(new CustomEvent("state", { detail: "open" }))), t.sessions) this.dispatchEvent(new CustomEvent("sessions", { detail: t }));
			else if (t.re !== void 0) {
				let e = this.waiting.get(t.re);
				e && (this.waiting.delete(t.re), t.error ? e.reject(Error(t.error)) : e.resolve(t));
			} else t.error && this.dispatchEvent(new CustomEvent("problem", { detail: t.error }));
		}, t.onclose = () => {
			this.open = !1, this.ws === t && (this.ws = null);
			for (let e of this.waiting.values()) e.reject(/* @__PURE__ */ Error("the connection to the Computer closed"));
			this.waiting.clear(), !this.stopped && (this.dispatchEvent(new CustomEvent("state", { detail: n || this.failures < 3 ? "down" : "unavailable" })), this.retry());
		};
	}
	async retry() {
		this.failures++, await o(Math.min(15e3, 500 * 2 ** Math.min(this.failures, 5))), !this.stopped && !this.ws && this.connect();
	}
	poke() {
		!this.stopped && !this.ws && (this.failures = 0, this.connect());
	}
	request(e, t = {}, n = 2e4) {
		if (!this.ws || this.ws.readyState !== 1) return Promise.reject(/* @__PURE__ */ Error("not connected to the Computer"));
		let r = this.next++;
		return new Promise((i, a) => {
			let o = setTimeout(() => {
				this.waiting.delete(r), a(/* @__PURE__ */ Error("the Computer did not answer"));
			}, n);
			this.waiting.set(r, {
				resolve: (e) => {
					clearTimeout(o), i(e);
				},
				reject: (e) => {
					clearTimeout(o), a(e);
				}
			}), this.ws.send(JSON.stringify({
				op: e,
				id: r,
				...t
			}));
		});
	}
	upload(e, t, n = () => {}) {
		let r = async () => {
			if (!this.ws || this.ws.readyState !== 1) throw Error("not connected to the Computer");
			let r = this.ws, i = this.request("upload", {
				session: e,
				name: t.name || "upload",
				size: t.size
			}, Math.max(12e4, Math.ceil(t.size / 16384) * 1e3));
			i.catch(() => {});
			for (let e = 0; e < t.size; e += 262144) {
				for (; r.bufferedAmount > 1048576;) await o(30);
				if (r.readyState !== 1) throw Error("the connection to the Computer closed");
				r.send(await t.slice(e, Math.min(t.size, e + 262144)).arrayBuffer()), n(Math.min(t.size, e + 262144) / Math.max(1, t.size));
			}
			return i;
		}, i = (this.uploadQueue || Promise.resolve()).then(r, r);
		return this.uploadQueue = i.catch(() => {}), i;
	}
	stop() {
		this.stopped = !0, this.ws?.close();
	}
};
function d(e) {
	return e.startsWith("/ws/");
}
var f = class extends EventTarget {
	constructor() {
		super(), this.open = !1;
	}
	start() {}
	stop() {}
	poke() {}
	refresh() {}
	request() {
		return Promise.reject(/* @__PURE__ */ Error("This terminal has one session."));
	}
	upload() {
		return Promise.reject(/* @__PURE__ */ Error("This terminal takes no uploads."));
	}
};
async function p(e, t, n, r, i, a) {
	if (d(e)) {
		let t = new URL(e, location.href);
		t.protocol = location.protocol === "https:" ? "wss:" : "ws:", t.searchParams.set("cols", String(r)), t.searchParams.set("rows", String(i));
		let n = "";
		try {
			n = localStorage.getItem("gizos_console_pin_v1") || "";
		} catch {}
		n && t.searchParams.set("token", n);
		let a = new WebSocket(t.toString());
		return a.binaryType = "arraybuffer", a;
	}
	let o = await a.take(), s = new WebSocket(l(e, "/cell/terminal", {
		name: t,
		session: n,
		cols: r,
		rows: i,
		t: o
	}));
	return s.binaryType = "arraybuffer", s;
}
//#endregion
//#region node_modules/.pnpm/@xterm+xterm@6.0.0/node_modules/@xterm/xterm/lib/xterm.mjs
var m = Object.defineProperty, h = Object.getOwnPropertyDescriptor, g = (e, t) => {
	for (var n in t) m(e, n, {
		get: t[n],
		enumerable: !0
	});
}, _ = (e, t, n, r) => {
	for (var i = r > 1 ? void 0 : r ? h(t, n) : t, a = e.length - 1, o; a >= 0; a--) (o = e[a]) && (i = (r ? o(t, n, i) : o(i)) || i);
	return r && i && m(t, n, i), i;
}, v = (e, t) => (n, r) => t(n, r, e), y = "Terminal input", ee = {
	get: () => y,
	set: (e) => y = e
}, te = "Too much output to announce, navigate to rows manually to read", ne = {
	get: () => te,
	set: (e) => te = e
};
function re(e) {
	return e.replace(/\r?\n/g, "\r");
}
function ie(e, t) {
	return t ? "\x1B[200~" + e + "\x1B[201~" : e;
}
function ae(e, t) {
	e.clipboardData && e.clipboardData.setData("text/plain", t.selectionText), e.preventDefault();
}
function oe(e, t, n, r) {
	e.stopPropagation(), e.clipboardData && b(e.clipboardData.getData("text/plain"), t, n, r);
}
function b(e, t, n, r) {
	e = re(e), e = ie(e, n.decPrivateModes.bracketedPasteMode && r.rawOptions.ignoreBracketedPasteMode !== !0), n.triggerDataEvent(e, !0), t.value = "";
}
function se(e, t, n) {
	let r = n.getBoundingClientRect(), i = e.clientX - r.left - 10, a = e.clientY - r.top - 10;
	t.style.width = "20px", t.style.height = "20px", t.style.left = `${i}px`, t.style.top = `${a}px`, t.style.zIndex = "1000", t.focus();
}
function x(e, t, n, r, i) {
	se(e, t, n), i && r.rightClickSelect(e), t.value = r.selectionText, t.select();
}
function ce(e) {
	return e > 65535 ? (e -= 65536, String.fromCharCode((e >> 10) + 55296) + String.fromCharCode(e % 1024 + 56320)) : String.fromCharCode(e);
}
function le(e, t = 0, n = e.length) {
	let r = "";
	for (let i = t; i < n; ++i) {
		let t = e[i];
		t > 65535 ? (t -= 65536, r += String.fromCharCode((t >> 10) + 55296) + String.fromCharCode(t % 1024 + 56320)) : r += String.fromCharCode(t);
	}
	return r;
}
var ue = class {
	constructor() {
		this._interim = 0;
	}
	clear() {
		this._interim = 0;
	}
	decode(e, t) {
		let n = e.length;
		if (!n) return 0;
		let r = 0, i = 0;
		if (this._interim) {
			let n = e.charCodeAt(i++);
			56320 <= n && n <= 57343 ? t[r++] = (this._interim - 55296) * 1024 + n - 56320 + 65536 : (t[r++] = this._interim, t[r++] = n), this._interim = 0;
		}
		for (let a = i; a < n; ++a) {
			let i = e.charCodeAt(a);
			if (55296 <= i && i <= 56319) {
				if (++a >= n) return this._interim = i, r;
				let o = e.charCodeAt(a);
				56320 <= o && o <= 57343 ? t[r++] = (i - 55296) * 1024 + o - 56320 + 65536 : (t[r++] = i, t[r++] = o);
			} else i !== 65279 && (t[r++] = i);
		}
		return r;
	}
}, S = class {
	constructor() {
		this.interim = /* @__PURE__ */ new Uint8Array(3);
	}
	clear() {
		this.interim.fill(0);
	}
	decode(e, t) {
		let n = e.length;
		if (!n) return 0;
		let r = 0, i, a, o, s, c = 0, l = 0;
		if (this.interim[0]) {
			let i = !1, a = this.interim[0];
			a &= (a & 224) == 192 ? 31 : (a & 240) == 224 ? 15 : 7;
			let o = 0, s;
			for (; (s = this.interim[++o] & 63) && o < 4;) a <<= 6, a |= s;
			let c = (this.interim[0] & 224) == 192 ? 2 : (this.interim[0] & 240) == 224 ? 3 : 4, u = c - o;
			for (; l < u;) {
				if (l >= n) return 0;
				if (s = e[l++], (s & 192) != 128) {
					l--, i = !0;
					break;
				}
				this.interim[o++] = s, a <<= 6, a |= s & 63;
			}
			i || (c === 2 ? a < 128 ? l-- : t[r++] = a : c === 3 ? a < 2048 || a >= 55296 && a <= 57343 || a === 65279 || (t[r++] = a) : a < 65536 || a > 1114111 || (t[r++] = a)), this.interim.fill(0);
		}
		let u = n - 4, d = l;
		for (; d < n;) {
			for (; d < u && !((i = e[d]) & 128) && !((a = e[d + 1]) & 128) && !((o = e[d + 2]) & 128) && !((s = e[d + 3]) & 128);) t[r++] = i, t[r++] = a, t[r++] = o, t[r++] = s, d += 4;
			if (i = e[d++], i < 128) t[r++] = i;
			else if ((i & 224) == 192) {
				if (d >= n) return this.interim[0] = i, r;
				if (a = e[d++], (a & 192) != 128 || (c = (i & 31) << 6 | a & 63, c < 128)) {
					d--;
					continue;
				}
				t[r++] = c;
			} else if ((i & 240) == 224) {
				if (d >= n) return this.interim[0] = i, r;
				if (a = e[d++], (a & 192) != 128) {
					d--;
					continue;
				}
				if (d >= n) return this.interim[0] = i, this.interim[1] = a, r;
				if (o = e[d++], (o & 192) != 128) {
					d--;
					continue;
				}
				if (c = (i & 15) << 12 | (a & 63) << 6 | o & 63, c < 2048 || c >= 55296 && c <= 57343 || c === 65279) continue;
				t[r++] = c;
			} else if ((i & 248) == 240) {
				if (d >= n) return this.interim[0] = i, r;
				if (a = e[d++], (a & 192) != 128) {
					d--;
					continue;
				}
				if (d >= n) return this.interim[0] = i, this.interim[1] = a, r;
				if (o = e[d++], (o & 192) != 128) {
					d--;
					continue;
				}
				if (d >= n) return this.interim[0] = i, this.interim[1] = a, this.interim[2] = o, r;
				if (s = e[d++], (s & 192) != 128) {
					d--;
					continue;
				}
				if (c = (i & 7) << 18 | (a & 63) << 12 | (o & 63) << 6 | s & 63, c < 65536 || c > 1114111) continue;
				t[r++] = c;
			}
		}
		return r;
	}
}, C = "", w = " ", de = class e {
	constructor() {
		this.fg = 0, this.bg = 0, this.extended = new fe();
	}
	static toColorRGB(e) {
		return [
			e >>> 16 & 255,
			e >>> 8 & 255,
			e & 255
		];
	}
	static fromColorRGB(e) {
		return (e[0] & 255) << 16 | (e[1] & 255) << 8 | e[2] & 255;
	}
	clone() {
		let t = new e();
		return t.fg = this.fg, t.bg = this.bg, t.extended = this.extended.clone(), t;
	}
	isInverse() {
		return this.fg & 67108864;
	}
	isBold() {
		return this.fg & 134217728;
	}
	isUnderline() {
		return this.hasExtendedAttrs() && this.extended.underlineStyle !== 0 ? 1 : this.fg & 268435456;
	}
	isBlink() {
		return this.fg & 536870912;
	}
	isInvisible() {
		return this.fg & 1073741824;
	}
	isItalic() {
		return this.bg & 67108864;
	}
	isDim() {
		return this.bg & 134217728;
	}
	isStrikethrough() {
		return this.fg & 2147483648;
	}
	isProtected() {
		return this.bg & 536870912;
	}
	isOverline() {
		return this.bg & 1073741824;
	}
	getFgColorMode() {
		return this.fg & 50331648;
	}
	getBgColorMode() {
		return this.bg & 50331648;
	}
	isFgRGB() {
		return (this.fg & 50331648) == 50331648;
	}
	isBgRGB() {
		return (this.bg & 50331648) == 50331648;
	}
	isFgPalette() {
		return (this.fg & 50331648) == 16777216 || (this.fg & 50331648) == 33554432;
	}
	isBgPalette() {
		return (this.bg & 50331648) == 16777216 || (this.bg & 50331648) == 33554432;
	}
	isFgDefault() {
		return !(this.fg & 50331648);
	}
	isBgDefault() {
		return !(this.bg & 50331648);
	}
	isAttributeDefault() {
		return this.fg === 0 && this.bg === 0;
	}
	getFgColor() {
		switch (this.fg & 50331648) {
			case 16777216:
			case 33554432: return this.fg & 255;
			case 50331648: return this.fg & 16777215;
			default: return -1;
		}
	}
	getBgColor() {
		switch (this.bg & 50331648) {
			case 16777216:
			case 33554432: return this.bg & 255;
			case 50331648: return this.bg & 16777215;
			default: return -1;
		}
	}
	hasExtendedAttrs() {
		return this.bg & 268435456;
	}
	updateExtended() {
		this.extended.isEmpty() ? this.bg &= -268435457 : this.bg |= 268435456;
	}
	getUnderlineColor() {
		if (this.bg & 268435456 && ~this.extended.underlineColor) switch (this.extended.underlineColor & 50331648) {
			case 16777216:
			case 33554432: return this.extended.underlineColor & 255;
			case 50331648: return this.extended.underlineColor & 16777215;
			default: return this.getFgColor();
		}
		return this.getFgColor();
	}
	getUnderlineColorMode() {
		return this.bg & 268435456 && ~this.extended.underlineColor ? this.extended.underlineColor & 50331648 : this.getFgColorMode();
	}
	isUnderlineColorRGB() {
		return this.bg & 268435456 && ~this.extended.underlineColor ? (this.extended.underlineColor & 50331648) == 50331648 : this.isFgRGB();
	}
	isUnderlineColorPalette() {
		return this.bg & 268435456 && ~this.extended.underlineColor ? (this.extended.underlineColor & 50331648) == 16777216 || (this.extended.underlineColor & 50331648) == 33554432 : this.isFgPalette();
	}
	isUnderlineColorDefault() {
		return this.bg & 268435456 && ~this.extended.underlineColor ? !(this.extended.underlineColor & 50331648) : this.isFgDefault();
	}
	getUnderlineStyle() {
		return this.fg & 268435456 ? this.bg & 268435456 ? this.extended.underlineStyle : 1 : 0;
	}
	getUnderlineVariantOffset() {
		return this.extended.underlineVariantOffset;
	}
}, fe = class e {
	constructor(e = 0, t = 0) {
		this._ext = 0, this._urlId = 0, this._ext = e, this._urlId = t;
	}
	get ext() {
		return this._urlId ? this._ext & -469762049 | this.underlineStyle << 26 : this._ext;
	}
	set ext(e) {
		this._ext = e;
	}
	get underlineStyle() {
		return this._urlId ? 5 : (this._ext & 469762048) >> 26;
	}
	set underlineStyle(e) {
		this._ext &= -469762049, this._ext |= e << 26 & 469762048;
	}
	get underlineColor() {
		return this._ext & 67108863;
	}
	set underlineColor(e) {
		this._ext &= -67108864, this._ext |= e & 67108863;
	}
	get urlId() {
		return this._urlId;
	}
	set urlId(e) {
		this._urlId = e;
	}
	get underlineVariantOffset() {
		let e = (this._ext & 3758096384) >> 29;
		return e < 0 ? e ^ 4294967288 : e;
	}
	set underlineVariantOffset(e) {
		this._ext &= 536870911, this._ext |= e << 29 & 3758096384;
	}
	clone() {
		return new e(this._ext, this._urlId);
	}
	isEmpty() {
		return this.underlineStyle === 0 && this._urlId === 0;
	}
}, pe = class e extends de {
	constructor() {
		super(...arguments), this.content = 0, this.fg = 0, this.bg = 0, this.extended = new fe(), this.combinedData = "";
	}
	static fromCharData(t) {
		let n = new e();
		return n.setFromCharData(t), n;
	}
	isCombined() {
		return this.content & 2097152;
	}
	getWidth() {
		return this.content >> 22;
	}
	getChars() {
		return this.content & 2097152 ? this.combinedData : this.content & 2097151 ? ce(this.content & 2097151) : "";
	}
	getCode() {
		return this.isCombined() ? this.combinedData.charCodeAt(this.combinedData.length - 1) : this.content & 2097151;
	}
	setFromCharData(e) {
		this.fg = e[0], this.bg = 0;
		let t = !1;
		if (e[1].length > 2) t = !0;
		else if (e[1].length === 2) {
			let n = e[1].charCodeAt(0);
			if (55296 <= n && n <= 56319) {
				let r = e[1].charCodeAt(1);
				56320 <= r && r <= 57343 ? this.content = (n - 55296) * 1024 + r - 56320 + 65536 | e[2] << 22 : t = !0;
			} else t = !0;
		} else this.content = e[1].charCodeAt(0) | e[2] << 22;
		t && (this.combinedData = e[1], this.content = 2097152 | e[2] << 22);
	}
	getAsCharData() {
		return [
			this.fg,
			this.getChars(),
			this.getWidth(),
			this.getCode()
		];
	}
}, me = "di$target", he = "di$dependencies", ge = /* @__PURE__ */ new Map();
function _e(e) {
	return e[he] || [];
}
function T(e) {
	if (ge.has(e)) return ge.get(e);
	let t = function(e, n, r) {
		if (arguments.length !== 3) throw Error("@IServiceName-decorator can only be used to decorate a parameter");
		ve(t, e, r);
	};
	return t._id = e, ge.set(e, t), t;
}
function ve(e, t, n) {
	t[me] === t ? t[he].push({
		id: e,
		index: n
	}) : (t[he] = [{
		id: e,
		index: n
	}], t[me] = t);
}
var E = T("BufferService"), ye = T("CoreMouseService"), be = T("CoreService"), xe = T("CharsetService"), Se = T("InstantiationService"), Ce = T("LogService"), we = T("OptionsService"), Te = T("OscLinkService"), Ee = T("UnicodeService"), De = T("DecorationService"), Oe = class {
	constructor(e, t, n) {
		this._bufferService = e, this._optionsService = t, this._oscLinkService = n;
	}
	provideLinks(e, t) {
		let n = this._bufferService.buffer.lines.get(e - 1);
		if (!n) {
			t(void 0);
			return;
		}
		let r = [], i = this._optionsService.rawOptions.linkHandler, a = new pe(), o = n.getTrimmedLength(), s = -1, c = -1, l = !1;
		for (let t = 0; t < o; t++) if (c !== -1 || n.hasContent(t)) {
			if (n.loadCell(t, a), a.hasExtendedAttrs() && a.extended.urlId) {
				if (c === -1) {
					c = t, s = a.extended.urlId;
					continue;
				}
				l = a.extended.urlId !== s;
			} else c !== -1 && (l = !0);
			if (l || c !== -1 && t === o - 1) {
				let n = this._oscLinkService.getLinkData(s)?.uri;
				if (n) {
					let a = {
						start: {
							x: c + 1,
							y: e
						},
						end: {
							x: t + +(!l && t === o - 1),
							y: e
						}
					}, s = !1;
					if (!i?.allowNonHttpProtocols) try {
						let e = new URL(n);
						["http:", "https:"].includes(e.protocol) || (s = !0);
					} catch {
						s = !0;
					}
					s || r.push({
						text: n,
						range: a,
						activate: (e, t) => i ? i.activate(e, t, a) : ke(e, t),
						hover: (e, t) => i?.hover?.(e, t, a),
						leave: (e, t) => i?.leave?.(e, t, a)
					});
				}
				l = !1, a.hasExtendedAttrs() && a.extended.urlId ? (c = t, s = a.extended.urlId) : (c = -1, s = -1);
			}
		}
		t(r);
	}
};
Oe = _([
	v(0, E),
	v(1, we),
	v(2, Te)
], Oe);
function ke(e, t) {
	if (confirm(`Do you want to navigate to ${t}?

WARNING: This link could potentially be dangerous`)) {
		let e = window.open();
		if (e) {
			try {
				e.opener = null;
			} catch {}
			e.location.href = t;
		} else console.warn("Opening link blocked as opener could not be cleared");
	}
}
var Ae = T("CharSizeService"), je = T("CoreBrowserService"), Me = T("MouseService"), Ne = T("RenderService"), Pe = T("SelectionService"), Fe = T("CharacterJoinerService"), Ie = T("ThemeService"), Le = T("LinkProviderService"), Re = new class {
	constructor() {
		this.listeners = [], this.unexpectedErrorHandler = function(e) {
			setTimeout(() => {
				throw e.stack ? We.isErrorNoTelemetry(e) ? new We(e.message + "\n\n" + e.stack) : /* @__PURE__ */ Error(e.message + "\n\n" + e.stack) : e;
			}, 0);
		};
	}
	addListener(e) {
		return this.listeners.push(e), () => {
			this._removeListener(e);
		};
	}
	emit(e) {
		this.listeners.forEach((t) => {
			t(e);
		});
	}
	_removeListener(e) {
		this.listeners.splice(this.listeners.indexOf(e), 1);
	}
	setUnexpectedErrorHandler(e) {
		this.unexpectedErrorHandler = e;
	}
	getUnexpectedErrorHandler() {
		return this.unexpectedErrorHandler;
	}
	onUnexpectedError(e) {
		this.unexpectedErrorHandler(e), this.emit(e);
	}
	onUnexpectedExternalError(e) {
		this.unexpectedErrorHandler(e);
	}
}();
function ze(e) {
	Ve(e) || Re.onUnexpectedError(e);
}
var Be = "Canceled";
function Ve(e) {
	return e instanceof He || e instanceof Error && e.name === Be && e.message === Be;
}
var He = class extends Error {
	constructor() {
		super(Be), this.name = this.message;
	}
};
function Ue(e) {
	return Error(e ? `Illegal argument: ${e}` : "Illegal argument");
}
var We = class e extends Error {
	constructor(e) {
		super(e), this.name = "CodeExpectedError";
	}
	static fromError(t) {
		if (t instanceof e) return t;
		let n = new e();
		return n.message = t.message, n.stack = t.stack, n;
	}
	static isErrorNoTelemetry(e) {
		return e.name === "CodeExpectedError";
	}
}, Ge = class e extends Error {
	constructor(t) {
		super(t || "An unexpected bug occurred."), Object.setPrototypeOf(this, e.prototype);
	}
};
function Ke(e, t = 0) {
	return e[e.length - (1 + t)];
}
var qe;
((e) => {
	function t(e) {
		return e < 0;
	}
	e.isLessThan = t;
	function n(e) {
		return e <= 0;
	}
	e.isLessThanOrEqual = n;
	function r(e) {
		return e > 0;
	}
	e.isGreaterThan = r;
	function i(e) {
		return e === 0;
	}
	e.isNeitherLessOrGreaterThan = i, e.greaterThan = 1, e.lessThan = -1, e.neitherLessOrGreaterThan = 0;
})(qe ||= {});
var Je = class e {
	constructor(e) {
		this.iterate = e;
	}
	forEach(e) {
		this.iterate((t) => (e(t), !0));
	}
	toArray() {
		let e = [];
		return this.iterate((t) => (e.push(t), !0)), e;
	}
	filter(t) {
		return new e((e) => this.iterate((n) => !t(n) || e(n)));
	}
	map(t) {
		return new e((e) => this.iterate((n) => e(t(n))));
	}
	some(e) {
		let t = !1;
		return this.iterate((n) => (t = e(n), !t)), t;
	}
	findFirst(e) {
		let t;
		return this.iterate((n) => !e(n) || (t = n, !1)), t;
	}
	findLast(e) {
		let t;
		return this.iterate((n) => (e(n) && (t = n), !0)), t;
	}
	findLastMaxBy(e) {
		let t, n = !0;
		return this.iterate((r) => ((n || qe.isGreaterThan(e(r, t))) && (n = !1, t = r), !0)), t;
	}
};
Je.empty = new Je((e) => {});
function Ye(e, t) {
	let n = this, r = !1, i;
	return function() {
		if (r) return i;
		if (r = !0, t) try {
			i = e.apply(n, arguments);
		} finally {
			t();
		}
		else i = e.apply(n, arguments);
		return i;
	};
}
var Xe;
((e) => {
	function t(e) {
		return e && typeof e == "object" && typeof e[Symbol.iterator] == "function";
	}
	e.is = t;
	let n = Object.freeze([]);
	function r() {
		return n;
	}
	e.empty = r;
	function* i(e) {
		yield e;
	}
	e.single = i;
	function a(e) {
		return t(e) ? e : i(e);
	}
	e.wrap = a;
	function o(e) {
		return e || n;
	}
	e.from = o;
	function* s(e) {
		for (let t = e.length - 1; t >= 0; t--) yield e[t];
	}
	e.reverse = s;
	function c(e) {
		return !e || e[Symbol.iterator]().next().done === !0;
	}
	e.isEmpty = c;
	function l(e) {
		return e[Symbol.iterator]().next().value;
	}
	e.first = l;
	function u(e, t) {
		let n = 0;
		for (let r of e) if (t(r, n++)) return !0;
		return !1;
	}
	e.some = u;
	function d(e, t) {
		for (let n of e) if (t(n)) return n;
	}
	e.find = d;
	function* f(e, t) {
		for (let n of e) t(n) && (yield n);
	}
	e.filter = f;
	function* p(e, t) {
		let n = 0;
		for (let r of e) yield t(r, n++);
	}
	e.map = p;
	function* m(e, t) {
		let n = 0;
		for (let r of e) yield* t(r, n++);
	}
	e.flatMap = m;
	function* h(...e) {
		for (let t of e) yield* t;
	}
	e.concat = h;
	function g(e, t, n) {
		let r = n;
		for (let n of e) r = t(r, n);
		return r;
	}
	e.reduce = g;
	function* _(e, t, n = e.length) {
		for (t < 0 && (t += e.length), n < 0 ? n += e.length : n > e.length && (n = e.length); t < n; t++) yield e[t];
	}
	e.slice = _;
	function v(t, n = Infinity) {
		let r = [];
		if (n === 0) return [r, t];
		let i = t[Symbol.iterator]();
		for (let t = 0; t < n; t++) {
			let t = i.next();
			if (t.done) return [r, e.empty()];
			r.push(t.value);
		}
		return [r, { [Symbol.iterator]() {
			return i;
		} }];
	}
	e.consume = v;
	async function y(e) {
		let t = [];
		for await (let n of e) t.push(n);
		return Promise.resolve(t);
	}
	e.asyncToArray = y;
})(Xe ||= {});
var Ze = null;
function Qe(e) {
	return Ze?.trackDisposable(e), e;
}
function $e(e) {
	Ze?.markAsDisposed(e);
}
function et(e, t) {
	Ze?.setParent(e, t);
}
function tt(e) {
	return Ze?.markAsSingleton(e), e;
}
function nt(e) {
	if (Xe.is(e)) {
		let t = [];
		for (let n of e) if (n) try {
			n.dispose();
		} catch (e) {
			t.push(e);
		}
		if (t.length === 1) throw t[0];
		if (t.length > 1) throw AggregateError(t, "Encountered errors while disposing of store");
		return Array.isArray(e) ? [] : e;
	}
	if (e) return e.dispose(), e;
}
function rt(...e) {
	return D(() => nt(e));
}
function D(e) {
	let t = Qe({ dispose: Ye(() => {
		$e(t), e();
	}) });
	return t;
}
var it = class e {
	constructor() {
		this._toDispose = /* @__PURE__ */ new Set(), this._isDisposed = !1, Qe(this);
	}
	dispose() {
		this._isDisposed || ($e(this), this._isDisposed = !0, this.clear());
	}
	get isDisposed() {
		return this._isDisposed;
	}
	clear() {
		if (this._toDispose.size !== 0) try {
			nt(this._toDispose);
		} finally {
			this._toDispose.clear();
		}
	}
	add(t) {
		if (!t) return t;
		if (t === this) throw Error("Cannot register a disposable on itself!");
		return et(t, this), this._isDisposed ? e.DISABLE_DISPOSED_WARNING || console.warn((/* @__PURE__ */ Error("Trying to add a disposable to a DisposableStore that has already been disposed of. The added object will be leaked!")).stack) : this._toDispose.add(t), t;
	}
	delete(e) {
		if (e) {
			if (e === this) throw Error("Cannot dispose a disposable on itself!");
			this._toDispose.delete(e), e.dispose();
		}
	}
	deleteAndLeak(e) {
		e && this._toDispose.has(e) && (this._toDispose.delete(e), et(e, null));
	}
};
it.DISABLE_DISPOSED_WARNING = !1;
var at = it, O = class {
	constructor() {
		this._store = new at(), Qe(this), et(this._store, this);
	}
	dispose() {
		$e(this), this._store.dispose();
	}
	_register(e) {
		if (e === this) throw Error("Cannot register a disposable on itself!");
		return this._store.add(e);
	}
};
O.None = Object.freeze({ dispose() {} });
var ot = class {
	constructor() {
		this._isDisposed = !1, Qe(this);
	}
	get value() {
		return this._isDisposed ? void 0 : this._value;
	}
	set value(e) {
		this._isDisposed || e === this._value || (this._value?.dispose(), e && et(e, this), this._value = e);
	}
	clear() {
		this.value = void 0;
	}
	dispose() {
		this._isDisposed = !0, $e(this), this._value?.dispose(), this._value = void 0;
	}
	clearAndLeak() {
		let e = this._value;
		return this._value = void 0, e && et(e, null), e;
	}
}, st = typeof window == "object" ? window : globalThis, ct = class e {
	constructor(t) {
		this.element = t, this.next = e.Undefined, this.prev = e.Undefined;
	}
};
ct.Undefined = new ct(void 0);
var k = ct, lt = class {
	constructor() {
		this._first = k.Undefined, this._last = k.Undefined, this._size = 0;
	}
	get size() {
		return this._size;
	}
	isEmpty() {
		return this._first === k.Undefined;
	}
	clear() {
		let e = this._first;
		for (; e !== k.Undefined;) {
			let t = e.next;
			e.prev = k.Undefined, e.next = k.Undefined, e = t;
		}
		this._first = k.Undefined, this._last = k.Undefined, this._size = 0;
	}
	unshift(e) {
		return this._insert(e, !1);
	}
	push(e) {
		return this._insert(e, !0);
	}
	_insert(e, t) {
		let n = new k(e);
		if (this._first === k.Undefined) this._first = n, this._last = n;
		else if (t) {
			let e = this._last;
			this._last = n, n.prev = e, e.next = n;
		} else {
			let e = this._first;
			this._first = n, n.next = e, e.prev = n;
		}
		this._size += 1;
		let r = !1;
		return () => {
			r || (r = !0, this._remove(n));
		};
	}
	shift() {
		if (this._first !== k.Undefined) {
			let e = this._first.element;
			return this._remove(this._first), e;
		}
	}
	pop() {
		if (this._last !== k.Undefined) {
			let e = this._last.element;
			return this._remove(this._last), e;
		}
	}
	_remove(e) {
		if (e.prev !== k.Undefined && e.next !== k.Undefined) {
			let t = e.prev;
			t.next = e.next, e.next.prev = t;
		} else e.prev === k.Undefined && e.next === k.Undefined ? (this._first = k.Undefined, this._last = k.Undefined) : e.next === k.Undefined ? (this._last = this._last.prev, this._last.next = k.Undefined) : e.prev === k.Undefined && (this._first = this._first.next, this._first.prev = k.Undefined);
		--this._size;
	}
	*[Symbol.iterator]() {
		let e = this._first;
		for (; e !== k.Undefined;) yield e.element, e = e.next;
	}
}, ut = globalThis.performance && typeof globalThis.performance.now == "function", dt = class e {
	static create(t) {
		return new e(t);
	}
	constructor(e) {
		this._now = ut && e === !1 ? Date.now : globalThis.performance.now.bind(globalThis.performance), this._startTime = this._now(), this._stopTime = -1;
	}
	stop() {
		this._stopTime = this._now();
	}
	reset() {
		this._startTime = this._now(), this._stopTime = -1;
	}
	elapsed() {
		return this._stopTime === -1 ? this._now() - this._startTime : this._stopTime - this._startTime;
	}
}, ft;
((e) => {
	e.None = () => O.None;
	function t(e, t) {
		return d(e, () => {}, 0, void 0, !0, void 0, t);
	}
	e.defer = t;
	function n(e) {
		return (t, n = null, r) => {
			let i = !1, a;
			return a = e((e) => {
				if (!i) return a ? a.dispose() : i = !0, t.call(n, e);
			}, null, r), i && a.dispose(), a;
		};
	}
	e.once = n;
	function r(e, t, n) {
		return l((n, r = null, i) => e((e) => n.call(r, t(e)), null, i), n);
	}
	e.map = r;
	function i(e, t, n) {
		return l((n, r = null, i) => e((e) => {
			t(e), n.call(r, e);
		}, null, i), n);
	}
	e.forEach = i;
	function a(e, t, n) {
		return l((n, r = null, i) => e((e) => t(e) && n.call(r, e), null, i), n);
	}
	e.filter = a;
	function o(e) {
		return e;
	}
	e.signal = o;
	function s(...e) {
		return (t, n = null, r) => u(rt(...e.map((e) => e((e) => t.call(n, e)))), r);
	}
	e.any = s;
	function c(e, t, n, i) {
		let a = n;
		return r(e, (e) => (a = t(a, e), a), i);
	}
	e.reduce = c;
	function l(e, t) {
		let n, r = new A({
			onWillAddFirstListener() {
				n = e(r.fire, r);
			},
			onDidRemoveLastListener() {
				n?.dispose();
			}
		});
		return t?.add(r), r.event;
	}
	function u(e, t) {
		return t instanceof Array ? t.push(e) : t && t.add(e), e;
	}
	function d(e, t, n = 100, r = !1, i = !1, a, o) {
		let s, c, l, u = 0, d, f = new A({
			leakWarningThreshold: a,
			onWillAddFirstListener() {
				s = e((e) => {
					u++, c = t(c, e), r && !l && (f.fire(c), c = void 0), d = () => {
						let e = c;
						c = void 0, l = void 0, (!r || u > 1) && f.fire(e), u = 0;
					}, typeof n == "number" ? (clearTimeout(l), l = setTimeout(d, n)) : l === void 0 && (l = 0, queueMicrotask(d));
				});
			},
			onWillRemoveListener() {
				i && u > 0 && d?.();
			},
			onDidRemoveLastListener() {
				d = void 0, s.dispose();
			}
		});
		return o?.add(f), f.event;
	}
	e.debounce = d;
	function f(t, n = 0, r) {
		return e.debounce(t, (e, t) => e ? (e.push(t), e) : [t], n, void 0, !0, void 0, r);
	}
	e.accumulate = f;
	function p(e, t = (e, t) => e === t, n) {
		let r = !0, i;
		return a(e, (e) => {
			let n = r || !t(e, i);
			return r = !1, i = e, n;
		}, n);
	}
	e.latch = p;
	function m(t, n, r) {
		return [e.filter(t, n, r), e.filter(t, (e) => !n(e), r)];
	}
	e.split = m;
	function h(e, t = !1, n = [], r) {
		let i = n.slice(), a = e((e) => {
			i ? i.push(e) : s.fire(e);
		});
		r && r.add(a);
		let o = () => {
			i?.forEach((e) => s.fire(e)), i = null;
		}, s = new A({
			onWillAddFirstListener() {
				a || (a = e((e) => s.fire(e)), r && r.add(a));
			},
			onDidAddFirstListener() {
				i && (t ? setTimeout(o) : o());
			},
			onDidRemoveLastListener() {
				a && a.dispose(), a = null;
			}
		});
		return r && r.add(s), s.event;
	}
	e.buffer = h;
	function g(e, t) {
		return (n, r, i) => {
			let a = t(new v());
			return e(function(e) {
				let t = a.evaluate(e);
				t !== _ && n.call(r, t);
			}, void 0, i);
		};
	}
	e.chain = g;
	let _ = Symbol("HaltChainable");
	class v {
		constructor() {
			this.steps = [];
		}
		map(e) {
			return this.steps.push(e), this;
		}
		forEach(e) {
			return this.steps.push((t) => (e(t), t)), this;
		}
		filter(e) {
			return this.steps.push((t) => e(t) ? t : _), this;
		}
		reduce(e, t) {
			let n = t;
			return this.steps.push((t) => (n = e(n, t), n)), this;
		}
		latch(e = (e, t) => e === t) {
			let t = !0, n;
			return this.steps.push((r) => {
				let i = t || !e(r, n);
				return t = !1, n = r, i ? r : _;
			}), this;
		}
		evaluate(e) {
			for (let t of this.steps) if (e = t(e), e === _) break;
			return e;
		}
	}
	function y(e, t, n = (e) => e) {
		let r = (...e) => i.fire(n(...e)), i = new A({
			onWillAddFirstListener: () => e.on(t, r),
			onDidRemoveLastListener: () => e.removeListener(t, r)
		});
		return i.event;
	}
	e.fromNodeEventEmitter = y;
	function ee(e, t, n = (e) => e) {
		let r = (...e) => i.fire(n(...e)), i = new A({
			onWillAddFirstListener: () => e.addEventListener(t, r),
			onDidRemoveLastListener: () => e.removeEventListener(t, r)
		});
		return i.event;
	}
	e.fromDOMEventEmitter = ee;
	function te(e) {
		return new Promise((t) => n(e)(t));
	}
	e.toPromise = te;
	function ne(e) {
		let t = new A();
		return e.then((e) => {
			t.fire(e);
		}, () => {
			t.fire(void 0);
		}).finally(() => {
			t.dispose();
		}), t.event;
	}
	e.fromPromise = ne;
	function re(e, t) {
		return e((e) => t.fire(e));
	}
	e.forward = re;
	function ie(e, t, n) {
		return t(n), e((e) => t(e));
	}
	e.runAndSubscribe = ie;
	class ae {
		constructor(e, t) {
			this._observable = e, this._counter = 0, this._hasChanged = !1;
			let n = {
				onWillAddFirstListener: () => {
					e.addObserver(this);
				},
				onDidRemoveLastListener: () => {
					e.removeObserver(this);
				}
			};
			this.emitter = new A(n), t && t.add(this.emitter);
		}
		beginUpdate(e) {
			this._counter++;
		}
		handlePossibleChange(e) {}
		handleChange(e, t) {
			this._hasChanged = !0;
		}
		endUpdate(e) {
			this._counter--, this._counter === 0 && (this._observable.reportChanges(), this._hasChanged && (this._hasChanged = !1, this.emitter.fire(this._observable.get())));
		}
	}
	function oe(e, t) {
		return new ae(e, t).emitter.event;
	}
	e.fromObservable = oe;
	function b(e) {
		return (t, n, r) => {
			let i = 0, a = !1, o = {
				beginUpdate() {
					i++;
				},
				endUpdate() {
					i--, i === 0 && (e.reportChanges(), a && (a = !1, t.call(n)));
				},
				handlePossibleChange() {},
				handleChange() {
					a = !0;
				}
			};
			e.addObserver(o), e.reportChanges();
			let s = { dispose() {
				e.removeObserver(o);
			} };
			return r instanceof at ? r.add(s) : Array.isArray(r) && r.push(s), s;
		};
	}
	e.fromObservableLight = b;
})(ft ||= {});
var pt = class e {
	constructor(t) {
		this.listenerCount = 0, this.invocationCount = 0, this.elapsedOverall = 0, this.durations = [], this.name = `${t}_${e._idPool++}`, e.all.add(this);
	}
	start(e) {
		this._stopWatch = new dt(), this.listenerCount = e;
	}
	stop() {
		if (this._stopWatch) {
			let e = this._stopWatch.elapsed();
			this.durations.push(e), this.elapsedOverall += e, this.invocationCount += 1, this._stopWatch = void 0;
		}
	}
};
pt.all = /* @__PURE__ */ new Set(), pt._idPool = 0;
var mt = pt, ht = -1, gt = class e {
	constructor(t, n, r = (e._idPool++).toString(16).padStart(3, "0")) {
		this._errorHandler = t, this.threshold = n, this.name = r, this._warnCountdown = 0;
	}
	dispose() {
		this._stacks?.clear();
	}
	check(e, t) {
		let n = this.threshold;
		if (n <= 0 || t < n) return;
		this._stacks ||= /* @__PURE__ */ new Map();
		let r = this._stacks.get(e.value) || 0;
		if (this._stacks.set(e.value, r + 1), --this._warnCountdown, this._warnCountdown <= 0) {
			this._warnCountdown = n * .5;
			let [e, r] = this.getMostFrequentStack(), i = `[${this.name}] potential listener LEAK detected, having ${t} listeners already. MOST frequent listener (${r}):`;
			console.warn(i), console.warn(e);
			let a = new yt(i, e);
			this._errorHandler(a);
		}
		return () => {
			let t = this._stacks.get(e.value) || 0;
			this._stacks.set(e.value, t - 1);
		};
	}
	getMostFrequentStack() {
		if (!this._stacks) return;
		let e, t = 0;
		for (let [n, r] of this._stacks) (!e || t < r) && (e = [n, r], t = r);
		return e;
	}
};
gt._idPool = 1;
var _t = gt, vt = class e {
	constructor(e) {
		this.value = e;
	}
	static create() {
		return new e((/* @__PURE__ */ Error()).stack ?? "");
	}
	print() {
		console.warn(this.value.split("\n").slice(2).join("\n"));
	}
}, yt = class extends Error {
	constructor(e, t) {
		super(e), this.name = "ListenerLeakError", this.stack = t;
	}
}, bt = class extends Error {
	constructor(e, t) {
		super(e), this.name = "ListenerRefusalError", this.stack = t;
	}
}, xt = 0, St = class {
	constructor(e) {
		this.value = e, this.id = xt++;
	}
}, Ct = 2, A = class {
	constructor(e) {
		this._size = 0, this._options = e, this._leakageMon = ht > 0 || this._options?.leakWarningThreshold ? new _t(e?.onListenerError ?? ze, this._options?.leakWarningThreshold ?? ht) : void 0, this._perfMon = this._options?._profName ? new mt(this._options._profName) : void 0, this._deliveryQueue = this._options?.deliveryQueue;
	}
	dispose() {
		this._disposed || (this._disposed = !0, this._deliveryQueue?.current === this && this._deliveryQueue.reset(), this._listeners && (this._listeners = void 0, this._size = 0), this._options?.onDidRemoveLastListener?.(), this._leakageMon?.dispose());
	}
	get event() {
		return this._event ??= (e, t, n) => {
			if (this._leakageMon && this._size > this._leakageMon.threshold ** 2) {
				let e = `[${this._leakageMon.name}] REFUSES to accept new listeners because it exceeded its threshold by far (${this._size} vs ${this._leakageMon.threshold})`;
				console.warn(e);
				let t = this._leakageMon.getMostFrequentStack() ?? ["UNKNOWN stack", -1], n = new bt(`${e}. HINT: Stack shows most frequent listener (${t[1]}-times)`, t[0]);
				return (this._options?.onListenerError || ze)(n), O.None;
			}
			if (this._disposed) return O.None;
			t && (e = e.bind(t));
			let r = new St(e), i;
			this._leakageMon && this._size >= Math.ceil(this._leakageMon.threshold * .2) && (r.stack = vt.create(), i = this._leakageMon.check(r.stack, this._size + 1)), this._listeners ? this._listeners instanceof St ? (this._deliveryQueue ??= new wt(), this._listeners = [this._listeners, r]) : this._listeners.push(r) : (this._options?.onWillAddFirstListener?.(this), this._listeners = r, this._options?.onDidAddFirstListener?.(this)), this._size++;
			let a = D(() => {
				i?.(), this._removeListener(r);
			});
			return n instanceof at ? n.add(a) : Array.isArray(n) && n.push(a), a;
		}, this._event;
	}
	_removeListener(e) {
		if (this._options?.onWillRemoveListener?.(this), !this._listeners) return;
		if (this._size === 1) {
			this._listeners = void 0, this._options?.onDidRemoveLastListener?.(this), this._size = 0;
			return;
		}
		let t = this._listeners, n = t.indexOf(e);
		if (n === -1) throw console.log("disposed?", this._disposed), console.log("size?", this._size), console.log("arr?", JSON.stringify(this._listeners)), /* @__PURE__ */ Error("Attempted to dispose unknown listener");
		this._size--, t[n] = void 0;
		let r = this._deliveryQueue.current === this;
		if (this._size * Ct <= t.length) {
			let e = 0;
			for (let n = 0; n < t.length; n++) t[n] ? t[e++] = t[n] : r && (this._deliveryQueue.end--, e < this._deliveryQueue.i && this._deliveryQueue.i--);
			t.length = e;
		}
	}
	_deliver(e, t) {
		if (!e) return;
		let n = this._options?.onListenerError || ze;
		if (!n) e.value(t);
		else try {
			e.value(t);
		} catch (e) {
			n(e);
		}
	}
	_deliverQueue(e) {
		let t = e.current._listeners;
		for (; e.i < e.end;) this._deliver(t[e.i++], e.value);
		e.reset();
	}
	fire(e) {
		if (this._deliveryQueue?.current && (this._deliverQueue(this._deliveryQueue), this._perfMon?.stop()), this._perfMon?.start(this._size), this._listeners) {
			if (this._listeners instanceof St) this._deliver(this._listeners, e);
			else {
				let t = this._deliveryQueue;
				t.enqueue(this, e, this._listeners.length), this._deliverQueue(t);
			}
		}
		this._perfMon?.stop();
	}
	hasListeners() {
		return this._size > 0;
	}
}, wt = class {
	constructor() {
		this.i = -1, this.end = 0;
	}
	enqueue(e, t, n) {
		this.i = 0, this.end = n, this.current = e, this.value = t;
	}
	reset() {
		this.i = this.end, this.current = void 0, this.value = void 0;
	}
}, Tt = class {
	constructor() {
		this.mapWindowIdToZoomLevel = /* @__PURE__ */ new Map(), this._onDidChangeZoomLevel = new A(), this.onDidChangeZoomLevel = this._onDidChangeZoomLevel.event, this.mapWindowIdToZoomFactor = /* @__PURE__ */ new Map(), this._onDidChangeFullscreen = new A(), this.onDidChangeFullscreen = this._onDidChangeFullscreen.event, this.mapWindowIdToFullScreen = /* @__PURE__ */ new Map();
	}
	getZoomLevel(e) {
		return this.mapWindowIdToZoomLevel.get(this.getWindowId(e)) ?? 0;
	}
	setZoomLevel(e, t) {
		if (this.getZoomLevel(t) === e) return;
		let n = this.getWindowId(t);
		this.mapWindowIdToZoomLevel.set(n, e), this._onDidChangeZoomLevel.fire(n);
	}
	getZoomFactor(e) {
		return this.mapWindowIdToZoomFactor.get(this.getWindowId(e)) ?? 1;
	}
	setZoomFactor(e, t) {
		this.mapWindowIdToZoomFactor.set(this.getWindowId(t), e);
	}
	setFullscreen(e, t) {
		if (this.isFullscreen(t) === e) return;
		let n = this.getWindowId(t);
		this.mapWindowIdToFullScreen.set(n, e), this._onDidChangeFullscreen.fire(n);
	}
	isFullscreen(e) {
		return !!this.mapWindowIdToFullScreen.get(this.getWindowId(e));
	}
	getWindowId(e) {
		return e.vscodeWindowId;
	}
};
Tt.INSTANCE = new Tt();
var Et = Tt;
function Dt(e, t, n) {
	typeof t == "string" && (t = e.matchMedia(t)), t.addEventListener("change", n);
}
Et.INSTANCE.onDidChangeZoomLevel;
function Ot(e) {
	return Et.INSTANCE.getZoomFactor(e);
}
Et.INSTANCE.onDidChangeFullscreen;
var kt = typeof navigator == "object" ? navigator.userAgent : "", At = kt.indexOf("Firefox") >= 0, jt = kt.indexOf("AppleWebKit") >= 0, Mt = kt.indexOf("Chrome") >= 0, Nt = !Mt && kt.indexOf("Safari") >= 0;
kt.indexOf("Electron/"), kt.indexOf("Android");
var Pt = !1;
if (typeof st.matchMedia == "function") {
	let e = st.matchMedia("(display-mode: standalone) or (display-mode: window-controls-overlay)"), t = st.matchMedia("(display-mode: fullscreen)");
	Pt = e.matches, Dt(st, e, ({ matches: e }) => {
		Pt && t.matches || (Pt = e);
	});
}
function Ft() {
	return Pt;
}
var It = "en", Lt = !1, Rt = !1, zt = !1, Bt = !1, Vt = !1, Ht = It, Ut, Wt = globalThis, Gt;
typeof Wt.vscode < "u" && typeof Wt.vscode.process < "u" ? Gt = Wt.vscode.process : typeof process < "u" && typeof process?.versions?.node == "string" && (Gt = process);
var Kt = typeof Gt?.versions?.electron == "string" && Gt?.type === "renderer";
if (typeof Gt == "object") {
	Lt = Gt.platform === "win32", Rt = Gt.platform === "darwin", zt = Gt.platform === "linux", zt && Gt.env.SNAP && Gt.env.SNAP_REVISION, Gt.env.CI || Gt.env.BUILD_ARTIFACTSTAGINGDIRECTORY, Ht = It;
	let e = Gt.env.VSCODE_NLS_CONFIG;
	if (e) try {
		let t = JSON.parse(e);
		t.userLocale, t.osLocale, Ht = t.resolvedLanguage || It, t.languagePack?.translationsConfigFile;
	} catch {}
	Bt = !0;
} else typeof navigator == "object" && !Kt ? (Ut = navigator.userAgent, Lt = Ut.indexOf("Windows") >= 0, Rt = Ut.indexOf("Macintosh") >= 0, (Ut.indexOf("Macintosh") >= 0 || Ut.indexOf("iPad") >= 0 || Ut.indexOf("iPhone") >= 0) && navigator.maxTouchPoints && navigator.maxTouchPoints, zt = Ut.indexOf("Linux") >= 0, Ut?.indexOf("Mobi"), Vt = !0, Ht = globalThis._VSCODE_NLS_LANGUAGE || It, navigator.language.toLowerCase()) : console.error("Unable to resolve platform.");
var qt = Lt, Jt = Rt, Yt = zt, Xt = Bt;
Vt && typeof Wt.importScripts == "function" && Wt.origin;
var Zt = Ut, Qt = Ht, $t;
((e) => {
	function t() {
		return Qt;
	}
	e.value = t;
	function n() {
		return Qt.length === 2 ? Qt === "en" : Qt.length >= 3 && Qt[0] === "e" && Qt[1] === "n" && Qt[2] === "-";
	}
	e.isDefaultVariant = n;
	function r() {
		return Qt === "en";
	}
	e.isDefault = r;
})($t ||= {});
var en = typeof Wt.postMessage == "function" && !Wt.importScripts;
(() => {
	if (en) {
		let e = [];
		Wt.addEventListener("message", (t) => {
			if (t.data && t.data.vscodeScheduleAsyncWork) for (let n = 0, r = e.length; n < r; n++) {
				let r = e[n];
				if (r.id === t.data.vscodeScheduleAsyncWork) {
					e.splice(n, 1), r.callback();
					return;
				}
			}
		});
		let t = 0;
		return (n) => {
			let r = ++t;
			e.push({
				id: r,
				callback: n
			}), Wt.postMessage({ vscodeScheduleAsyncWork: r }, "*");
		};
	}
	return (e) => setTimeout(e);
})();
var tn = !!(Zt && Zt.indexOf("Chrome") >= 0);
Zt && Zt.indexOf("Firefox"), !tn && Zt && Zt.indexOf("Safari"), Zt && Zt.indexOf("Edg/"), Zt && Zt.indexOf("Android");
var nn = typeof navigator == "object" ? navigator : {};
Xt || document.queryCommandSupported && document.queryCommandSupported("copy") || nn && nn.clipboard && nn.clipboard.writeText, Xt || nn && nn.clipboard && nn.clipboard.readText, Xt || Ft() || nn.keyboard, "ontouchstart" in st || nn.maxTouchPoints, st.PointerEvent && ("ontouchstart" in st || navigator.maxTouchPoints);
var rn = class {
	constructor() {
		this._keyCodeToStr = [], this._strToKeyCode = Object.create(null);
	}
	define(e, t) {
		this._keyCodeToStr[e] = t, this._strToKeyCode[t.toLowerCase()] = e;
	}
	keyCodeToStr(e) {
		return this._keyCodeToStr[e];
	}
	strToKeyCode(e) {
		return this._strToKeyCode[e.toLowerCase()] || 0;
	}
}, an = new rn(), on = new rn(), sn = new rn(), cn = Array(230), ln;
((e) => {
	function t(e) {
		return an.keyCodeToStr(e);
	}
	e.toString = t;
	function n(e) {
		return an.strToKeyCode(e);
	}
	e.fromString = n;
	function r(e) {
		return on.keyCodeToStr(e);
	}
	e.toUserSettingsUS = r;
	function i(e) {
		return sn.keyCodeToStr(e);
	}
	e.toUserSettingsGeneral = i;
	function a(e) {
		return on.strToKeyCode(e) || sn.strToKeyCode(e);
	}
	e.fromUserSettings = a;
	function o(e) {
		if (e >= 98 && e <= 113) return null;
		switch (e) {
			case 16: return "Up";
			case 18: return "Down";
			case 15: return "Left";
			case 17: return "Right";
		}
		return an.keyCodeToStr(e);
	}
	e.toElectronAccelerator = o;
})(ln ||= {});
var un = class e {
	constructor(e, t, n, r, i) {
		this.ctrlKey = e, this.shiftKey = t, this.altKey = n, this.metaKey = r, this.keyCode = i;
	}
	equals(t) {
		return t instanceof e && this.ctrlKey === t.ctrlKey && this.shiftKey === t.shiftKey && this.altKey === t.altKey && this.metaKey === t.metaKey && this.keyCode === t.keyCode;
	}
	getHashCode() {
		return `K${this.ctrlKey ? "1" : "0"}${this.shiftKey ? "1" : "0"}${this.altKey ? "1" : "0"}${this.metaKey ? "1" : "0"}${this.keyCode}`;
	}
	isModifierKey() {
		return this.keyCode === 0 || this.keyCode === 5 || this.keyCode === 57 || this.keyCode === 6 || this.keyCode === 4;
	}
	toKeybinding() {
		return new dn([this]);
	}
	isDuplicateModifierCase() {
		return this.ctrlKey && this.keyCode === 5 || this.shiftKey && this.keyCode === 4 || this.altKey && this.keyCode === 6 || this.metaKey && this.keyCode === 57;
	}
}, dn = class {
	constructor(e) {
		if (e.length === 0) throw Ue("chords");
		this.chords = e;
	}
	getHashCode() {
		let e = "";
		for (let t = 0, n = this.chords.length; t < n; t++) t !== 0 && (e += ";"), e += this.chords[t].getHashCode();
		return e;
	}
	equals(e) {
		if (e === null || this.chords.length !== e.chords.length) return !1;
		for (let t = 0; t < this.chords.length; t++) if (!this.chords[t].equals(e.chords[t])) return !1;
		return !0;
	}
};
function fn(e) {
	if (e.charCode) {
		let t = String.fromCharCode(e.charCode).toUpperCase();
		return ln.fromString(t);
	}
	let t = e.keyCode;
	if (t === 3) return 7;
	if (At) switch (t) {
		case 59: return 85;
		case 60:
			if (Yt) return 97;
			break;
		case 61: return 86;
		case 107: return 109;
		case 109: return 111;
		case 173: return 88;
		case 224: if (Jt) return 57;
	}
	else if (jt && (Jt && t === 93 || !Jt && t === 92)) return 57;
	return cn[t] || 0;
}
var pn = Jt ? 256 : 2048, mn = 512, hn = 1024, gn = Jt ? 2048 : 256, _n = class {
	constructor(e) {
		this._standardKeyboardEventBrand = !0;
		let t = e;
		this.browserEvent = t, this.target = t.target, this.ctrlKey = t.ctrlKey, this.shiftKey = t.shiftKey, this.altKey = t.altKey, this.metaKey = t.metaKey, this.altGraphKey = t.getModifierState?.("AltGraph"), this.keyCode = fn(t), this.code = t.code, this.ctrlKey = this.ctrlKey || this.keyCode === 5, this.altKey = this.altKey || this.keyCode === 6, this.shiftKey = this.shiftKey || this.keyCode === 4, this.metaKey = this.metaKey || this.keyCode === 57, this._asKeybinding = this._computeKeybinding(), this._asKeyCodeChord = this._computeKeyCodeChord();
	}
	preventDefault() {
		this.browserEvent && this.browserEvent.preventDefault && this.browserEvent.preventDefault();
	}
	stopPropagation() {
		this.browserEvent && this.browserEvent.stopPropagation && this.browserEvent.stopPropagation();
	}
	toKeyCodeChord() {
		return this._asKeyCodeChord;
	}
	equals(e) {
		return this._asKeybinding === e;
	}
	_computeKeybinding() {
		let e = 0;
		this.keyCode !== 5 && this.keyCode !== 4 && this.keyCode !== 6 && this.keyCode !== 57 && (e = this.keyCode);
		let t = 0;
		return this.ctrlKey && (t |= pn), this.altKey && (t |= mn), this.shiftKey && (t |= hn), this.metaKey && (t |= gn), t |= e, t;
	}
	_computeKeyCodeChord() {
		let e = 0;
		return this.keyCode !== 5 && this.keyCode !== 4 && this.keyCode !== 6 && this.keyCode !== 57 && (e = this.keyCode), new un(this.ctrlKey, this.shiftKey, this.altKey, this.metaKey, e);
	}
}, vn = /* @__PURE__ */ new WeakMap();
function yn(e) {
	if (!e.parent || e.parent === e) return null;
	try {
		let t = e.location, n = e.parent.location;
		if (t.origin !== "null" && n.origin !== "null" && t.origin !== n.origin) return null;
	} catch {
		return null;
	}
	return e.parent;
}
var bn = class {
	static getSameOriginWindowChain(e) {
		let t = vn.get(e);
		if (!t) {
			t = [], vn.set(e, t);
			let n = e, r;
			do
				r = yn(n), r ? t.push({
					window: new WeakRef(n),
					iframeElement: n.frameElement || null
				}) : t.push({
					window: new WeakRef(n),
					iframeElement: null
				}), n = r;
			while (n);
		}
		return t.slice(0);
	}
	static getPositionOfChildWindowRelativeToAncestorWindow(e, t) {
		if (!t || e === t) return {
			top: 0,
			left: 0
		};
		let n = 0, r = 0, i = this.getSameOriginWindowChain(e);
		for (let e of i) {
			let i = e.window.deref();
			if (n += i?.scrollY ?? 0, r += i?.scrollX ?? 0, i === t || !e.iframeElement) break;
			let a = e.iframeElement.getBoundingClientRect();
			n += a.top, r += a.left;
		}
		return {
			top: n,
			left: r
		};
	}
}, xn = class {
	constructor(e, t) {
		this.timestamp = Date.now(), this.browserEvent = t, this.leftButton = t.button === 0, this.middleButton = t.button === 1, this.rightButton = t.button === 2, this.buttons = t.buttons, this.target = t.target, this.detail = t.detail || 1, t.type === "dblclick" && (this.detail = 2), this.ctrlKey = t.ctrlKey, this.shiftKey = t.shiftKey, this.altKey = t.altKey, this.metaKey = t.metaKey, typeof t.pageX == "number" ? (this.posx = t.pageX, this.posy = t.pageY) : (this.posx = t.clientX + this.target.ownerDocument.body.scrollLeft + this.target.ownerDocument.documentElement.scrollLeft, this.posy = t.clientY + this.target.ownerDocument.body.scrollTop + this.target.ownerDocument.documentElement.scrollTop);
		let n = bn.getPositionOfChildWindowRelativeToAncestorWindow(e, t.view);
		this.posx -= n.left, this.posy -= n.top;
	}
	preventDefault() {
		this.browserEvent.preventDefault();
	}
	stopPropagation() {
		this.browserEvent.stopPropagation();
	}
}, Sn = class {
	constructor(e, t = 0, n = 0) {
		this.browserEvent = e || null, this.target = e ? e.target || e.targetNode || e.srcElement : null, this.deltaY = n, this.deltaX = t;
		let r = !1;
		if (Mt) {
			let e = navigator.userAgent.match(/Chrome\/(\d+)/);
			r = (e ? parseInt(e[1]) : 123) <= 122;
		}
		if (e) {
			let t = e, n = e, i = e.view?.devicePixelRatio || 1;
			if (typeof t.wheelDeltaY < "u") this.deltaY = r ? t.wheelDeltaY / (120 * i) : t.wheelDeltaY / 120;
			else if (typeof n.VERTICAL_AXIS < "u" && n.axis === n.VERTICAL_AXIS) this.deltaY = -n.detail / 3;
			else if (e.type === "wheel") {
				let t = e;
				this.deltaY = t.deltaMode === t.DOM_DELTA_LINE ? At && !Jt ? -e.deltaY / 3 : -e.deltaY : -e.deltaY / 40;
			}
			if (typeof t.wheelDeltaX < "u") this.deltaX = Nt && qt ? -(t.wheelDeltaX / 120) : r ? t.wheelDeltaX / (120 * i) : t.wheelDeltaX / 120;
			else if (typeof n.HORIZONTAL_AXIS < "u" && n.axis === n.HORIZONTAL_AXIS) this.deltaX = -e.detail / 3;
			else if (e.type === "wheel") {
				let t = e;
				this.deltaX = t.deltaMode === t.DOM_DELTA_LINE ? At && !Jt ? -e.deltaX / 3 : -e.deltaX : -e.deltaX / 40;
			}
			this.deltaY === 0 && this.deltaX === 0 && e.wheelDelta && (this.deltaY = r ? e.wheelDelta / (120 * i) : e.wheelDelta / 120);
		}
	}
	preventDefault() {
		this.browserEvent?.preventDefault();
	}
	stopPropagation() {
		this.browserEvent?.stopPropagation();
	}
}, Cn = Object.freeze(function(e, t) {
	let n = setTimeout(e.bind(t), 0);
	return { dispose() {
		clearTimeout(n);
	} };
}), wn;
((e) => {
	function t(t) {
		return t === e.None || t === e.Cancelled || t instanceof Tn ? !0 : !t || typeof t != "object" ? !1 : typeof t.isCancellationRequested == "boolean" && typeof t.onCancellationRequested == "function";
	}
	e.isCancellationToken = t, e.None = Object.freeze({
		isCancellationRequested: !1,
		onCancellationRequested: ft.None
	}), e.Cancelled = Object.freeze({
		isCancellationRequested: !0,
		onCancellationRequested: Cn
	});
})(wn ||= {});
var Tn = class {
	constructor() {
		this._isCancelled = !1, this._emitter = null;
	}
	cancel() {
		this._isCancelled || (this._isCancelled = !0, this._emitter && (this._emitter.fire(void 0), this.dispose()));
	}
	get isCancellationRequested() {
		return this._isCancelled;
	}
	get onCancellationRequested() {
		return this._isCancelled ? Cn : (this._emitter ||= new A(), this._emitter.event);
	}
	dispose() {
		this._emitter &&= (this._emitter.dispose(), null);
	}
}, En = class {
	constructor(e, t) {
		this._isDisposed = !1, this._token = -1, typeof e == "function" && typeof t == "number" && this.setIfNotSet(e, t);
	}
	dispose() {
		this.cancel(), this._isDisposed = !0;
	}
	cancel() {
		this._token !== -1 && (clearTimeout(this._token), this._token = -1);
	}
	cancelAndSet(e, t) {
		if (this._isDisposed) throw new Ge("Calling 'cancelAndSet' on a disposed TimeoutTimer");
		this.cancel(), this._token = setTimeout(() => {
			this._token = -1, e();
		}, t);
	}
	setIfNotSet(e, t) {
		if (this._isDisposed) throw new Ge("Calling 'setIfNotSet' on a disposed TimeoutTimer");
		this._token === -1 && (this._token = setTimeout(() => {
			this._token = -1, e();
		}, t));
	}
}, Dn = class {
	constructor() {
		this.disposable = void 0, this.isDisposed = !1;
	}
	cancel() {
		this.disposable?.dispose(), this.disposable = void 0;
	}
	cancelAndSet(e, t, n = globalThis) {
		if (this.isDisposed) throw new Ge("Calling 'cancelAndSet' on a disposed IntervalTimer");
		this.cancel();
		let r = n.setInterval(() => {
			e();
		}, t);
		this.disposable = D(() => {
			n.clearInterval(r), this.disposable = void 0;
		});
	}
	dispose() {
		this.cancel(), this.isDisposed = !0;
	}
};
(function() {
	typeof globalThis.requestIdleCallback != "function" || globalThis.cancelIdleCallback;
})();
var On;
((e) => {
	async function t(e) {
		let t, n = await Promise.all(e.map((e) => e.then((e) => e, (e) => {
			t ||= e;
		})));
		if (typeof t < "u") throw t;
		return n;
	}
	e.settled = t;
	function n(e) {
		return new Promise(async (t, n) => {
			try {
				await e(t, n);
			} catch (e) {
				n(e);
			}
		});
	}
	e.withAsyncBody = n;
})(On ||= {});
var kn = class e {
	static fromArray(t) {
		return new e((e) => {
			e.emitMany(t);
		});
	}
	static fromPromise(t) {
		return new e(async (e) => {
			e.emitMany(await t);
		});
	}
	static fromPromises(t) {
		return new e(async (e) => {
			await Promise.all(t.map(async (t) => e.emitOne(await t)));
		});
	}
	static merge(t) {
		return new e(async (e) => {
			await Promise.all(t.map(async (t) => {
				for await (let n of t) e.emitOne(n);
			}));
		});
	}
	constructor(e, t) {
		this._state = 0, this._results = [], this._error = null, this._onReturn = t, this._onStateChanged = new A(), queueMicrotask(async () => {
			let t = {
				emitOne: (e) => this.emitOne(e),
				emitMany: (e) => this.emitMany(e),
				reject: (e) => this.reject(e)
			};
			try {
				await Promise.resolve(e(t)), this.resolve();
			} catch (e) {
				this.reject(e);
			} finally {
				t.emitOne = void 0, t.emitMany = void 0, t.reject = void 0;
			}
		});
	}
	[Symbol.asyncIterator]() {
		let e = 0;
		return {
			next: async () => {
				do {
					if (this._state === 2) throw this._error;
					if (e < this._results.length) return {
						done: !1,
						value: this._results[e++]
					};
					if (this._state === 1) return {
						done: !0,
						value: void 0
					};
					await ft.toPromise(this._onStateChanged.event);
				} while (1);
			},
			return: async () => (this._onReturn?.(), {
				done: !0,
				value: void 0
			})
		};
	}
	static map(t, n) {
		return new e(async (e) => {
			for await (let r of t) e.emitOne(n(r));
		});
	}
	map(t) {
		return e.map(this, t);
	}
	static filter(t, n) {
		return new e(async (e) => {
			for await (let r of t) n(r) && e.emitOne(r);
		});
	}
	filter(t) {
		return e.filter(this, t);
	}
	static coalesce(t) {
		return e.filter(t, (e) => !!e);
	}
	coalesce() {
		return e.coalesce(this);
	}
	static async toPromise(e) {
		let t = [];
		for await (let n of e) t.push(n);
		return t;
	}
	toPromise() {
		return e.toPromise(this);
	}
	emitOne(e) {
		this._state === 0 && (this._results.push(e), this._onStateChanged.fire());
	}
	emitMany(e) {
		this._state === 0 && (this._results = this._results.concat(e), this._onStateChanged.fire());
	}
	resolve() {
		this._state === 0 && (this._state = 1, this._onStateChanged.fire());
	}
	reject(e) {
		this._state === 0 && (this._state = 2, this._error = e, this._onStateChanged.fire());
	}
};
kn.EMPTY = kn.fromArray([]);
function An(e) {
	return jn(e, 0);
}
function jn(e, t) {
	switch (typeof e) {
		case "object": return e === null ? Mn(349, t) : Array.isArray(e) ? Fn(e, t) : In(e, t);
		case "string": return Pn(e, t);
		case "boolean": return Nn(e, t);
		case "number": return Mn(e, t);
		case "undefined": return Mn(937, t);
		default: return Mn(617, t);
	}
}
function Mn(e, t) {
	return (t << 5) - t + e | 0;
}
function Nn(e, t) {
	return Mn(e ? 433 : 863, t);
}
function Pn(e, t) {
	t = Mn(149417, t);
	for (let n = 0, r = e.length; n < r; n++) t = Mn(e.charCodeAt(n), t);
	return t;
}
function Fn(e, t) {
	return t = Mn(104579, t), e.reduce((e, t) => jn(t, e), t);
}
function In(e, t) {
	return t = Mn(181387, t), Object.keys(e).sort().reduce((t, n) => (t = Pn(n, t), jn(e[n], t)), t);
}
var { registerWindow: Ln, getWindow: Rn, getDocument: zn, getWindows: Bn, getWindowsCount: Vn, getWindowId: Hn, getWindowById: Un, hasWindow: Wn, onDidRegisterWindow: Gn, onWillUnregisterWindow: Kn, onDidUnregisterWindow: qn } = function() {
	let e = /* @__PURE__ */ new Map(), t = {
		window: st,
		disposables: new at()
	};
	e.set(st.vscodeWindowId, t);
	let n = new A(), r = new A(), i = new A();
	function a(n, r) {
		return (typeof n == "number" ? e.get(n) : void 0) ?? (r ? t : void 0);
	}
	return {
		onDidRegisterWindow: n.event,
		onWillUnregisterWindow: i.event,
		onDidUnregisterWindow: r.event,
		registerWindow(t) {
			if (e.has(t.vscodeWindowId)) return O.None;
			let a = new at(), o = {
				window: t,
				disposables: a.add(new at())
			};
			return e.set(t.vscodeWindowId, o), a.add(D(() => {
				e.delete(t.vscodeWindowId), r.fire(t);
			})), a.add(j(t, rr.BEFORE_UNLOAD, () => {
				i.fire(t);
			})), n.fire(o), a;
		},
		getWindows() {
			return e.values();
		},
		getWindowsCount() {
			return e.size;
		},
		getWindowId(e) {
			return e.vscodeWindowId;
		},
		hasWindow(t) {
			return e.has(t);
		},
		getWindowById: a,
		getWindow(e) {
			let t = e;
			if (t?.ownerDocument?.defaultView) return t.ownerDocument.defaultView.window;
			let n = e;
			return n?.view ? n.view.window : st;
		},
		getDocument(e) {
			return Rn(e).document;
		}
	};
}(), Jn = class {
	constructor(e, t, n, r) {
		this._node = e, this._type = t, this._handler = n, this._options = r || !1, this._node.addEventListener(this._type, this._handler, this._options);
	}
	dispose() {
		this._handler &&= (this._node.removeEventListener(this._type, this._handler, this._options), this._node = null, null);
	}
};
function j(e, t, n, r) {
	return new Jn(e, t, n, r);
}
function Yn(e, t) {
	return function(n) {
		return t(new xn(e, n));
	};
}
function Xn(e) {
	return function(t) {
		return e(new _n(t));
	};
}
var Zn = function(e, t, n, r) {
	let i = n;
	return t === "click" || t === "mousedown" || t === "contextmenu" ? i = Yn(Rn(e), n) : (t === "keydown" || t === "keypress" || t === "keyup") && (i = Xn(n)), j(e, t, i, r);
}, Qn, $n = class extends Dn {
	constructor(e) {
		super(), this.defaultTarget = e && Rn(e);
	}
	cancelAndSet(e, t, n) {
		return super.cancelAndSet(e, t, n ?? this.defaultTarget);
	}
}, er = class {
	constructor(e, t = 0) {
		this._runner = e, this.priority = t, this._canceled = !1;
	}
	dispose() {
		this._canceled = !0;
	}
	execute() {
		if (!this._canceled) try {
			this._runner();
		} catch (e) {
			ze(e);
		}
	}
	static sort(e, t) {
		return t.priority - e.priority;
	}
};
(function() {
	let e = /* @__PURE__ */ new Map(), t = /* @__PURE__ */ new Map(), n = /* @__PURE__ */ new Map(), r = /* @__PURE__ */ new Map(), i = (i) => {
		n.set(i, !1);
		let a = e.get(i) ?? [];
		for (t.set(i, a), e.set(i, []), r.set(i, !0); a.length > 0;) a.sort(er.sort), a.shift().execute();
		r.set(i, !1);
	};
	Qn = (t, r, a = 0) => {
		let o = Hn(t), s = new er(r, a), c = e.get(o);
		return c || (c = [], e.set(o, c)), c.push(s), n.get(o) || (n.set(o, !0), t.requestAnimationFrame(() => i(o))), s;
	};
})();
var tr = class e {
	constructor(e, t) {
		this.width = e, this.height = t;
	}
	with(t = this.width, n = this.height) {
		return t !== this.width || n !== this.height ? new e(t, n) : this;
	}
	static is(e) {
		return typeof e == "object" && typeof e.height == "number" && typeof e.width == "number";
	}
	static lift(t) {
		return t instanceof e ? t : new e(t.width, t.height);
	}
	static equals(e, t) {
		return e === t ? !0 : !e || !t ? !1 : e.width === t.width && e.height === t.height;
	}
};
tr.None = new tr(0, 0);
function nr(e) {
	let t = e.getBoundingClientRect(), n = Rn(e);
	return {
		left: t.left + n.scrollX,
		top: t.top + n.scrollY,
		width: t.width,
		height: t.height
	};
}
new class {
	constructor() {
		this.mutationObservers = /* @__PURE__ */ new Map();
	}
	observe(e, t, n) {
		let r = this.mutationObservers.get(e);
		r || (r = /* @__PURE__ */ new Map(), this.mutationObservers.set(e, r));
		let i = An(n), a = r.get(i);
		if (a) a.users += 1;
		else {
			let o = new A(), s = new MutationObserver((e) => o.fire(e));
			s.observe(e, n);
			let c = a = {
				users: 1,
				observer: s,
				onDidMutate: o.event
			};
			t.add(D(() => {
				--c.users, c.users === 0 && (o.dispose(), s.disconnect(), r?.delete(i), r?.size === 0 && this.mutationObservers.delete(e));
			})), r.set(i, a);
		}
		return a.onDidMutate;
	}
}();
var rr = {
	CLICK: "click",
	AUXCLICK: "auxclick",
	DBLCLICK: "dblclick",
	MOUSE_UP: "mouseup",
	MOUSE_DOWN: "mousedown",
	MOUSE_OVER: "mouseover",
	MOUSE_MOVE: "mousemove",
	MOUSE_OUT: "mouseout",
	MOUSE_ENTER: "mouseenter",
	MOUSE_LEAVE: "mouseleave",
	MOUSE_WHEEL: "wheel",
	POINTER_UP: "pointerup",
	POINTER_DOWN: "pointerdown",
	POINTER_MOVE: "pointermove",
	POINTER_LEAVE: "pointerleave",
	CONTEXT_MENU: "contextmenu",
	WHEEL: "wheel",
	KEY_DOWN: "keydown",
	KEY_PRESS: "keypress",
	KEY_UP: "keyup",
	LOAD: "load",
	BEFORE_UNLOAD: "beforeunload",
	UNLOAD: "unload",
	PAGE_SHOW: "pageshow",
	PAGE_HIDE: "pagehide",
	PASTE: "paste",
	ABORT: "abort",
	ERROR: "error",
	RESIZE: "resize",
	SCROLL: "scroll",
	FULLSCREEN_CHANGE: "fullscreenchange",
	WK_FULLSCREEN_CHANGE: "webkitfullscreenchange",
	SELECT: "select",
	CHANGE: "change",
	SUBMIT: "submit",
	RESET: "reset",
	FOCUS: "focus",
	FOCUS_IN: "focusin",
	FOCUS_OUT: "focusout",
	BLUR: "blur",
	INPUT: "input",
	STORAGE: "storage",
	DRAG_START: "dragstart",
	DRAG: "drag",
	DRAG_ENTER: "dragenter",
	DRAG_LEAVE: "dragleave",
	DRAG_OVER: "dragover",
	DROP: "drop",
	DRAG_END: "dragend",
	ANIMATION_START: jt ? "webkitAnimationStart" : "animationstart",
	ANIMATION_END: jt ? "webkitAnimationEnd" : "animationend",
	ANIMATION_ITERATION: jt ? "webkitAnimationIteration" : "animationiteration"
}, ir = class {
	constructor(e) {
		this.domNode = e, this._maxWidth = "", this._width = "", this._height = "", this._top = "", this._left = "", this._bottom = "", this._right = "", this._paddingTop = "", this._paddingLeft = "", this._paddingBottom = "", this._paddingRight = "", this._fontFamily = "", this._fontWeight = "", this._fontSize = "", this._fontStyle = "", this._fontFeatureSettings = "", this._fontVariationSettings = "", this._textDecoration = "", this._lineHeight = "", this._letterSpacing = "", this._className = "", this._display = "", this._position = "", this._visibility = "", this._color = "", this._backgroundColor = "", this._layerHint = !1, this._contain = "none", this._boxShadow = "";
	}
	setMaxWidth(e) {
		let t = ar(e);
		this._maxWidth !== t && (this._maxWidth = t, this.domNode.style.maxWidth = this._maxWidth);
	}
	setWidth(e) {
		let t = ar(e);
		this._width !== t && (this._width = t, this.domNode.style.width = this._width);
	}
	setHeight(e) {
		let t = ar(e);
		this._height !== t && (this._height = t, this.domNode.style.height = this._height);
	}
	setTop(e) {
		let t = ar(e);
		this._top !== t && (this._top = t, this.domNode.style.top = this._top);
	}
	setLeft(e) {
		let t = ar(e);
		this._left !== t && (this._left = t, this.domNode.style.left = this._left);
	}
	setBottom(e) {
		let t = ar(e);
		this._bottom !== t && (this._bottom = t, this.domNode.style.bottom = this._bottom);
	}
	setRight(e) {
		let t = ar(e);
		this._right !== t && (this._right = t, this.domNode.style.right = this._right);
	}
	setPaddingTop(e) {
		let t = ar(e);
		this._paddingTop !== t && (this._paddingTop = t, this.domNode.style.paddingTop = this._paddingTop);
	}
	setPaddingLeft(e) {
		let t = ar(e);
		this._paddingLeft !== t && (this._paddingLeft = t, this.domNode.style.paddingLeft = this._paddingLeft);
	}
	setPaddingBottom(e) {
		let t = ar(e);
		this._paddingBottom !== t && (this._paddingBottom = t, this.domNode.style.paddingBottom = this._paddingBottom);
	}
	setPaddingRight(e) {
		let t = ar(e);
		this._paddingRight !== t && (this._paddingRight = t, this.domNode.style.paddingRight = this._paddingRight);
	}
	setFontFamily(e) {
		this._fontFamily !== e && (this._fontFamily = e, this.domNode.style.fontFamily = this._fontFamily);
	}
	setFontWeight(e) {
		this._fontWeight !== e && (this._fontWeight = e, this.domNode.style.fontWeight = this._fontWeight);
	}
	setFontSize(e) {
		let t = ar(e);
		this._fontSize !== t && (this._fontSize = t, this.domNode.style.fontSize = this._fontSize);
	}
	setFontStyle(e) {
		this._fontStyle !== e && (this._fontStyle = e, this.domNode.style.fontStyle = this._fontStyle);
	}
	setFontFeatureSettings(e) {
		this._fontFeatureSettings !== e && (this._fontFeatureSettings = e, this.domNode.style.fontFeatureSettings = this._fontFeatureSettings);
	}
	setFontVariationSettings(e) {
		this._fontVariationSettings !== e && (this._fontVariationSettings = e, this.domNode.style.fontVariationSettings = this._fontVariationSettings);
	}
	setTextDecoration(e) {
		this._textDecoration !== e && (this._textDecoration = e, this.domNode.style.textDecoration = this._textDecoration);
	}
	setLineHeight(e) {
		let t = ar(e);
		this._lineHeight !== t && (this._lineHeight = t, this.domNode.style.lineHeight = this._lineHeight);
	}
	setLetterSpacing(e) {
		let t = ar(e);
		this._letterSpacing !== t && (this._letterSpacing = t, this.domNode.style.letterSpacing = this._letterSpacing);
	}
	setClassName(e) {
		this._className !== e && (this._className = e, this.domNode.className = this._className);
	}
	toggleClassName(e, t) {
		this.domNode.classList.toggle(e, t), this._className = this.domNode.className;
	}
	setDisplay(e) {
		this._display !== e && (this._display = e, this.domNode.style.display = this._display);
	}
	setPosition(e) {
		this._position !== e && (this._position = e, this.domNode.style.position = this._position);
	}
	setVisibility(e) {
		this._visibility !== e && (this._visibility = e, this.domNode.style.visibility = this._visibility);
	}
	setColor(e) {
		this._color !== e && (this._color = e, this.domNode.style.color = this._color);
	}
	setBackgroundColor(e) {
		this._backgroundColor !== e && (this._backgroundColor = e, this.domNode.style.backgroundColor = this._backgroundColor);
	}
	setLayerHinting(e) {
		this._layerHint !== e && (this._layerHint = e, this.domNode.style.transform = this._layerHint ? "translate3d(0px, 0px, 0px)" : "");
	}
	setBoxShadow(e) {
		this._boxShadow !== e && (this._boxShadow = e, this.domNode.style.boxShadow = e);
	}
	setContain(e) {
		this._contain !== e && (this._contain = e, this.domNode.style.contain = this._contain);
	}
	setAttribute(e, t) {
		this.domNode.setAttribute(e, t);
	}
	removeAttribute(e) {
		this.domNode.removeAttribute(e);
	}
	appendChild(e) {
		this.domNode.appendChild(e.domNode);
	}
	removeChild(e) {
		this.domNode.removeChild(e.domNode);
	}
};
function ar(e) {
	return typeof e == "number" ? `${e}px` : e;
}
function or(e) {
	return new ir(e);
}
var sr = class {
	constructor() {
		this._hooks = new at(), this._pointerMoveCallback = null, this._onStopCallback = null;
	}
	dispose() {
		this.stopMonitoring(!1), this._hooks.dispose();
	}
	stopMonitoring(e, t) {
		if (!this.isMonitoring()) return;
		this._hooks.clear(), this._pointerMoveCallback = null;
		let n = this._onStopCallback;
		this._onStopCallback = null, e && n && n(t);
	}
	isMonitoring() {
		return !!this._pointerMoveCallback;
	}
	startMonitoring(e, t, n, r, i) {
		this.isMonitoring() && this.stopMonitoring(!1), this._pointerMoveCallback = r, this._onStopCallback = i;
		let a = e;
		try {
			e.setPointerCapture(t), this._hooks.add(D(() => {
				try {
					e.releasePointerCapture(t);
				} catch {}
			}));
		} catch {
			a = Rn(e);
		}
		this._hooks.add(j(a, rr.POINTER_MOVE, (e) => {
			e.buttons === n ? (e.preventDefault(), this._pointerMoveCallback(e)) : this.stopMonitoring(!0);
		})), this._hooks.add(j(a, rr.POINTER_UP, (e) => this.stopMonitoring(!0)));
	}
};
function cr(e, t, n) {
	let r = null, i = null;
	if (typeof n.value == "function" ? (r = "value", i = n.value, i.length !== 0 && console.warn("Memoize should only be used in functions with zero parameters")) : typeof n.get == "function" && (r = "get", i = n.get), !i) throw Error("not supported");
	let a = `$memoize$${t}`;
	n[r] = function(...e) {
		return this.hasOwnProperty(a) || Object.defineProperty(this, a, {
			configurable: !1,
			enumerable: !1,
			writable: !1,
			value: i.apply(this, e)
		}), this[a];
	};
}
var lr;
((e) => (e.Tap = "-xterm-gesturetap", e.Change = "-xterm-gesturechange", e.Start = "-xterm-gesturestart", e.End = "-xterm-gesturesend", e.Contextmenu = "-xterm-gesturecontextmenu"))(lr ||= {});
var ur = class e extends O {
	constructor() {
		super(), this.dispatched = !1, this.targets = new lt(), this.ignoreTargets = new lt(), this.activeTouches = {}, this.handle = null, this._lastSetTapCountTime = 0, this._register(ft.runAndSubscribe(Gn, ({ window: e, disposables: t }) => {
			t.add(j(e.document, "touchstart", (e) => this.onTouchStart(e), { passive: !1 })), t.add(j(e.document, "touchend", (t) => this.onTouchEnd(e, t))), t.add(j(e.document, "touchmove", (e) => this.onTouchMove(e), { passive: !1 }));
		}, {
			window: st,
			disposables: this._store
		}));
	}
	static addTarget(t) {
		return e.isTouchDevice() ? (e.INSTANCE ||= tt(new e()), D(e.INSTANCE.targets.push(t))) : O.None;
	}
	static ignoreTarget(t) {
		return e.isTouchDevice() ? (e.INSTANCE ||= tt(new e()), D(e.INSTANCE.ignoreTargets.push(t))) : O.None;
	}
	static isTouchDevice() {
		return "ontouchstart" in st || navigator.maxTouchPoints > 0;
	}
	dispose() {
		this.handle &&= (this.handle.dispose(), null), super.dispose();
	}
	onTouchStart(e) {
		let t = Date.now();
		this.handle &&= (this.handle.dispose(), null);
		for (let n = 0, r = e.targetTouches.length; n < r; n++) {
			let r = e.targetTouches.item(n);
			this.activeTouches[r.identifier] = {
				id: r.identifier,
				initialTarget: r.target,
				initialTimeStamp: t,
				initialPageX: r.pageX,
				initialPageY: r.pageY,
				rollingTimestamps: [t],
				rollingPageX: [r.pageX],
				rollingPageY: [r.pageY]
			};
			let i = this.newGestureEvent(lr.Start, r.target);
			i.pageX = r.pageX, i.pageY = r.pageY, this.dispatchEvent(i);
		}
		this.dispatched &&= (e.preventDefault(), e.stopPropagation(), !1);
	}
	onTouchEnd(t, n) {
		let r = Date.now(), i = Object.keys(this.activeTouches).length;
		for (let a = 0, o = n.changedTouches.length; a < o; a++) {
			let o = n.changedTouches.item(a);
			if (!this.activeTouches.hasOwnProperty(String(o.identifier))) {
				console.warn("move of an UNKNOWN touch", o);
				continue;
			}
			let s = this.activeTouches[o.identifier], c = Date.now() - s.initialTimeStamp;
			if (c < e.HOLD_DELAY && Math.abs(s.initialPageX - Ke(s.rollingPageX)) < 30 && Math.abs(s.initialPageY - Ke(s.rollingPageY)) < 30) {
				let e = this.newGestureEvent(lr.Tap, s.initialTarget);
				e.pageX = Ke(s.rollingPageX), e.pageY = Ke(s.rollingPageY), this.dispatchEvent(e);
			} else if (c >= e.HOLD_DELAY && Math.abs(s.initialPageX - Ke(s.rollingPageX)) < 30 && Math.abs(s.initialPageY - Ke(s.rollingPageY)) < 30) {
				let e = this.newGestureEvent(lr.Contextmenu, s.initialTarget);
				e.pageX = Ke(s.rollingPageX), e.pageY = Ke(s.rollingPageY), this.dispatchEvent(e);
			} else if (i === 1) {
				let e = Ke(s.rollingPageX), n = Ke(s.rollingPageY), i = Ke(s.rollingTimestamps) - s.rollingTimestamps[0], a = e - s.rollingPageX[0], o = n - s.rollingPageY[0], c = [...this.targets].filter((e) => s.initialTarget instanceof Node && e.contains(s.initialTarget));
				this.inertia(t, c, r, Math.abs(a) / i, a > 0 ? 1 : -1, e, Math.abs(o) / i, o > 0 ? 1 : -1, n);
			}
			this.dispatchEvent(this.newGestureEvent(lr.End, s.initialTarget)), delete this.activeTouches[o.identifier];
		}
		this.dispatched &&= (n.preventDefault(), n.stopPropagation(), !1);
	}
	newGestureEvent(e, t) {
		let n = document.createEvent("CustomEvent");
		return n.initEvent(e, !1, !0), n.initialTarget = t, n.tapCount = 0, n;
	}
	dispatchEvent(t) {
		if (t.type === lr.Tap) {
			let n = (/* @__PURE__ */ new Date()).getTime(), r = 0;
			r = n - this._lastSetTapCountTime > e.CLEAR_TAP_COUNT_TIME ? 1 : 2, this._lastSetTapCountTime = n, t.tapCount = r;
		} else (t.type === lr.Change || t.type === lr.Contextmenu) && (this._lastSetTapCountTime = 0);
		if (t.initialTarget instanceof Node) {
			for (let e of this.ignoreTargets) if (e.contains(t.initialTarget)) return;
			let e = [];
			for (let n of this.targets) if (n.contains(t.initialTarget)) {
				let r = 0, i = t.initialTarget;
				for (; i && i !== n;) r++, i = i.parentElement;
				e.push([r, n]);
			}
			e.sort((e, t) => e[0] - t[0]);
			for (let [n, r] of e) r.dispatchEvent(t), this.dispatched = !0;
		}
	}
	inertia(t, n, r, i, a, o, s, c, l) {
		this.handle = Qn(t, () => {
			let u = Date.now(), d = u - r, f = 0, p = 0, m = !0;
			i += e.SCROLL_FRICTION * d, s += e.SCROLL_FRICTION * d, i > 0 && (m = !1, f = a * i * d), s > 0 && (m = !1, p = c * s * d);
			let h = this.newGestureEvent(lr.Change);
			h.translationX = f, h.translationY = p, n.forEach((e) => e.dispatchEvent(h)), m || this.inertia(t, n, u, i, a, o + f, s, c, l + p);
		});
	}
	onTouchMove(e) {
		let t = Date.now();
		for (let n = 0, r = e.changedTouches.length; n < r; n++) {
			let r = e.changedTouches.item(n);
			if (!this.activeTouches.hasOwnProperty(String(r.identifier))) {
				console.warn("end of an UNKNOWN touch", r);
				continue;
			}
			let i = this.activeTouches[r.identifier], a = this.newGestureEvent(lr.Change, i.initialTarget);
			a.translationX = r.pageX - Ke(i.rollingPageX), a.translationY = r.pageY - Ke(i.rollingPageY), a.pageX = r.pageX, a.pageY = r.pageY, this.dispatchEvent(a), i.rollingPageX.length > 3 && (i.rollingPageX.shift(), i.rollingPageY.shift(), i.rollingTimestamps.shift()), i.rollingPageX.push(r.pageX), i.rollingPageY.push(r.pageY), i.rollingTimestamps.push(t);
		}
		this.dispatched &&= (e.preventDefault(), e.stopPropagation(), !1);
	}
};
ur.SCROLL_FRICTION = -.005, ur.HOLD_DELAY = 700, ur.CLEAR_TAP_COUNT_TIME = 400, _([cr], ur, "isTouchDevice", 1);
var dr = ur, fr = class extends O {
	onclick(e, t) {
		this._register(j(e, rr.CLICK, (n) => t(new xn(Rn(e), n))));
	}
	onmousedown(e, t) {
		this._register(j(e, rr.MOUSE_DOWN, (n) => t(new xn(Rn(e), n))));
	}
	onmouseover(e, t) {
		this._register(j(e, rr.MOUSE_OVER, (n) => t(new xn(Rn(e), n))));
	}
	onmouseleave(e, t) {
		this._register(j(e, rr.MOUSE_LEAVE, (n) => t(new xn(Rn(e), n))));
	}
	onkeydown(e, t) {
		this._register(j(e, rr.KEY_DOWN, (e) => t(new _n(e))));
	}
	onkeyup(e, t) {
		this._register(j(e, rr.KEY_UP, (e) => t(new _n(e))));
	}
	oninput(e, t) {
		this._register(j(e, rr.INPUT, t));
	}
	onblur(e, t) {
		this._register(j(e, rr.BLUR, t));
	}
	onfocus(e, t) {
		this._register(j(e, rr.FOCUS, t));
	}
	onchange(e, t) {
		this._register(j(e, rr.CHANGE, t));
	}
	ignoreGesture(e) {
		return dr.ignoreTarget(e);
	}
}, pr = 11, mr = class extends fr {
	constructor(e) {
		super(), this._onActivate = e.onActivate, this.bgDomNode = document.createElement("div"), this.bgDomNode.className = "arrow-background", this.bgDomNode.style.position = "absolute", this.bgDomNode.style.width = e.bgWidth + "px", this.bgDomNode.style.height = e.bgHeight + "px", typeof e.top < "u" && (this.bgDomNode.style.top = "0px"), typeof e.left < "u" && (this.bgDomNode.style.left = "0px"), typeof e.bottom < "u" && (this.bgDomNode.style.bottom = "0px"), typeof e.right < "u" && (this.bgDomNode.style.right = "0px"), this.domNode = document.createElement("div"), this.domNode.className = e.className, this.domNode.style.position = "absolute", this.domNode.style.width = pr + "px", this.domNode.style.height = pr + "px", typeof e.top < "u" && (this.domNode.style.top = e.top + "px"), typeof e.left < "u" && (this.domNode.style.left = e.left + "px"), typeof e.bottom < "u" && (this.domNode.style.bottom = e.bottom + "px"), typeof e.right < "u" && (this.domNode.style.right = e.right + "px"), this._pointerMoveMonitor = this._register(new sr()), this._register(Zn(this.bgDomNode, rr.POINTER_DOWN, (e) => this._arrowPointerDown(e))), this._register(Zn(this.domNode, rr.POINTER_DOWN, (e) => this._arrowPointerDown(e))), this._pointerdownRepeatTimer = this._register(new $n()), this._pointerdownScheduleRepeatTimer = this._register(new En());
	}
	_arrowPointerDown(e) {
		e.target && e.target instanceof Element && (this._onActivate(), this._pointerdownRepeatTimer.cancel(), this._pointerdownScheduleRepeatTimer.cancelAndSet(() => {
			this._pointerdownRepeatTimer.cancelAndSet(() => this._onActivate(), 1e3 / 24, Rn(e));
		}, 200), this._pointerMoveMonitor.startMonitoring(e.target, e.pointerId, e.buttons, (e) => {}, () => {
			this._pointerdownRepeatTimer.cancel(), this._pointerdownScheduleRepeatTimer.cancel();
		}), e.preventDefault());
	}
}, hr = class e {
	constructor(e, t, n, r, i, a, o) {
		this._forceIntegerValues = e, this._scrollStateBrand = void 0, this._forceIntegerValues && (t |= 0, n |= 0, r |= 0, i |= 0, a |= 0, o |= 0), this.rawScrollLeft = r, this.rawScrollTop = o, t < 0 && (t = 0), r + t > n && (r = n - t), r < 0 && (r = 0), i < 0 && (i = 0), o + i > a && (o = a - i), o < 0 && (o = 0), this.width = t, this.scrollWidth = n, this.scrollLeft = r, this.height = i, this.scrollHeight = a, this.scrollTop = o;
	}
	equals(e) {
		return this.rawScrollLeft === e.rawScrollLeft && this.rawScrollTop === e.rawScrollTop && this.width === e.width && this.scrollWidth === e.scrollWidth && this.scrollLeft === e.scrollLeft && this.height === e.height && this.scrollHeight === e.scrollHeight && this.scrollTop === e.scrollTop;
	}
	withScrollDimensions(t, n) {
		return new e(this._forceIntegerValues, typeof t.width < "u" ? t.width : this.width, typeof t.scrollWidth < "u" ? t.scrollWidth : this.scrollWidth, n ? this.rawScrollLeft : this.scrollLeft, typeof t.height < "u" ? t.height : this.height, typeof t.scrollHeight < "u" ? t.scrollHeight : this.scrollHeight, n ? this.rawScrollTop : this.scrollTop);
	}
	withScrollPosition(t) {
		return new e(this._forceIntegerValues, this.width, this.scrollWidth, typeof t.scrollLeft < "u" ? t.scrollLeft : this.rawScrollLeft, this.height, this.scrollHeight, typeof t.scrollTop < "u" ? t.scrollTop : this.rawScrollTop);
	}
	createScrollEvent(e, t) {
		let n = this.width !== e.width, r = this.scrollWidth !== e.scrollWidth, i = this.scrollLeft !== e.scrollLeft, a = this.height !== e.height, o = this.scrollHeight !== e.scrollHeight, s = this.scrollTop !== e.scrollTop;
		return {
			inSmoothScrolling: t,
			oldWidth: e.width,
			oldScrollWidth: e.scrollWidth,
			oldScrollLeft: e.scrollLeft,
			width: this.width,
			scrollWidth: this.scrollWidth,
			scrollLeft: this.scrollLeft,
			oldHeight: e.height,
			oldScrollHeight: e.scrollHeight,
			oldScrollTop: e.scrollTop,
			height: this.height,
			scrollHeight: this.scrollHeight,
			scrollTop: this.scrollTop,
			widthChanged: n,
			scrollWidthChanged: r,
			scrollLeftChanged: i,
			heightChanged: a,
			scrollHeightChanged: o,
			scrollTopChanged: s
		};
	}
}, gr = class extends O {
	constructor(e) {
		super(), this._scrollableBrand = void 0, this._onScroll = this._register(new A()), this.onScroll = this._onScroll.event, this._smoothScrollDuration = e.smoothScrollDuration, this._scheduleAtNextAnimationFrame = e.scheduleAtNextAnimationFrame, this._state = new hr(e.forceIntegerValues, 0, 0, 0, 0, 0, 0), this._smoothScrolling = null;
	}
	dispose() {
		this._smoothScrolling &&= (this._smoothScrolling.dispose(), null), super.dispose();
	}
	setSmoothScrollDuration(e) {
		this._smoothScrollDuration = e;
	}
	validateScrollPosition(e) {
		return this._state.withScrollPosition(e);
	}
	getScrollDimensions() {
		return this._state;
	}
	setScrollDimensions(e, t) {
		let n = this._state.withScrollDimensions(e, t);
		this._setState(n, !!this._smoothScrolling), this._smoothScrolling?.acceptScrollDimensions(this._state);
	}
	getFutureScrollPosition() {
		return this._smoothScrolling ? this._smoothScrolling.to : this._state;
	}
	getCurrentScrollPosition() {
		return this._state;
	}
	setScrollPositionNow(e) {
		let t = this._state.withScrollPosition(e);
		this._smoothScrolling &&= (this._smoothScrolling.dispose(), null), this._setState(t, !1);
	}
	setScrollPositionSmooth(e, t) {
		if (this._smoothScrollDuration === 0) return this.setScrollPositionNow(e);
		if (this._smoothScrolling) {
			e = {
				scrollLeft: typeof e.scrollLeft > "u" ? this._smoothScrolling.to.scrollLeft : e.scrollLeft,
				scrollTop: typeof e.scrollTop > "u" ? this._smoothScrolling.to.scrollTop : e.scrollTop
			};
			let n = this._state.withScrollPosition(e);
			if (this._smoothScrolling.to.scrollLeft === n.scrollLeft && this._smoothScrolling.to.scrollTop === n.scrollTop) return;
			let r;
			r = t ? new br(this._smoothScrolling.from, n, this._smoothScrolling.startTime, this._smoothScrolling.duration) : this._smoothScrolling.combine(this._state, n, this._smoothScrollDuration), this._smoothScrolling.dispose(), this._smoothScrolling = r;
		} else {
			let t = this._state.withScrollPosition(e);
			this._smoothScrolling = br.start(this._state, t, this._smoothScrollDuration);
		}
		this._smoothScrolling.animationFrameDisposable = this._scheduleAtNextAnimationFrame(() => {
			this._smoothScrolling && (this._smoothScrolling.animationFrameDisposable = null, this._performSmoothScrolling());
		});
	}
	hasPendingScrollAnimation() {
		return !!this._smoothScrolling;
	}
	_performSmoothScrolling() {
		if (!this._smoothScrolling) return;
		let e = this._smoothScrolling.tick(), t = this._state.withScrollPosition(e);
		if (this._setState(t, !0), this._smoothScrolling) {
			if (e.isDone) {
				this._smoothScrolling.dispose(), this._smoothScrolling = null;
				return;
			}
			this._smoothScrolling.animationFrameDisposable = this._scheduleAtNextAnimationFrame(() => {
				this._smoothScrolling && (this._smoothScrolling.animationFrameDisposable = null, this._performSmoothScrolling());
			});
		}
	}
	_setState(e, t) {
		let n = this._state;
		n.equals(e) || (this._state = e, this._onScroll.fire(this._state.createScrollEvent(n, t)));
	}
}, _r = class {
	constructor(e, t, n) {
		this.scrollLeft = e, this.scrollTop = t, this.isDone = n;
	}
};
function vr(e, t) {
	let n = t - e;
	return function(t) {
		return e + n * Sr(t);
	};
}
function yr(e, t, n) {
	return function(r) {
		return r < n ? e(r / n) : t((r - n) / (1 - n));
	};
}
var br = class e {
	constructor(e, t, n, r) {
		this.from = e, this.to = t, this.duration = r, this.startTime = n, this.animationFrameDisposable = null, this._initAnimations();
	}
	_initAnimations() {
		this.scrollLeft = this._initAnimation(this.from.scrollLeft, this.to.scrollLeft, this.to.width), this.scrollTop = this._initAnimation(this.from.scrollTop, this.to.scrollTop, this.to.height);
	}
	_initAnimation(e, t, n) {
		if (Math.abs(e - t) > 2.5 * n) {
			let r, i;
			return e < t ? (r = e + .75 * n, i = t - .75 * n) : (r = e - .75 * n, i = t + .75 * n), yr(vr(e, r), vr(i, t), .33);
		}
		return vr(e, t);
	}
	dispose() {
		this.animationFrameDisposable !== null && (this.animationFrameDisposable.dispose(), this.animationFrameDisposable = null);
	}
	acceptScrollDimensions(e) {
		this.to = e.withScrollPosition(this.to), this._initAnimations();
	}
	tick() {
		return this._tick(Date.now());
	}
	_tick(e) {
		let t = (e - this.startTime) / this.duration;
		return t < 1 ? new _r(this.scrollLeft(t), this.scrollTop(t), !1) : new _r(this.to.scrollLeft, this.to.scrollTop, !0);
	}
	combine(t, n, r) {
		return e.start(t, n, r);
	}
	static start(t, n, r) {
		r += 10;
		let i = Date.now() - 10;
		return new e(t, n, i, r);
	}
};
function xr(e) {
	return e ** 3;
}
function Sr(e) {
	return 1 - xr(1 - e);
}
var Cr = class extends O {
	constructor(e, t, n) {
		super(), this._visibility = e, this._visibleClassName = t, this._invisibleClassName = n, this._domNode = null, this._isVisible = !1, this._isNeeded = !1, this._rawShouldBeVisible = !1, this._shouldBeVisible = !1, this._revealTimer = this._register(new En());
	}
	setVisibility(e) {
		this._visibility !== e && (this._visibility = e, this._updateShouldBeVisible());
	}
	setShouldBeVisible(e) {
		this._rawShouldBeVisible = e, this._updateShouldBeVisible();
	}
	_applyVisibilitySetting() {
		return this._visibility === 2 ? !1 : this._visibility === 3 || this._rawShouldBeVisible;
	}
	_updateShouldBeVisible() {
		let e = this._applyVisibilitySetting();
		this._shouldBeVisible !== e && (this._shouldBeVisible = e, this.ensureVisibility());
	}
	setIsNeeded(e) {
		this._isNeeded !== e && (this._isNeeded = e, this.ensureVisibility());
	}
	setDomNode(e) {
		this._domNode = e, this._domNode.setClassName(this._invisibleClassName), this.setShouldBeVisible(!1);
	}
	ensureVisibility() {
		this._isNeeded ? this._shouldBeVisible ? this._reveal() : this._hide(!0) : this._hide(!1);
	}
	_reveal() {
		this._isVisible || (this._isVisible = !0, this._revealTimer.setIfNotSet(() => {
			this._domNode?.setClassName(this._visibleClassName);
		}, 0));
	}
	_hide(e) {
		this._revealTimer.cancel(), this._isVisible && (this._isVisible = !1, this._domNode?.setClassName(this._invisibleClassName + (e ? " fade" : "")));
	}
}, wr = 140, Tr = class extends fr {
	constructor(e) {
		super(), this._lazyRender = e.lazyRender, this._host = e.host, this._scrollable = e.scrollable, this._scrollByPage = e.scrollByPage, this._scrollbarState = e.scrollbarState, this._visibilityController = this._register(new Cr(e.visibility, "visible scrollbar " + e.extraScrollbarClassName, "invisible scrollbar " + e.extraScrollbarClassName)), this._visibilityController.setIsNeeded(this._scrollbarState.isNeeded()), this._pointerMoveMonitor = this._register(new sr()), this._shouldRender = !0, this.domNode = or(document.createElement("div")), this.domNode.setAttribute("role", "presentation"), this.domNode.setAttribute("aria-hidden", "true"), this._visibilityController.setDomNode(this.domNode), this.domNode.setPosition("absolute"), this._register(j(this.domNode.domNode, rr.POINTER_DOWN, (e) => this._domNodePointerDown(e)));
	}
	_createArrow(e) {
		let t = this._register(new mr(e));
		this.domNode.domNode.appendChild(t.bgDomNode), this.domNode.domNode.appendChild(t.domNode);
	}
	_createSlider(e, t, n, r) {
		this.slider = or(document.createElement("div")), this.slider.setClassName("slider"), this.slider.setPosition("absolute"), this.slider.setTop(e), this.slider.setLeft(t), typeof n == "number" && this.slider.setWidth(n), typeof r == "number" && this.slider.setHeight(r), this.slider.setLayerHinting(!0), this.slider.setContain("strict"), this.domNode.domNode.appendChild(this.slider.domNode), this._register(j(this.slider.domNode, rr.POINTER_DOWN, (e) => {
			e.button === 0 && (e.preventDefault(), this._sliderPointerDown(e));
		})), this.onclick(this.slider.domNode, (e) => {
			e.leftButton && e.stopPropagation();
		});
	}
	_onElementSize(e) {
		return this._scrollbarState.setVisibleSize(e) && (this._visibilityController.setIsNeeded(this._scrollbarState.isNeeded()), this._shouldRender = !0, this._lazyRender || this.render()), this._shouldRender;
	}
	_onElementScrollSize(e) {
		return this._scrollbarState.setScrollSize(e) && (this._visibilityController.setIsNeeded(this._scrollbarState.isNeeded()), this._shouldRender = !0, this._lazyRender || this.render()), this._shouldRender;
	}
	_onElementScrollPosition(e) {
		return this._scrollbarState.setScrollPosition(e) && (this._visibilityController.setIsNeeded(this._scrollbarState.isNeeded()), this._shouldRender = !0, this._lazyRender || this.render()), this._shouldRender;
	}
	beginReveal() {
		this._visibilityController.setShouldBeVisible(!0);
	}
	beginHide() {
		this._visibilityController.setShouldBeVisible(!1);
	}
	render() {
		this._shouldRender && (this._shouldRender = !1, this._renderDomNode(this._scrollbarState.getRectangleLargeSize(), this._scrollbarState.getRectangleSmallSize()), this._updateSlider(this._scrollbarState.getSliderSize(), this._scrollbarState.getArrowSize() + this._scrollbarState.getSliderPosition()));
	}
	_domNodePointerDown(e) {
		e.target === this.domNode.domNode && this._onPointerDown(e);
	}
	delegatePointerDown(e) {
		let t = this.domNode.domNode.getClientRects()[0].top, n = t + this._scrollbarState.getSliderPosition(), r = t + this._scrollbarState.getSliderPosition() + this._scrollbarState.getSliderSize(), i = this._sliderPointerPosition(e);
		n <= i && i <= r ? e.button === 0 && (e.preventDefault(), this._sliderPointerDown(e)) : this._onPointerDown(e);
	}
	_onPointerDown(e) {
		let t, n;
		if (e.target === this.domNode.domNode && typeof e.offsetX == "number" && typeof e.offsetY == "number") t = e.offsetX, n = e.offsetY;
		else {
			let r = nr(this.domNode.domNode);
			t = e.pageX - r.left, n = e.pageY - r.top;
		}
		let r = this._pointerDownRelativePosition(t, n);
		this._setDesiredScrollPositionNow(this._scrollByPage ? this._scrollbarState.getDesiredScrollPositionFromOffsetPaged(r) : this._scrollbarState.getDesiredScrollPositionFromOffset(r)), e.button === 0 && (e.preventDefault(), this._sliderPointerDown(e));
	}
	_sliderPointerDown(e) {
		if (!e.target || !(e.target instanceof Element)) return;
		let t = this._sliderPointerPosition(e), n = this._sliderOrthogonalPointerPosition(e), r = this._scrollbarState.clone();
		this.slider.toggleClassName("active", !0), this._pointerMoveMonitor.startMonitoring(e.target, e.pointerId, e.buttons, (e) => {
			let i = this._sliderOrthogonalPointerPosition(e), a = Math.abs(i - n);
			if (qt && a > wr) {
				this._setDesiredScrollPositionNow(r.getScrollPosition());
				return;
			}
			let o = this._sliderPointerPosition(e) - t;
			this._setDesiredScrollPositionNow(r.getDesiredScrollPositionFromDelta(o));
		}, () => {
			this.slider.toggleClassName("active", !1), this._host.onDragEnd();
		}), this._host.onDragStart();
	}
	_setDesiredScrollPositionNow(e) {
		let t = {};
		this.writeScrollPosition(t, e), this._scrollable.setScrollPositionNow(t);
	}
	updateScrollbarSize(e) {
		this._updateScrollbarSize(e), this._scrollbarState.setScrollbarSize(e), this._shouldRender = !0, this._lazyRender || this.render();
	}
	isNeeded() {
		return this._scrollbarState.isNeeded();
	}
}, Er = class e {
	constructor(e, t, n, r, i, a) {
		this._scrollbarSize = Math.round(t), this._oppositeScrollbarSize = Math.round(n), this._arrowSize = Math.round(e), this._visibleSize = r, this._scrollSize = i, this._scrollPosition = a, this._computedAvailableSize = 0, this._computedIsNeeded = !1, this._computedSliderSize = 0, this._computedSliderRatio = 0, this._computedSliderPosition = 0, this._refreshComputedValues();
	}
	clone() {
		return new e(this._arrowSize, this._scrollbarSize, this._oppositeScrollbarSize, this._visibleSize, this._scrollSize, this._scrollPosition);
	}
	setVisibleSize(e) {
		let t = Math.round(e);
		return this._visibleSize !== t && (this._visibleSize = t, this._refreshComputedValues(), !0);
	}
	setScrollSize(e) {
		let t = Math.round(e);
		return this._scrollSize !== t && (this._scrollSize = t, this._refreshComputedValues(), !0);
	}
	setScrollPosition(e) {
		let t = Math.round(e);
		return this._scrollPosition !== t && (this._scrollPosition = t, this._refreshComputedValues(), !0);
	}
	setScrollbarSize(e) {
		this._scrollbarSize = Math.round(e);
	}
	setOppositeScrollbarSize(e) {
		this._oppositeScrollbarSize = Math.round(e);
	}
	static _computeValues(e, t, n, r, i) {
		let a = Math.max(0, n - e), o = Math.max(0, a - 2 * t), s = r > 0 && r > n;
		if (!s) return {
			computedAvailableSize: Math.round(a),
			computedIsNeeded: s,
			computedSliderSize: Math.round(o),
			computedSliderRatio: 0,
			computedSliderPosition: 0
		};
		let c = Math.round(Math.max(20, Math.floor(n * o / r))), l = (o - c) / (r - n), u = i * l;
		return {
			computedAvailableSize: Math.round(a),
			computedIsNeeded: s,
			computedSliderSize: Math.round(c),
			computedSliderRatio: l,
			computedSliderPosition: Math.round(u)
		};
	}
	_refreshComputedValues() {
		let t = e._computeValues(this._oppositeScrollbarSize, this._arrowSize, this._visibleSize, this._scrollSize, this._scrollPosition);
		this._computedAvailableSize = t.computedAvailableSize, this._computedIsNeeded = t.computedIsNeeded, this._computedSliderSize = t.computedSliderSize, this._computedSliderRatio = t.computedSliderRatio, this._computedSliderPosition = t.computedSliderPosition;
	}
	getArrowSize() {
		return this._arrowSize;
	}
	getScrollPosition() {
		return this._scrollPosition;
	}
	getRectangleLargeSize() {
		return this._computedAvailableSize;
	}
	getRectangleSmallSize() {
		return this._scrollbarSize;
	}
	isNeeded() {
		return this._computedIsNeeded;
	}
	getSliderSize() {
		return this._computedSliderSize;
	}
	getSliderPosition() {
		return this._computedSliderPosition;
	}
	getDesiredScrollPositionFromOffset(e) {
		if (!this._computedIsNeeded) return 0;
		let t = e - this._arrowSize - this._computedSliderSize / 2;
		return Math.round(t / this._computedSliderRatio);
	}
	getDesiredScrollPositionFromOffsetPaged(e) {
		if (!this._computedIsNeeded) return 0;
		let t = e - this._arrowSize, n = this._scrollPosition;
		return t < this._computedSliderPosition ? n -= this._visibleSize : n += this._visibleSize, n;
	}
	getDesiredScrollPositionFromDelta(e) {
		if (!this._computedIsNeeded) return 0;
		let t = this._computedSliderPosition + e;
		return Math.round(t / this._computedSliderRatio);
	}
}, Dr = class extends Tr {
	constructor(e, t, n) {
		let r = e.getScrollDimensions(), i = e.getCurrentScrollPosition();
		if (super({
			lazyRender: t.lazyRender,
			host: n,
			scrollbarState: new Er(t.horizontalHasArrows ? t.arrowSize : 0, t.horizontal === 2 ? 0 : t.horizontalScrollbarSize, t.vertical === 2 ? 0 : t.verticalScrollbarSize, r.width, r.scrollWidth, i.scrollLeft),
			visibility: t.horizontal,
			extraScrollbarClassName: "horizontal",
			scrollable: e,
			scrollByPage: t.scrollByPage
		}), t.horizontalHasArrows) throw Error("horizontalHasArrows is not supported in xterm.js");
		this._createSlider(Math.floor((t.horizontalScrollbarSize - t.horizontalSliderSize) / 2), 0, void 0, t.horizontalSliderSize);
	}
	_updateSlider(e, t) {
		this.slider.setWidth(e), this.slider.setLeft(t);
	}
	_renderDomNode(e, t) {
		this.domNode.setWidth(e), this.domNode.setHeight(t), this.domNode.setLeft(0), this.domNode.setBottom(0);
	}
	onDidScroll(e) {
		return this._shouldRender = this._onElementScrollSize(e.scrollWidth) || this._shouldRender, this._shouldRender = this._onElementScrollPosition(e.scrollLeft) || this._shouldRender, this._shouldRender = this._onElementSize(e.width) || this._shouldRender, this._shouldRender;
	}
	_pointerDownRelativePosition(e, t) {
		return e;
	}
	_sliderPointerPosition(e) {
		return e.pageX;
	}
	_sliderOrthogonalPointerPosition(e) {
		return e.pageY;
	}
	_updateScrollbarSize(e) {
		this.slider.setHeight(e);
	}
	writeScrollPosition(e, t) {
		e.scrollLeft = t;
	}
	updateOptions(e) {
		this.updateScrollbarSize(e.horizontal === 2 ? 0 : e.horizontalScrollbarSize), this._scrollbarState.setOppositeScrollbarSize(e.vertical === 2 ? 0 : e.verticalScrollbarSize), this._visibilityController.setVisibility(e.horizontal), this._scrollByPage = e.scrollByPage;
	}
}, Or = class extends Tr {
	constructor(e, t, n) {
		let r = e.getScrollDimensions(), i = e.getCurrentScrollPosition();
		if (super({
			lazyRender: t.lazyRender,
			host: n,
			scrollbarState: new Er(t.verticalHasArrows ? t.arrowSize : 0, t.vertical === 2 ? 0 : t.verticalScrollbarSize, 0, r.height, r.scrollHeight, i.scrollTop),
			visibility: t.vertical,
			extraScrollbarClassName: "vertical",
			scrollable: e,
			scrollByPage: t.scrollByPage
		}), t.verticalHasArrows) throw Error("horizontalHasArrows is not supported in xterm.js");
		this._createSlider(0, Math.floor((t.verticalScrollbarSize - t.verticalSliderSize) / 2), t.verticalSliderSize, void 0);
	}
	_updateSlider(e, t) {
		this.slider.setHeight(e), this.slider.setTop(t);
	}
	_renderDomNode(e, t) {
		this.domNode.setWidth(t), this.domNode.setHeight(e), this.domNode.setRight(0), this.domNode.setTop(0);
	}
	onDidScroll(e) {
		return this._shouldRender = this._onElementScrollSize(e.scrollHeight) || this._shouldRender, this._shouldRender = this._onElementScrollPosition(e.scrollTop) || this._shouldRender, this._shouldRender = this._onElementSize(e.height) || this._shouldRender, this._shouldRender;
	}
	_pointerDownRelativePosition(e, t) {
		return t;
	}
	_sliderPointerPosition(e) {
		return e.pageY;
	}
	_sliderOrthogonalPointerPosition(e) {
		return e.pageX;
	}
	_updateScrollbarSize(e) {
		this.slider.setWidth(e);
	}
	writeScrollPosition(e, t) {
		e.scrollTop = t;
	}
	updateOptions(e) {
		this.updateScrollbarSize(e.vertical === 2 ? 0 : e.verticalScrollbarSize), this._scrollbarState.setOppositeScrollbarSize(0), this._visibilityController.setVisibility(e.vertical), this._scrollByPage = e.scrollByPage;
	}
}, kr = 500, Ar = 50, jr = !0, Mr = class {
	constructor(e, t, n) {
		this.timestamp = e, this.deltaX = t, this.deltaY = n, this.score = 0;
	}
}, Nr = class {
	constructor() {
		this._capacity = 5, this._memory = [], this._front = -1, this._rear = -1;
	}
	isPhysicalMouseWheel() {
		if (this._front === -1 && this._rear === -1) return !1;
		let e = 1, t = 0, n = 1, r = this._rear;
		do {
			let i = r === this._front ? e : 2 ** -n;
			if (e -= i, t += this._memory[r].score * i, r === this._front) break;
			r = (this._capacity + r - 1) % this._capacity, n++;
		} while (1);
		return t <= .5;
	}
	acceptStandardWheelEvent(e) {
		if (Mt) {
			let t = Ot(Rn(e.browserEvent));
			this.accept(Date.now(), e.deltaX * t, e.deltaY * t);
		} else this.accept(Date.now(), e.deltaX, e.deltaY);
	}
	accept(e, t, n) {
		let r = null, i = new Mr(e, t, n);
		this._front === -1 && this._rear === -1 ? (this._memory[0] = i, this._front = 0, this._rear = 0) : (r = this._memory[this._rear], this._rear = (this._rear + 1) % this._capacity, this._rear === this._front && (this._front = (this._front + 1) % this._capacity), this._memory[this._rear] = i), i.score = this._computeScore(i, r);
	}
	_computeScore(e, t) {
		if (Math.abs(e.deltaX) > 0 && Math.abs(e.deltaY) > 0) return 1;
		let n = .5;
		if ((!this._isAlmostInt(e.deltaX) || !this._isAlmostInt(e.deltaY)) && (n += .25), t) {
			let r = Math.abs(e.deltaX), i = Math.abs(e.deltaY), a = Math.abs(t.deltaX), o = Math.abs(t.deltaY), s = Math.max(Math.min(r, a), 1), c = Math.max(Math.min(i, o), 1), l = Math.max(r, a), u = Math.max(i, o);
			l % s === 0 && u % c === 0 && (n -= .5);
		}
		return Math.min(Math.max(n, 0), 1);
	}
	_isAlmostInt(e) {
		return Math.abs(Math.round(e) - e) < .01;
	}
};
Nr.INSTANCE = new Nr();
var Pr = Nr, Fr = class extends fr {
	constructor(e, t, n) {
		super(), this._onScroll = this._register(new A()), this.onScroll = this._onScroll.event, this._onWillScroll = this._register(new A()), this.onWillScroll = this._onWillScroll.event, this._options = Lr(t), this._scrollable = n, this._register(this._scrollable.onScroll((e) => {
			this._onWillScroll.fire(e), this._onDidScroll(e), this._onScroll.fire(e);
		}));
		let r = {
			onMouseWheel: (e) => this._onMouseWheel(e),
			onDragStart: () => this._onDragStart(),
			onDragEnd: () => this._onDragEnd()
		};
		this._verticalScrollbar = this._register(new Or(this._scrollable, this._options, r)), this._horizontalScrollbar = this._register(new Dr(this._scrollable, this._options, r)), this._domNode = document.createElement("div"), this._domNode.className = "xterm-scrollable-element " + this._options.className, this._domNode.setAttribute("role", "presentation"), this._domNode.style.position = "relative", this._domNode.appendChild(e), this._domNode.appendChild(this._horizontalScrollbar.domNode.domNode), this._domNode.appendChild(this._verticalScrollbar.domNode.domNode), this._options.useShadows ? (this._leftShadowDomNode = or(document.createElement("div")), this._leftShadowDomNode.setClassName("shadow"), this._domNode.appendChild(this._leftShadowDomNode.domNode), this._topShadowDomNode = or(document.createElement("div")), this._topShadowDomNode.setClassName("shadow"), this._domNode.appendChild(this._topShadowDomNode.domNode), this._topLeftShadowDomNode = or(document.createElement("div")), this._topLeftShadowDomNode.setClassName("shadow"), this._domNode.appendChild(this._topLeftShadowDomNode.domNode)) : (this._leftShadowDomNode = null, this._topShadowDomNode = null, this._topLeftShadowDomNode = null), this._listenOnDomNode = this._options.listenOnDomNode || this._domNode, this._mouseWheelToDispose = [], this._setListeningToMouseWheel(this._options.handleMouseWheel), this.onmouseover(this._listenOnDomNode, (e) => this._onMouseOver(e)), this.onmouseleave(this._listenOnDomNode, (e) => this._onMouseLeave(e)), this._hideTimeout = this._register(new En()), this._isDragging = !1, this._mouseIsOver = !1, this._shouldRender = !0, this._revealOnScroll = !0;
	}
	get options() {
		return this._options;
	}
	dispose() {
		this._mouseWheelToDispose = nt(this._mouseWheelToDispose), super.dispose();
	}
	getDomNode() {
		return this._domNode;
	}
	getOverviewRulerLayoutInfo() {
		return {
			parent: this._domNode,
			insertBefore: this._verticalScrollbar.domNode.domNode
		};
	}
	delegateVerticalScrollbarPointerDown(e) {
		this._verticalScrollbar.delegatePointerDown(e);
	}
	getScrollDimensions() {
		return this._scrollable.getScrollDimensions();
	}
	setScrollDimensions(e) {
		this._scrollable.setScrollDimensions(e, !1);
	}
	updateClassName(e) {
		this._options.className = e, Jt && (this._options.className += " mac"), this._domNode.className = "xterm-scrollable-element " + this._options.className;
	}
	updateOptions(e) {
		typeof e.handleMouseWheel < "u" && (this._options.handleMouseWheel = e.handleMouseWheel, this._setListeningToMouseWheel(this._options.handleMouseWheel)), typeof e.mouseWheelScrollSensitivity < "u" && (this._options.mouseWheelScrollSensitivity = e.mouseWheelScrollSensitivity), typeof e.fastScrollSensitivity < "u" && (this._options.fastScrollSensitivity = e.fastScrollSensitivity), typeof e.scrollPredominantAxis < "u" && (this._options.scrollPredominantAxis = e.scrollPredominantAxis), typeof e.horizontal < "u" && (this._options.horizontal = e.horizontal), typeof e.vertical < "u" && (this._options.vertical = e.vertical), typeof e.horizontalScrollbarSize < "u" && (this._options.horizontalScrollbarSize = e.horizontalScrollbarSize), typeof e.verticalScrollbarSize < "u" && (this._options.verticalScrollbarSize = e.verticalScrollbarSize), typeof e.scrollByPage < "u" && (this._options.scrollByPage = e.scrollByPage), this._horizontalScrollbar.updateOptions(this._options), this._verticalScrollbar.updateOptions(this._options), this._options.lazyRender || this._render();
	}
	setRevealOnScroll(e) {
		this._revealOnScroll = e;
	}
	delegateScrollFromMouseWheelEvent(e) {
		this._onMouseWheel(new Sn(e));
	}
	_setListeningToMouseWheel(e) {
		this._mouseWheelToDispose.length > 0 !== e && (this._mouseWheelToDispose = nt(this._mouseWheelToDispose), e) && this._mouseWheelToDispose.push(j(this._listenOnDomNode, rr.MOUSE_WHEEL, (e) => {
			this._onMouseWheel(new Sn(e));
		}, { passive: !1 }));
	}
	_onMouseWheel(e) {
		if (e.browserEvent?.defaultPrevented) return;
		let t = Pr.INSTANCE;
		jr && t.acceptStandardWheelEvent(e);
		let n = !1;
		if (e.deltaY || e.deltaX) {
			let r = e.deltaY * this._options.mouseWheelScrollSensitivity, i = e.deltaX * this._options.mouseWheelScrollSensitivity;
			this._options.scrollPredominantAxis && (this._options.scrollYToX && i + r === 0 ? i = r = 0 : Math.abs(r) >= Math.abs(i) ? i = 0 : r = 0), this._options.flipAxes && ([r, i] = [i, r]);
			let a = !Jt && e.browserEvent && e.browserEvent.shiftKey;
			(this._options.scrollYToX || a) && !i && (i = r, r = 0), e.browserEvent && e.browserEvent.altKey && (i *= this._options.fastScrollSensitivity, r *= this._options.fastScrollSensitivity);
			let o = this._scrollable.getFutureScrollPosition(), s = {};
			if (r) {
				let e = Ar * r, t = o.scrollTop - (e < 0 ? Math.floor(e) : Math.ceil(e));
				this._verticalScrollbar.writeScrollPosition(s, t);
			}
			if (i) {
				let e = Ar * i, t = o.scrollLeft - (e < 0 ? Math.floor(e) : Math.ceil(e));
				this._horizontalScrollbar.writeScrollPosition(s, t);
			}
			s = this._scrollable.validateScrollPosition(s), (o.scrollLeft !== s.scrollLeft || o.scrollTop !== s.scrollTop) && (jr && this._options.mouseWheelSmoothScroll && t.isPhysicalMouseWheel() ? this._scrollable.setScrollPositionSmooth(s) : this._scrollable.setScrollPositionNow(s), n = !0);
		}
		let r = n;
		!r && this._options.alwaysConsumeMouseWheel && (r = !0), !r && this._options.consumeMouseWheelIfScrollbarIsNeeded && (this._verticalScrollbar.isNeeded() || this._horizontalScrollbar.isNeeded()) && (r = !0), r && (e.preventDefault(), e.stopPropagation());
	}
	_onDidScroll(e) {
		this._shouldRender = this._horizontalScrollbar.onDidScroll(e) || this._shouldRender, this._shouldRender = this._verticalScrollbar.onDidScroll(e) || this._shouldRender, this._options.useShadows && (this._shouldRender = !0), this._revealOnScroll && this._reveal(), this._options.lazyRender || this._render();
	}
	renderNow() {
		if (!this._options.lazyRender) throw Error("Please use `lazyRender` together with `renderNow`!");
		this._render();
	}
	_render() {
		if (this._shouldRender && (this._shouldRender = !1, this._horizontalScrollbar.render(), this._verticalScrollbar.render(), this._options.useShadows)) {
			let e = this._scrollable.getCurrentScrollPosition(), t = e.scrollTop > 0, n = e.scrollLeft > 0, r = n ? " left" : "", i = t ? " top" : "", a = n || t ? " top-left-corner" : "";
			this._leftShadowDomNode.setClassName(`shadow${r}`), this._topShadowDomNode.setClassName(`shadow${i}`), this._topLeftShadowDomNode.setClassName(`shadow${a}${i}${r}`);
		}
	}
	_onDragStart() {
		this._isDragging = !0, this._reveal();
	}
	_onDragEnd() {
		this._isDragging = !1, this._hide();
	}
	_onMouseLeave(e) {
		this._mouseIsOver = !1, this._hide();
	}
	_onMouseOver(e) {
		this._mouseIsOver = !0, this._reveal();
	}
	_reveal() {
		this._verticalScrollbar.beginReveal(), this._horizontalScrollbar.beginReveal(), this._scheduleHide();
	}
	_hide() {
		!this._mouseIsOver && !this._isDragging && (this._verticalScrollbar.beginHide(), this._horizontalScrollbar.beginHide());
	}
	_scheduleHide() {
		!this._mouseIsOver && !this._isDragging && this._hideTimeout.cancelAndSet(() => this._hide(), kr);
	}
}, Ir = class extends Fr {
	constructor(e, t, n) {
		super(e, t, n);
	}
	setScrollPosition(e) {
		e.reuseAnimation ? this._scrollable.setScrollPositionSmooth(e, e.reuseAnimation) : this._scrollable.setScrollPositionNow(e);
	}
	getScrollPosition() {
		return this._scrollable.getCurrentScrollPosition();
	}
};
function Lr(e) {
	let t = {
		lazyRender: typeof e.lazyRender < "u" && e.lazyRender,
		className: typeof e.className < "u" ? e.className : "",
		useShadows: typeof e.useShadows < "u" ? e.useShadows : !0,
		handleMouseWheel: typeof e.handleMouseWheel < "u" ? e.handleMouseWheel : !0,
		flipAxes: typeof e.flipAxes < "u" && e.flipAxes,
		consumeMouseWheelIfScrollbarIsNeeded: typeof e.consumeMouseWheelIfScrollbarIsNeeded < "u" && e.consumeMouseWheelIfScrollbarIsNeeded,
		alwaysConsumeMouseWheel: typeof e.alwaysConsumeMouseWheel < "u" && e.alwaysConsumeMouseWheel,
		scrollYToX: typeof e.scrollYToX < "u" && e.scrollYToX,
		mouseWheelScrollSensitivity: typeof e.mouseWheelScrollSensitivity < "u" ? e.mouseWheelScrollSensitivity : 1,
		fastScrollSensitivity: typeof e.fastScrollSensitivity < "u" ? e.fastScrollSensitivity : 5,
		scrollPredominantAxis: typeof e.scrollPredominantAxis < "u" ? e.scrollPredominantAxis : !0,
		mouseWheelSmoothScroll: typeof e.mouseWheelSmoothScroll < "u" ? e.mouseWheelSmoothScroll : !0,
		arrowSize: typeof e.arrowSize < "u" ? e.arrowSize : 11,
		listenOnDomNode: typeof e.listenOnDomNode < "u" ? e.listenOnDomNode : null,
		horizontal: typeof e.horizontal < "u" ? e.horizontal : 1,
		horizontalScrollbarSize: typeof e.horizontalScrollbarSize < "u" ? e.horizontalScrollbarSize : 10,
		horizontalSliderSize: typeof e.horizontalSliderSize < "u" ? e.horizontalSliderSize : 0,
		horizontalHasArrows: typeof e.horizontalHasArrows < "u" && e.horizontalHasArrows,
		vertical: typeof e.vertical < "u" ? e.vertical : 1,
		verticalScrollbarSize: typeof e.verticalScrollbarSize < "u" ? e.verticalScrollbarSize : 10,
		verticalHasArrows: typeof e.verticalHasArrows < "u" && e.verticalHasArrows,
		verticalSliderSize: typeof e.verticalSliderSize < "u" ? e.verticalSliderSize : 0,
		scrollByPage: typeof e.scrollByPage < "u" && e.scrollByPage
	};
	return t.horizontalSliderSize = typeof e.horizontalSliderSize < "u" ? e.horizontalSliderSize : t.horizontalScrollbarSize, t.verticalSliderSize = typeof e.verticalSliderSize < "u" ? e.verticalSliderSize : t.verticalScrollbarSize, Jt && (t.className += " mac"), t;
}
var Rr = class extends O {
	constructor(e, t, n, r, i, a, o, s) {
		super(), this._bufferService = n, this._optionsService = o, this._renderService = s, this._onRequestScrollLines = this._register(new A()), this.onRequestScrollLines = this._onRequestScrollLines.event, this._isSyncing = !1, this._isHandlingScroll = !1, this._suppressOnScrollHandler = !1;
		let c = this._register(new gr({
			forceIntegerValues: !1,
			smoothScrollDuration: this._optionsService.rawOptions.smoothScrollDuration,
			scheduleAtNextAnimationFrame: (e) => Qn(r.window, e)
		}));
		this._register(this._optionsService.onSpecificOptionChange("smoothScrollDuration", () => {
			c.setSmoothScrollDuration(this._optionsService.rawOptions.smoothScrollDuration);
		})), this._scrollableElement = this._register(new Ir(t, {
			vertical: 1,
			horizontal: 2,
			useShadows: !1,
			mouseWheelSmoothScroll: !0,
			...this._getChangeOptions()
		}, c)), this._register(this._optionsService.onMultipleOptionChange([
			"scrollSensitivity",
			"fastScrollSensitivity",
			"overviewRuler"
		], () => this._scrollableElement.updateOptions(this._getChangeOptions()))), this._register(i.onProtocolChange((e) => {
			this._scrollableElement.updateOptions({ handleMouseWheel: !(e & 16) });
		})), this._scrollableElement.setScrollDimensions({
			height: 0,
			scrollHeight: 0
		}), this._register(ft.runAndSubscribe(a.onChangeColors, () => {
			this._scrollableElement.getDomNode().style.backgroundColor = a.colors.background.css;
		})), e.appendChild(this._scrollableElement.getDomNode()), this._register(D(() => this._scrollableElement.getDomNode().remove())), this._styleElement = r.mainDocument.createElement("style"), t.appendChild(this._styleElement), this._register(D(() => this._styleElement.remove())), this._register(ft.runAndSubscribe(a.onChangeColors, () => {
			this._styleElement.textContent = [
				".xterm .xterm-scrollable-element > .scrollbar > .slider {",
				`  background: ${a.colors.scrollbarSliderBackground.css};`,
				"}",
				".xterm .xterm-scrollable-element > .scrollbar > .slider:hover {",
				`  background: ${a.colors.scrollbarSliderHoverBackground.css};`,
				"}",
				".xterm .xterm-scrollable-element > .scrollbar > .slider.active {",
				`  background: ${a.colors.scrollbarSliderActiveBackground.css};`,
				"}"
			].join("\n");
		})), this._register(this._bufferService.onResize(() => this.queueSync())), this._register(this._bufferService.buffers.onBufferActivate(() => {
			this._latestYDisp = void 0, this.queueSync();
		})), this._register(this._bufferService.onScroll(() => this._sync())), this._register(this._scrollableElement.onScroll((e) => this._handleScroll(e)));
	}
	scrollLines(e) {
		let t = this._scrollableElement.getScrollPosition();
		this._scrollableElement.setScrollPosition({
			reuseAnimation: !0,
			scrollTop: t.scrollTop + e * this._renderService.dimensions.css.cell.height
		});
	}
	scrollToLine(e, t) {
		t && (this._latestYDisp = e), this._scrollableElement.setScrollPosition({
			reuseAnimation: !t,
			scrollTop: e * this._renderService.dimensions.css.cell.height
		});
	}
	_getChangeOptions() {
		return {
			mouseWheelScrollSensitivity: this._optionsService.rawOptions.scrollSensitivity,
			fastScrollSensitivity: this._optionsService.rawOptions.fastScrollSensitivity,
			verticalScrollbarSize: this._optionsService.rawOptions.overviewRuler?.width || 14
		};
	}
	queueSync(e) {
		e !== void 0 && (this._latestYDisp = e), this._queuedAnimationFrame === void 0 && (this._queuedAnimationFrame = this._renderService.addRefreshCallback(() => {
			this._queuedAnimationFrame = void 0, this._sync(this._latestYDisp);
		}));
	}
	_sync(e = this._bufferService.buffer.ydisp) {
		!this._renderService || this._isSyncing || (this._isSyncing = !0, this._suppressOnScrollHandler = !0, this._scrollableElement.setScrollDimensions({
			height: this._renderService.dimensions.css.canvas.height,
			scrollHeight: this._renderService.dimensions.css.cell.height * this._bufferService.buffer.lines.length
		}), this._suppressOnScrollHandler = !1, e !== this._latestYDisp && this._scrollableElement.setScrollPosition({ scrollTop: e * this._renderService.dimensions.css.cell.height }), this._isSyncing = !1);
	}
	_handleScroll(e) {
		if (!this._renderService || this._isHandlingScroll || this._suppressOnScrollHandler) return;
		this._isHandlingScroll = !0;
		let t = Math.round(e.scrollTop / this._renderService.dimensions.css.cell.height), n = t - this._bufferService.buffer.ydisp;
		n !== 0 && (this._latestYDisp = t, this._onRequestScrollLines.fire(n)), this._isHandlingScroll = !1;
	}
};
Rr = _([
	v(2, E),
	v(3, je),
	v(4, ye),
	v(5, Ie),
	v(6, we),
	v(7, Ne)
], Rr);
var zr = class extends O {
	constructor(e, t, n, r, i) {
		super(), this._screenElement = e, this._bufferService = t, this._coreBrowserService = n, this._decorationService = r, this._renderService = i, this._decorationElements = /* @__PURE__ */ new Map(), this._altBufferIsActive = !1, this._dimensionsChanged = !1, this._container = document.createElement("div"), this._container.classList.add("xterm-decoration-container"), this._screenElement.appendChild(this._container), this._register(this._renderService.onRenderedViewportChange(() => this._doRefreshDecorations())), this._register(this._renderService.onDimensionsChange(() => {
			this._dimensionsChanged = !0, this._queueRefresh();
		})), this._register(this._coreBrowserService.onDprChange(() => this._queueRefresh())), this._register(this._bufferService.buffers.onBufferActivate(() => {
			this._altBufferIsActive = this._bufferService.buffer === this._bufferService.buffers.alt;
		})), this._register(this._decorationService.onDecorationRegistered(() => this._queueRefresh())), this._register(this._decorationService.onDecorationRemoved((e) => this._removeDecoration(e))), this._register(D(() => {
			this._container.remove(), this._decorationElements.clear();
		}));
	}
	_queueRefresh() {
		this._animationFrame === void 0 && (this._animationFrame = this._renderService.addRefreshCallback(() => {
			this._doRefreshDecorations(), this._animationFrame = void 0;
		}));
	}
	_doRefreshDecorations() {
		for (let e of this._decorationService.decorations) this._renderDecoration(e);
		this._dimensionsChanged = !1;
	}
	_renderDecoration(e) {
		this._refreshStyle(e), this._dimensionsChanged && this._refreshXPosition(e);
	}
	_createElement(e) {
		let t = this._coreBrowserService.mainDocument.createElement("div");
		t.classList.add("xterm-decoration"), t.classList.toggle("xterm-decoration-top-layer", e?.options?.layer === "top"), t.style.width = `${Math.round((e.options.width || 1) * this._renderService.dimensions.css.cell.width)}px`, t.style.height = `${(e.options.height || 1) * this._renderService.dimensions.css.cell.height}px`, t.style.top = `${(e.marker.line - this._bufferService.buffers.active.ydisp) * this._renderService.dimensions.css.cell.height}px`, t.style.lineHeight = `${this._renderService.dimensions.css.cell.height}px`;
		let n = e.options.x ?? 0;
		return n && n > this._bufferService.cols && (t.style.display = "none"), this._refreshXPosition(e, t), t;
	}
	_refreshStyle(e) {
		let t = e.marker.line - this._bufferService.buffers.active.ydisp;
		if (t < 0 || t >= this._bufferService.rows) e.element && (e.element.style.display = "none", e.onRenderEmitter.fire(e.element));
		else {
			let n = this._decorationElements.get(e);
			n || (n = this._createElement(e), e.element = n, this._decorationElements.set(e, n), this._container.appendChild(n), e.onDispose(() => {
				this._decorationElements.delete(e), n.remove();
			})), n.style.display = this._altBufferIsActive ? "none" : "block", this._altBufferIsActive || (n.style.width = `${Math.round((e.options.width || 1) * this._renderService.dimensions.css.cell.width)}px`, n.style.height = `${(e.options.height || 1) * this._renderService.dimensions.css.cell.height}px`, n.style.top = `${t * this._renderService.dimensions.css.cell.height}px`, n.style.lineHeight = `${this._renderService.dimensions.css.cell.height}px`), e.onRenderEmitter.fire(n);
		}
	}
	_refreshXPosition(e, t = e.element) {
		if (!t) return;
		let n = e.options.x ?? 0;
		(e.options.anchor || "left") === "right" ? t.style.right = n ? `${n * this._renderService.dimensions.css.cell.width}px` : "" : t.style.left = n ? `${n * this._renderService.dimensions.css.cell.width}px` : "";
	}
	_removeDecoration(e) {
		this._decorationElements.get(e)?.remove(), this._decorationElements.delete(e), e.dispose();
	}
};
zr = _([
	v(1, E),
	v(2, je),
	v(3, De),
	v(4, Ne)
], zr);
var Br = class {
	constructor() {
		this._zones = [], this._zonePool = [], this._zonePoolIndex = 0, this._linePadding = {
			full: 0,
			left: 0,
			center: 0,
			right: 0
		};
	}
	get zones() {
		return this._zonePool.length = Math.min(this._zonePool.length, this._zones.length), this._zones;
	}
	clear() {
		this._zones.length = 0, this._zonePoolIndex = 0;
	}
	addDecoration(e) {
		if (e.options.overviewRulerOptions) {
			for (let t of this._zones) if (t.color === e.options.overviewRulerOptions.color && t.position === e.options.overviewRulerOptions.position) {
				if (this._lineIntersectsZone(t, e.marker.line)) return;
				if (this._lineAdjacentToZone(t, e.marker.line, e.options.overviewRulerOptions.position)) {
					this._addLineToZone(t, e.marker.line);
					return;
				}
			}
			if (this._zonePoolIndex < this._zonePool.length) {
				this._zonePool[this._zonePoolIndex].color = e.options.overviewRulerOptions.color, this._zonePool[this._zonePoolIndex].position = e.options.overviewRulerOptions.position, this._zonePool[this._zonePoolIndex].startBufferLine = e.marker.line, this._zonePool[this._zonePoolIndex].endBufferLine = e.marker.line, this._zones.push(this._zonePool[this._zonePoolIndex++]);
				return;
			}
			this._zones.push({
				color: e.options.overviewRulerOptions.color,
				position: e.options.overviewRulerOptions.position,
				startBufferLine: e.marker.line,
				endBufferLine: e.marker.line
			}), this._zonePool.push(this._zones[this._zones.length - 1]), this._zonePoolIndex++;
		}
	}
	setPadding(e) {
		this._linePadding = e;
	}
	_lineIntersectsZone(e, t) {
		return t >= e.startBufferLine && t <= e.endBufferLine;
	}
	_lineAdjacentToZone(e, t, n) {
		return t >= e.startBufferLine - this._linePadding[n || "full"] && t <= e.endBufferLine + this._linePadding[n || "full"];
	}
	_addLineToZone(e, t) {
		e.startBufferLine = Math.min(e.startBufferLine, t), e.endBufferLine = Math.max(e.endBufferLine, t);
	}
}, Vr = {
	full: 0,
	left: 0,
	center: 0,
	right: 0
}, Hr = {
	full: 0,
	left: 0,
	center: 0,
	right: 0
}, Ur = {
	full: 0,
	left: 0,
	center: 0,
	right: 0
}, Wr = class extends O {
	constructor(e, t, n, r, i, a, o, s) {
		super(), this._viewportElement = e, this._screenElement = t, this._bufferService = n, this._decorationService = r, this._renderService = i, this._optionsService = a, this._themeService = o, this._coreBrowserService = s, this._colorZoneStore = new Br(), this._shouldUpdateDimensions = !0, this._shouldUpdateAnchor = !0, this._lastKnownBufferLength = 0, this._canvas = this._coreBrowserService.mainDocument.createElement("canvas"), this._canvas.classList.add("xterm-decoration-overview-ruler"), this._refreshCanvasDimensions(), this._viewportElement.parentElement?.insertBefore(this._canvas, this._viewportElement), this._register(D(() => this._canvas?.remove()));
		let c = this._canvas.getContext("2d");
		if (c) this._ctx = c;
		else throw Error("Ctx cannot be null");
		this._register(this._decorationService.onDecorationRegistered(() => this._queueRefresh(void 0, !0))), this._register(this._decorationService.onDecorationRemoved(() => this._queueRefresh(void 0, !0))), this._register(this._renderService.onRenderedViewportChange(() => this._queueRefresh())), this._register(this._bufferService.buffers.onBufferActivate(() => {
			this._canvas.style.display = this._bufferService.buffer === this._bufferService.buffers.alt ? "none" : "block";
		})), this._register(this._bufferService.onScroll(() => {
			this._lastKnownBufferLength !== this._bufferService.buffers.normal.lines.length && (this._refreshDrawHeightConstants(), this._refreshColorZonePadding());
		})), this._register(this._renderService.onRender(() => {
			(!this._containerHeight || this._containerHeight !== this._screenElement.clientHeight) && (this._queueRefresh(!0), this._containerHeight = this._screenElement.clientHeight);
		})), this._register(this._coreBrowserService.onDprChange(() => this._queueRefresh(!0))), this._register(this._optionsService.onSpecificOptionChange("overviewRuler", () => this._queueRefresh(!0))), this._register(this._themeService.onChangeColors(() => this._queueRefresh())), this._queueRefresh(!0);
	}
	get _width() {
		return this._optionsService.options.overviewRuler?.width || 0;
	}
	_refreshDrawConstants() {
		let e = Math.floor((this._canvas.width - 1) / 3), t = Math.ceil((this._canvas.width - 1) / 3);
		Hr.full = this._canvas.width, Hr.left = e, Hr.center = t, Hr.right = e, this._refreshDrawHeightConstants(), Ur.full = 1, Ur.left = 1, Ur.center = 1 + Hr.left, Ur.right = 1 + Hr.left + Hr.center;
	}
	_refreshDrawHeightConstants() {
		Vr.full = Math.round(2 * this._coreBrowserService.dpr);
		let e = this._canvas.height / this._bufferService.buffer.lines.length, t = Math.round(Math.max(Math.min(e, 12), 6) * this._coreBrowserService.dpr);
		Vr.left = t, Vr.center = t, Vr.right = t;
	}
	_refreshColorZonePadding() {
		this._colorZoneStore.setPadding({
			full: Math.floor(this._bufferService.buffers.active.lines.length / (this._canvas.height - 1) * Vr.full),
			left: Math.floor(this._bufferService.buffers.active.lines.length / (this._canvas.height - 1) * Vr.left),
			center: Math.floor(this._bufferService.buffers.active.lines.length / (this._canvas.height - 1) * Vr.center),
			right: Math.floor(this._bufferService.buffers.active.lines.length / (this._canvas.height - 1) * Vr.right)
		}), this._lastKnownBufferLength = this._bufferService.buffers.normal.lines.length;
	}
	_refreshCanvasDimensions() {
		this._canvas.style.width = `${this._width}px`, this._canvas.width = Math.round(this._width * this._coreBrowserService.dpr), this._canvas.style.height = `${this._screenElement.clientHeight}px`, this._canvas.height = Math.round(this._screenElement.clientHeight * this._coreBrowserService.dpr), this._refreshDrawConstants(), this._refreshColorZonePadding();
	}
	_refreshDecorations() {
		this._shouldUpdateDimensions && this._refreshCanvasDimensions(), this._ctx.clearRect(0, 0, this._canvas.width, this._canvas.height), this._colorZoneStore.clear();
		for (let e of this._decorationService.decorations) this._colorZoneStore.addDecoration(e);
		this._ctx.lineWidth = 1, this._renderRulerOutline();
		let e = this._colorZoneStore.zones;
		for (let t of e) t.position !== "full" && this._renderColorZone(t);
		for (let t of e) t.position === "full" && this._renderColorZone(t);
		this._shouldUpdateDimensions = !1, this._shouldUpdateAnchor = !1;
	}
	_renderRulerOutline() {
		this._ctx.fillStyle = this._themeService.colors.overviewRulerBorder.css, this._ctx.fillRect(0, 0, 1, this._canvas.height), this._optionsService.rawOptions.overviewRuler.showTopBorder && this._ctx.fillRect(1, 0, this._canvas.width - 1, 1), this._optionsService.rawOptions.overviewRuler.showBottomBorder && this._ctx.fillRect(1, this._canvas.height - 1, this._canvas.width - 1, this._canvas.height);
	}
	_renderColorZone(e) {
		this._ctx.fillStyle = e.color, this._ctx.fillRect(Ur[e.position || "full"], Math.round((this._canvas.height - 1) * (e.startBufferLine / this._bufferService.buffers.active.lines.length) - Vr[e.position || "full"] / 2), Hr[e.position || "full"], Math.round((this._canvas.height - 1) * ((e.endBufferLine - e.startBufferLine) / this._bufferService.buffers.active.lines.length) + Vr[e.position || "full"]));
	}
	_queueRefresh(e, t) {
		this._shouldUpdateDimensions = e || this._shouldUpdateDimensions, this._shouldUpdateAnchor = t || this._shouldUpdateAnchor, this._animationFrame === void 0 && (this._animationFrame = this._coreBrowserService.window.requestAnimationFrame(() => {
			this._refreshDecorations(), this._animationFrame = void 0;
		}));
	}
};
Wr = _([
	v(2, E),
	v(3, De),
	v(4, Ne),
	v(5, we),
	v(6, Ie),
	v(7, je)
], Wr);
var M;
((e) => (e.NUL = "\0", e.SOH = "", e.STX = "", e.ETX = "", e.EOT = "", e.ENQ = "", e.ACK = "", e.BEL = "\x07", e.BS = "\b", e.HT = "	", e.LF = "\n", e.VT = "\v", e.FF = "\f", e.CR = "\r", e.SO = "", e.SI = "", e.DLE = "", e.DC1 = "", e.DC2 = "", e.DC3 = "", e.DC4 = "", e.NAK = "", e.SYN = "", e.ETB = "", e.CAN = "", e.EM = "", e.SUB = "", e.ESC = "\x1B", e.FS = "", e.GS = "", e.RS = "", e.US = "", e.SP = " ", e.DEL = ""))(M ||= {});
var Gr;
((e) => (e.PAD = "", e.HOP = "", e.BPH = "", e.NBH = "", e.IND = "", e.NEL = "", e.SSA = "", e.ESA = "", e.HTS = "", e.HTJ = "", e.VTS = "", e.PLD = "", e.PLU = "", e.RI = "", e.SS2 = "", e.SS3 = "", e.DCS = "", e.PU1 = "", e.PU2 = "", e.STS = "", e.CCH = "", e.MW = "", e.SPA = "", e.EPA = "", e.SOS = "", e.SGCI = "", e.SCI = "", e.CSI = "", e.ST = "", e.OSC = "", e.PM = "", e.APC = ""))(Gr ||= {});
var Kr;
((e) => e.ST = `${M.ESC}\\`)(Kr ||= {});
var qr = class {
	constructor(e, t, n, r, i, a) {
		this._textarea = e, this._compositionView = t, this._bufferService = n, this._optionsService = r, this._coreService = i, this._renderService = a, this._isComposing = !1, this._isSendingComposition = !1, this._compositionPosition = {
			start: 0,
			end: 0
		}, this._dataAlreadySent = "";
	}
	get isComposing() {
		return this._isComposing;
	}
	compositionstart() {
		this._isComposing = !0, this._compositionPosition.start = this._textarea.value.length, this._compositionView.textContent = "", this._dataAlreadySent = "", this._compositionView.classList.add("active");
	}
	compositionupdate(e) {
		this._compositionView.textContent = e.data, this.updateCompositionElements(), setTimeout(() => {
			this._compositionPosition.end = this._textarea.value.length;
		}, 0);
	}
	compositionend() {
		this._finalizeComposition(!0);
	}
	keydown(e) {
		if (this._isComposing || this._isSendingComposition) {
			if (e.keyCode === 20 || e.keyCode === 229 || e.keyCode === 16 || e.keyCode === 17 || e.keyCode === 18) return !1;
			this._finalizeComposition(!1);
		}
		return e.keyCode !== 229 || (this._handleAnyTextareaChanges(), !1);
	}
	_finalizeComposition(e) {
		if (this._compositionView.classList.remove("active"), this._isComposing = !1, e) {
			let e = {
				start: this._compositionPosition.start,
				end: this._compositionPosition.end
			};
			this._isSendingComposition = !0, setTimeout(() => {
				if (this._isSendingComposition) {
					this._isSendingComposition = !1;
					let t;
					e.start += this._dataAlreadySent.length, t = this._isComposing ? this._textarea.value.substring(e.start, this._compositionPosition.start) : this._textarea.value.substring(e.start), t.length > 0 && this._coreService.triggerDataEvent(t, !0);
				}
			}, 0);
		} else {
			this._isSendingComposition = !1;
			let e = this._textarea.value.substring(this._compositionPosition.start, this._compositionPosition.end);
			this._coreService.triggerDataEvent(e, !0);
		}
	}
	_handleAnyTextareaChanges() {
		let e = this._textarea.value;
		setTimeout(() => {
			if (!this._isComposing) {
				let t = this._textarea.value, n = t.replace(e, "");
				this._dataAlreadySent = n, t.length > e.length ? this._coreService.triggerDataEvent(n, !0) : t.length < e.length ? this._coreService.triggerDataEvent(`${M.DEL}`, !0) : t.length === e.length && t !== e && this._coreService.triggerDataEvent(t, !0);
			}
		}, 0);
	}
	updateCompositionElements(e) {
		if (this._isComposing) {
			if (this._bufferService.buffer.isCursorInViewport) {
				let e = Math.min(this._bufferService.buffer.x, this._bufferService.cols - 1), t = this._renderService.dimensions.css.cell.height, n = this._bufferService.buffer.y * this._renderService.dimensions.css.cell.height, r = e * this._renderService.dimensions.css.cell.width;
				this._compositionView.style.left = r + "px", this._compositionView.style.top = n + "px", this._compositionView.style.height = t + "px", this._compositionView.style.lineHeight = t + "px", this._compositionView.style.fontFamily = this._optionsService.rawOptions.fontFamily, this._compositionView.style.fontSize = this._optionsService.rawOptions.fontSize + "px";
				let i = this._compositionView.getBoundingClientRect();
				this._textarea.style.left = r + "px", this._textarea.style.top = n + "px", this._textarea.style.width = Math.max(i.width, 1) + "px", this._textarea.style.height = Math.max(i.height, 1) + "px", this._textarea.style.lineHeight = i.height + "px";
			}
			e || setTimeout(() => this.updateCompositionElements(!0), 0);
		}
	}
};
qr = _([
	v(2, E),
	v(3, we),
	v(4, be),
	v(5, Ne)
], qr);
var Jr = 0, Yr = 0, N = 0, P = 0, Xr = {
	css: "#00000000",
	rgba: 0
}, F;
((e) => {
	function t(e, t, n, r) {
		return r === void 0 ? `#${$r(e)}${$r(t)}${$r(n)}` : `#${$r(e)}${$r(t)}${$r(n)}${$r(r)}`;
	}
	e.toCss = t;
	function n(e, t, n, r = 255) {
		return (e << 24 | t << 16 | n << 8 | r) >>> 0;
	}
	e.toRgba = n;
	function r(t, n, r, i) {
		return {
			css: e.toCss(t, n, r, i),
			rgba: e.toRgba(t, n, r, i)
		};
	}
	e.toColor = r;
})(F ||= {});
var I;
((e) => {
	function t(e, t) {
		if (P = (t.rgba & 255) / 255, P === 1) return {
			css: t.css,
			rgba: t.rgba
		};
		let n = t.rgba >> 24 & 255, r = t.rgba >> 16 & 255, i = t.rgba >> 8 & 255, a = e.rgba >> 24 & 255, o = e.rgba >> 16 & 255, s = e.rgba >> 8 & 255;
		return Jr = a + Math.round((n - a) * P), Yr = o + Math.round((r - o) * P), N = s + Math.round((i - s) * P), {
			css: F.toCss(Jr, Yr, N),
			rgba: F.toRgba(Jr, Yr, N)
		};
	}
	e.blend = t;
	function n(e) {
		return (e.rgba & 255) == 255;
	}
	e.isOpaque = n;
	function r(e, t, n) {
		let r = Qr.ensureContrastRatio(e.rgba, t.rgba, n);
		if (r) return F.toColor(r >> 24 & 255, r >> 16 & 255, r >> 8 & 255);
	}
	e.ensureContrastRatio = r;
	function i(e) {
		let t = (e.rgba | 255) >>> 0;
		return [Jr, Yr, N] = Qr.toChannels(t), {
			css: F.toCss(Jr, Yr, N),
			rgba: t
		};
	}
	e.opaque = i;
	function a(e, t) {
		return P = Math.round(t * 255), [Jr, Yr, N] = Qr.toChannels(e.rgba), {
			css: F.toCss(Jr, Yr, N, P),
			rgba: F.toRgba(Jr, Yr, N, P)
		};
	}
	e.opacity = a;
	function o(e, t) {
		return P = e.rgba & 255, a(e, P * t / 255);
	}
	e.multiplyOpacity = o;
	function s(e) {
		return [
			e.rgba >> 24 & 255,
			e.rgba >> 16 & 255,
			e.rgba >> 8 & 255
		];
	}
	e.toColorRGB = s;
})(I ||= {});
var L;
((e) => {
	let t, n;
	try {
		let e = document.createElement("canvas");
		e.width = 1, e.height = 1;
		let r = e.getContext("2d", { willReadFrequently: !0 });
		r && (t = r, t.globalCompositeOperation = "copy", n = t.createLinearGradient(0, 0, 1, 1));
	} catch {}
	function r(e) {
		if (e.match(/#[\da-f]{3,8}/i)) switch (e.length) {
			case 4: return Jr = parseInt(e.slice(1, 2).repeat(2), 16), Yr = parseInt(e.slice(2, 3).repeat(2), 16), N = parseInt(e.slice(3, 4).repeat(2), 16), F.toColor(Jr, Yr, N);
			case 5: return Jr = parseInt(e.slice(1, 2).repeat(2), 16), Yr = parseInt(e.slice(2, 3).repeat(2), 16), N = parseInt(e.slice(3, 4).repeat(2), 16), P = parseInt(e.slice(4, 5).repeat(2), 16), F.toColor(Jr, Yr, N, P);
			case 7: return {
				css: e,
				rgba: (parseInt(e.slice(1), 16) << 8 | 255) >>> 0
			};
			case 9: return {
				css: e,
				rgba: parseInt(e.slice(1), 16) >>> 0
			};
		}
		let r = e.match(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(,\s*(0|1|\d?\.(\d+))\s*)?\)/);
		if (r) return Jr = parseInt(r[1]), Yr = parseInt(r[2]), N = parseInt(r[3]), P = Math.round((r[5] === void 0 ? 1 : parseFloat(r[5])) * 255), F.toColor(Jr, Yr, N, P);
		if (!t || !n || (t.fillStyle = n, t.fillStyle = e, typeof t.fillStyle != "string") || (t.fillRect(0, 0, 1, 1), [Jr, Yr, N, P] = t.getImageData(0, 0, 1, 1).data, P !== 255)) throw Error("css.toColor: Unsupported css format");
		return {
			rgba: F.toRgba(Jr, Yr, N, P),
			css: e
		};
	}
	e.toColor = r;
})(L ||= {});
var Zr;
((e) => {
	function t(e) {
		return n(e >> 16 & 255, e >> 8 & 255, e & 255);
	}
	e.relativeLuminance = t;
	function n(e, t, n) {
		let r = e / 255, i = t / 255, a = n / 255, o = r <= .03928 ? r / 12.92 : ((r + .055) / 1.055) ** 2.4, s = i <= .03928 ? i / 12.92 : ((i + .055) / 1.055) ** 2.4, c = a <= .03928 ? a / 12.92 : ((a + .055) / 1.055) ** 2.4;
		return o * .2126 + s * .7152 + c * .0722;
	}
	e.relativeLuminance2 = n;
})(Zr ||= {});
var Qr;
((e) => {
	function t(e, t) {
		if (P = (t & 255) / 255, P === 1) return t;
		let n = t >> 24 & 255, r = t >> 16 & 255, i = t >> 8 & 255, a = e >> 24 & 255, o = e >> 16 & 255, s = e >> 8 & 255;
		return Jr = a + Math.round((n - a) * P), Yr = o + Math.round((r - o) * P), N = s + Math.round((i - s) * P), F.toRgba(Jr, Yr, N);
	}
	e.blend = t;
	function n(e, t, n) {
		let a = Zr.relativeLuminance(e >> 8), o = Zr.relativeLuminance(t >> 8);
		if (ei(a, o) < n) {
			if (o < a) {
				let o = r(e, t, n), s = ei(a, Zr.relativeLuminance(o >> 8));
				if (s < n) {
					let r = i(e, t, n);
					return s > ei(a, Zr.relativeLuminance(r >> 8)) ? o : r;
				}
				return o;
			}
			let s = i(e, t, n), c = ei(a, Zr.relativeLuminance(s >> 8));
			if (c < n) {
				let i = r(e, t, n);
				return c > ei(a, Zr.relativeLuminance(i >> 8)) ? s : i;
			}
			return s;
		}
	}
	e.ensureContrastRatio = n;
	function r(e, t, n) {
		let r = e >> 24 & 255, i = e >> 16 & 255, a = e >> 8 & 255, o = t >> 24 & 255, s = t >> 16 & 255, c = t >> 8 & 255, l = ei(Zr.relativeLuminance2(o, s, c), Zr.relativeLuminance2(r, i, a));
		for (; l < n && (o > 0 || s > 0 || c > 0);) o -= Math.max(0, Math.ceil(o * .1)), s -= Math.max(0, Math.ceil(s * .1)), c -= Math.max(0, Math.ceil(c * .1)), l = ei(Zr.relativeLuminance2(o, s, c), Zr.relativeLuminance2(r, i, a));
		return (o << 24 | s << 16 | c << 8 | 255) >>> 0;
	}
	e.reduceLuminance = r;
	function i(e, t, n) {
		let r = e >> 24 & 255, i = e >> 16 & 255, a = e >> 8 & 255, o = t >> 24 & 255, s = t >> 16 & 255, c = t >> 8 & 255, l = ei(Zr.relativeLuminance2(o, s, c), Zr.relativeLuminance2(r, i, a));
		for (; l < n && (o < 255 || s < 255 || c < 255);) o = Math.min(255, o + Math.ceil((255 - o) * .1)), s = Math.min(255, s + Math.ceil((255 - s) * .1)), c = Math.min(255, c + Math.ceil((255 - c) * .1)), l = ei(Zr.relativeLuminance2(o, s, c), Zr.relativeLuminance2(r, i, a));
		return (o << 24 | s << 16 | c << 8 | 255) >>> 0;
	}
	e.increaseLuminance = i;
	function a(e) {
		return [
			e >> 24 & 255,
			e >> 16 & 255,
			e >> 8 & 255,
			e & 255
		];
	}
	e.toChannels = a;
})(Qr ||= {});
function $r(e) {
	let t = e.toString(16);
	return t.length < 2 ? "0" + t : t;
}
function ei(e, t) {
	return e < t ? (t + .05) / (e + .05) : (e + .05) / (t + .05);
}
var ti = class extends de {
	constructor(e, t, n) {
		super(), this.content = 0, this.combinedData = "", this.fg = e.fg, this.bg = e.bg, this.combinedData = t, this._width = n;
	}
	isCombined() {
		return 2097152;
	}
	getWidth() {
		return this._width;
	}
	getChars() {
		return this.combinedData;
	}
	getCode() {
		return 2097151;
	}
	setFromCharData(e) {
		throw Error("not implemented");
	}
	getAsCharData() {
		return [
			this.fg,
			this.getChars(),
			this.getWidth(),
			this.getCode()
		];
	}
}, ni = class {
	constructor(e) {
		this._bufferService = e, this._characterJoiners = [], this._nextCharacterJoinerId = 0, this._workCell = new pe();
	}
	register(e) {
		let t = {
			id: this._nextCharacterJoinerId++,
			handler: e
		};
		return this._characterJoiners.push(t), t.id;
	}
	deregister(e) {
		for (let t = 0; t < this._characterJoiners.length; t++) if (this._characterJoiners[t].id === e) return this._characterJoiners.splice(t, 1), !0;
		return !1;
	}
	getJoinedCharacters(e) {
		if (this._characterJoiners.length === 0) return [];
		let t = this._bufferService.buffer.lines.get(e);
		if (!t || t.length === 0) return [];
		let n = [], r = t.translateToString(!0), i = 0, a = 0, o = 0, s = t.getFg(0), c = t.getBg(0);
		for (let e = 0; e < t.getTrimmedLength(); e++) if (t.loadCell(e, this._workCell), this._workCell.getWidth() !== 0) {
			if (this._workCell.fg !== s || this._workCell.bg !== c) {
				if (e - i > 1) {
					let e = this._getJoinedRanges(r, o, a, t, i);
					for (let t = 0; t < e.length; t++) n.push(e[t]);
				}
				i = e, o = a, s = this._workCell.fg, c = this._workCell.bg;
			}
			a += this._workCell.getChars().length || w.length;
		}
		if (this._bufferService.cols - i > 1) {
			let e = this._getJoinedRanges(r, o, a, t, i);
			for (let t = 0; t < e.length; t++) n.push(e[t]);
		}
		return n;
	}
	_getJoinedRanges(e, t, n, r, i) {
		let a = e.substring(t, n), o = [];
		try {
			o = this._characterJoiners[0].handler(a);
		} catch (e) {
			console.error(e);
		}
		for (let e = 1; e < this._characterJoiners.length; e++) try {
			let t = this._characterJoiners[e].handler(a);
			for (let e = 0; e < t.length; e++) ni._mergeRanges(o, t[e]);
		} catch (e) {
			console.error(e);
		}
		return this._stringRangesToCellRanges(o, r, i), o;
	}
	_stringRangesToCellRanges(e, t, n) {
		let r = 0, i = !1, a = 0, o = e[r];
		if (o) {
			for (let s = n; s < this._bufferService.cols; s++) {
				let n = t.getWidth(s), c = t.getString(s).length || w.length;
				if (n !== 0) {
					if (!i && o[0] <= a && (o[0] = s, i = !0), o[1] <= a) {
						if (o[1] = s, o = e[++r], !o) break;
						o[0] <= a ? (o[0] = s, i = !0) : i = !1;
					}
					a += c;
				}
			}
			o && (o[1] = this._bufferService.cols);
		}
	}
	static _mergeRanges(e, t) {
		let n = !1;
		for (let r = 0; r < e.length; r++) {
			let i = e[r];
			if (n) {
				if (t[1] <= i[0]) return e[r - 1][1] = t[1], e;
				if (t[1] <= i[1]) return e[r - 1][1] = Math.max(t[1], i[1]), e.splice(r, 1), e;
				e.splice(r, 1), r--;
			} else {
				if (t[1] <= i[0]) return e.splice(r, 0, t), e;
				if (t[1] <= i[1]) return i[0] = Math.min(t[0], i[0]), e;
				t[0] < i[1] && (i[0] = Math.min(t[0], i[0]), n = !0);
				continue;
			}
		}
		return n ? e[e.length - 1][1] = t[1] : e.push(t), e;
	}
};
ni = _([v(0, E)], ni);
function ri(e) {
	return 57508 <= e && e <= 57558;
}
function ii(e) {
	return 9472 <= e && e <= 9631;
}
function ai(e) {
	return ri(e) || ii(e);
}
function oi() {
	return {
		css: {
			canvas: si(),
			cell: si()
		},
		device: {
			canvas: si(),
			cell: si(),
			char: {
				width: 0,
				height: 0,
				left: 0,
				top: 0
			}
		}
	};
}
function si() {
	return {
		width: 0,
		height: 0
	};
}
var ci = class {
	constructor(e, t, n, r, i, a, o) {
		this._document = e, this._characterJoinerService = t, this._optionsService = n, this._coreBrowserService = r, this._coreService = i, this._decorationService = a, this._themeService = o, this._workCell = new pe(), this._columnSelectMode = !1, this.defaultSpacing = 0;
	}
	handleSelectionChanged(e, t, n) {
		this._selectionStart = e, this._selectionEnd = t, this._columnSelectMode = n;
	}
	createRow(e, t, n, r, i, a, o, s, c, l, u) {
		let d = [], f = this._characterJoinerService.getJoinedCharacters(t), p = this._themeService.colors, m = e.getNoBgTrimmedLength();
		n && m < a + 1 && (m = a + 1);
		let h, g = 0, _ = "", v = 0, y = 0, ee = 0, te = 0, ne = !1, re = 0, ie = !1, ae = 0, oe = 0, b = [], se = l !== -1 && u !== -1;
		for (let x = 0; x < m; x++) {
			e.loadCell(x, this._workCell);
			let m = this._workCell.getWidth();
			if (m === 0) continue;
			let ce = !1, le = x >= oe, ue = x, S = this._workCell;
			if (f.length > 0 && x === f[0][0] && le) {
				let r = f.shift(), i = this._isCellInSelection(r[0], t);
				for (v = r[0] + 1; v < r[1]; v++) le &&= i === this._isCellInSelection(v, t);
				le &&= !n || a < r[0] || a >= r[1], le ? (ce = !0, S = new ti(this._workCell, e.translateToString(!0, r[0], r[1]), r[1] - r[0]), ue = r[1] - 1, m = S.getWidth()) : oe = r[1];
			}
			let C = this._isCellInSelection(x, t), fe = n && x === a, pe = se && x >= l && x <= u, me = !1;
			this._decorationService.forEachDecorationAtCell(x, t, void 0, (e) => {
				me = !0;
			});
			let he = S.getChars() || w;
			if (he === " " && (S.isUnderline() || S.isOverline()) && (he = "\xA0"), ae = m * s - c.get(he, S.isBold(), S.isItalic()), !h) h = this._document.createElement("span");
			else if (g && (C && ie || !C && !ie && S.bg === y) && (C && ie && p.selectionForeground || S.fg === ee) && S.extended.ext === te && pe === ne && ae === re && !fe && !ce && !me && le) {
				S.isInvisible() ? _ += w : _ += he, g++;
				continue;
			} else g && (h.textContent = _), h = this._document.createElement("span"), g = 0, _ = "";
			if (y = S.bg, ee = S.fg, te = S.extended.ext, ne = pe, re = ae, ie = C, ce && a >= x && a <= ue && (a = x), !this._coreService.isCursorHidden && fe && this._coreService.isCursorInitialized) {
				if (b.push("xterm-cursor"), this._coreBrowserService.isFocused) o && b.push("xterm-cursor-blink"), b.push(r === "bar" ? "xterm-cursor-bar" : r === "underline" ? "xterm-cursor-underline" : "xterm-cursor-block");
				else if (i) switch (i) {
					case "outline":
						b.push("xterm-cursor-outline");
						break;
					case "block":
						b.push("xterm-cursor-block");
						break;
					case "bar":
						b.push("xterm-cursor-bar");
						break;
					case "underline": b.push("xterm-cursor-underline");
				}
			}
			if (S.isBold() && b.push("xterm-bold"), S.isItalic() && b.push("xterm-italic"), S.isDim() && b.push("xterm-dim"), _ = S.isInvisible() ? w : S.getChars() || w, S.isUnderline() && (b.push(`xterm-underline-${S.extended.underlineStyle}`), _ === " " && (_ = "\xA0"), !S.isUnderlineColorDefault())) {
				if (S.isUnderlineColorRGB()) h.style.textDecorationColor = `rgb(${de.toColorRGB(S.getUnderlineColor()).join(",")})`;
				else {
					let e = S.getUnderlineColor();
					this._optionsService.rawOptions.drawBoldTextInBrightColors && S.isBold() && e < 8 && (e += 8), h.style.textDecorationColor = p.ansi[e].css;
				}
			}
			S.isOverline() && (b.push("xterm-overline"), _ === " " && (_ = "\xA0")), S.isStrikethrough() && b.push("xterm-strikethrough"), pe && (h.style.textDecoration = "underline");
			let ge = S.getFgColor(), _e = S.getFgColorMode(), T = S.getBgColor(), ve = S.getBgColorMode(), E = !!S.isInverse();
			if (E) {
				let e = ge;
				ge = T, T = e;
				let t = _e;
				_e = ve, ve = t;
			}
			let ye, be, xe = !1;
			this._decorationService.forEachDecorationAtCell(x, t, void 0, (e) => {
				e.options.layer !== "top" && xe || (e.backgroundColorRGB && (ve = 50331648, T = e.backgroundColorRGB.rgba >> 8 & 16777215, ye = e.backgroundColorRGB), e.foregroundColorRGB && (_e = 50331648, ge = e.foregroundColorRGB.rgba >> 8 & 16777215, be = e.foregroundColorRGB), xe = e.options.layer === "top");
			}), !xe && C && (ye = this._coreBrowserService.isFocused ? p.selectionBackgroundOpaque : p.selectionInactiveBackgroundOpaque, T = ye.rgba >> 8 & 16777215, ve = 50331648, xe = !0, p.selectionForeground && (_e = 50331648, ge = p.selectionForeground.rgba >> 8 & 16777215, be = p.selectionForeground)), xe && b.push("xterm-decoration-top");
			let Se;
			switch (ve) {
				case 16777216:
				case 33554432:
					Se = p.ansi[T], b.push(`xterm-bg-${T}`);
					break;
				case 50331648:
					Se = F.toColor(T >> 16, T >> 8 & 255, T & 255), this._addStyle(h, `background-color:#${li((T >>> 0).toString(16), "0", 6)}`);
					break;
				default: E ? (Se = p.foreground, b.push("xterm-bg-257")) : Se = p.background;
			}
			switch (ye || S.isDim() && (ye = I.multiplyOpacity(Se, .5)), _e) {
				case 16777216:
				case 33554432:
					S.isBold() && ge < 8 && this._optionsService.rawOptions.drawBoldTextInBrightColors && (ge += 8), this._applyMinimumContrast(h, Se, p.ansi[ge], S, ye, void 0) || b.push(`xterm-fg-${ge}`);
					break;
				case 50331648:
					let e = F.toColor(ge >> 16 & 255, ge >> 8 & 255, ge & 255);
					this._applyMinimumContrast(h, Se, e, S, ye, be) || this._addStyle(h, `color:#${li(ge.toString(16), "0", 6)}`);
					break;
				default: this._applyMinimumContrast(h, Se, p.foreground, S, ye, be) || E && b.push("xterm-fg-257");
			}
			b.length &&= (h.className = b.join(" "), 0), !fe && !ce && !me && le ? g++ : h.textContent = _, ae !== this.defaultSpacing && (h.style.letterSpacing = `${ae}px`), d.push(h), x = ue;
		}
		return h && g && (h.textContent = _), d;
	}
	_applyMinimumContrast(e, t, n, r, i, a) {
		if (this._optionsService.rawOptions.minimumContrastRatio === 1 || ai(r.getCode())) return !1;
		let o = this._getContrastCache(r), s;
		if (!i && !a && (s = o.getColor(t.rgba, n.rgba)), s === void 0) {
			let e = this._optionsService.rawOptions.minimumContrastRatio / (r.isDim() ? 2 : 1);
			s = I.ensureContrastRatio(i || t, a || n, e), o.setColor((i || t).rgba, (a || n).rgba, s ?? null);
		}
		return s ? (this._addStyle(e, `color:${s.css}`), !0) : !1;
	}
	_getContrastCache(e) {
		return e.isDim() ? this._themeService.colors.halfContrastCache : this._themeService.colors.contrastCache;
	}
	_addStyle(e, t) {
		e.setAttribute("style", `${e.getAttribute("style") || ""}${t};`);
	}
	_isCellInSelection(e, t) {
		let n = this._selectionStart, r = this._selectionEnd;
		return !n || !r ? !1 : this._columnSelectMode ? n[0] <= r[0] ? e >= n[0] && t >= n[1] && e < r[0] && t <= r[1] : e < n[0] && t >= n[1] && e >= r[0] && t <= r[1] : t > n[1] && t < r[1] || n[1] === r[1] && t === n[1] && e >= n[0] && e < r[0] || n[1] < r[1] && t === r[1] && e < r[0] || n[1] < r[1] && t === n[1] && e >= n[0];
	}
};
ci = _([
	v(1, Fe),
	v(2, we),
	v(3, je),
	v(4, be),
	v(5, De),
	v(6, Ie)
], ci);
function li(e, t, n) {
	for (; e.length < n;) e = t + e;
	return e;
}
var ui = class {
	constructor(e, t) {
		this._flat = /* @__PURE__ */ new Float32Array(256), this._font = "", this._fontSize = 0, this._weight = "normal", this._weightBold = "bold", this._measureElements = [], this._container = e.createElement("div"), this._container.classList.add("xterm-width-cache-measure-container"), this._container.setAttribute("aria-hidden", "true"), this._container.style.whiteSpace = "pre", this._container.style.fontKerning = "none";
		let n = e.createElement("span");
		n.classList.add("xterm-char-measure-element");
		let r = e.createElement("span");
		r.classList.add("xterm-char-measure-element"), r.style.fontWeight = "bold";
		let i = e.createElement("span");
		i.classList.add("xterm-char-measure-element"), i.style.fontStyle = "italic";
		let a = e.createElement("span");
		a.classList.add("xterm-char-measure-element"), a.style.fontWeight = "bold", a.style.fontStyle = "italic", this._measureElements = [
			n,
			r,
			i,
			a
		], this._container.appendChild(n), this._container.appendChild(r), this._container.appendChild(i), this._container.appendChild(a), t.appendChild(this._container), this.clear();
	}
	dispose() {
		this._container.remove(), this._measureElements.length = 0, this._holey = void 0;
	}
	clear() {
		this._flat.fill(-9999), this._holey = /* @__PURE__ */ new Map();
	}
	setFont(e, t, n, r) {
		e === this._font && t === this._fontSize && n === this._weight && r === this._weightBold || (this._font = e, this._fontSize = t, this._weight = n, this._weightBold = r, this._container.style.fontFamily = this._font, this._container.style.fontSize = `${this._fontSize}px`, this._measureElements[0].style.fontWeight = `${n}`, this._measureElements[1].style.fontWeight = `${r}`, this._measureElements[2].style.fontWeight = `${n}`, this._measureElements[3].style.fontWeight = `${r}`, this.clear());
	}
	get(e, t, n) {
		let r = 0;
		if (!t && !n && e.length === 1 && (r = e.charCodeAt(0)) < 256) {
			if (this._flat[r] !== -9999) return this._flat[r];
			let t = this._measure(e, 0);
			return t > 0 && (this._flat[r] = t), t;
		}
		let i = e;
		t && (i += "B"), n && (i += "I");
		let a = this._holey.get(i);
		if (a === void 0) {
			let r = 0;
			t && (r |= 1), n && (r |= 2), a = this._measure(e, r), a > 0 && this._holey.set(i, a);
		}
		return a;
	}
	_measure(e, t) {
		let n = this._measureElements[t];
		return n.textContent = e.repeat(32), n.offsetWidth / 32;
	}
}, di = class {
	constructor() {
		this.clear();
	}
	clear() {
		this.hasSelection = !1, this.columnSelectMode = !1, this.viewportStartRow = 0, this.viewportEndRow = 0, this.viewportCappedStartRow = 0, this.viewportCappedEndRow = 0, this.startCol = 0, this.endCol = 0, this.selectionStart = void 0, this.selectionEnd = void 0;
	}
	update(e, t, n, r = !1) {
		if (this.selectionStart = t, this.selectionEnd = n, !t || !n || t[0] === n[0] && t[1] === n[1]) {
			this.clear();
			return;
		}
		let i = e.buffers.active.ydisp, a = t[1] - i, o = n[1] - i, s = Math.max(a, 0), c = Math.min(o, e.rows - 1);
		s >= e.rows || c < 0 ? this.clear() : (this.hasSelection = !0, this.columnSelectMode = r, this.viewportStartRow = a, this.viewportEndRow = o, this.viewportCappedStartRow = s, this.viewportCappedEndRow = c, this.startCol = t[0], this.endCol = n[0]);
	}
	isCellSelected(e, t, n) {
		return this.hasSelection ? (n -= e.buffer.active.viewportY, this.columnSelectMode ? this.startCol <= this.endCol ? t >= this.startCol && n >= this.viewportCappedStartRow && t < this.endCol && n <= this.viewportCappedEndRow : t < this.startCol && n >= this.viewportCappedStartRow && t >= this.endCol && n <= this.viewportCappedEndRow : n > this.viewportStartRow && n < this.viewportEndRow || this.viewportStartRow === this.viewportEndRow && n === this.viewportStartRow && t >= this.startCol && t < this.endCol || this.viewportStartRow < this.viewportEndRow && n === this.viewportEndRow && t < this.endCol || this.viewportStartRow < this.viewportEndRow && n === this.viewportStartRow && t >= this.startCol) : !1;
	}
};
function fi() {
	return new di();
}
var pi = "xterm-dom-renderer-owner-", mi = "xterm-rows", hi = "xterm-fg-", gi = "xterm-bg-", _i = "xterm-focus", vi = "xterm-selection", yi = 1, bi = class extends O {
	constructor(e, t, n, r, i, a, o, s, c, l, u, d, f, p) {
		super(), this._terminal = e, this._document = t, this._element = n, this._screenElement = r, this._viewportElement = i, this._helperContainer = a, this._linkifier2 = o, this._charSizeService = c, this._optionsService = l, this._bufferService = u, this._coreService = d, this._coreBrowserService = f, this._themeService = p, this._terminalClass = yi++, this._rowElements = [], this._selectionRenderModel = fi(), this.onRequestRedraw = this._register(new A()).event, this._rowContainer = this._document.createElement("div"), this._rowContainer.classList.add(mi), this._rowContainer.style.lineHeight = "normal", this._rowContainer.setAttribute("aria-hidden", "true"), this._refreshRowElements(this._bufferService.cols, this._bufferService.rows), this._selectionContainer = this._document.createElement("div"), this._selectionContainer.classList.add(vi), this._selectionContainer.setAttribute("aria-hidden", "true"), this.dimensions = oi(), this._updateDimensions(), this._register(this._optionsService.onOptionChange(() => this._handleOptionsChanged())), this._register(this._themeService.onChangeColors((e) => this._injectCss(e))), this._injectCss(this._themeService.colors), this._rowFactory = s.createInstance(ci, document), this._element.classList.add(pi + this._terminalClass), this._screenElement.appendChild(this._rowContainer), this._screenElement.appendChild(this._selectionContainer), this._register(this._linkifier2.onShowLinkUnderline((e) => this._handleLinkHover(e))), this._register(this._linkifier2.onHideLinkUnderline((e) => this._handleLinkLeave(e))), this._register(D(() => {
			this._element.classList.remove(pi + this._terminalClass), this._rowContainer.remove(), this._selectionContainer.remove(), this._widthCache.dispose(), this._themeStyleElement.remove(), this._dimensionsStyleElement.remove();
		})), this._widthCache = new ui(this._document, this._helperContainer), this._widthCache.setFont(this._optionsService.rawOptions.fontFamily, this._optionsService.rawOptions.fontSize, this._optionsService.rawOptions.fontWeight, this._optionsService.rawOptions.fontWeightBold), this._setDefaultSpacing();
	}
	_updateDimensions() {
		let e = this._coreBrowserService.dpr;
		this.dimensions.device.char.width = this._charSizeService.width * e, this.dimensions.device.char.height = Math.ceil(this._charSizeService.height * e), this.dimensions.device.cell.width = this.dimensions.device.char.width + Math.round(this._optionsService.rawOptions.letterSpacing), this.dimensions.device.cell.height = Math.floor(this.dimensions.device.char.height * this._optionsService.rawOptions.lineHeight), this.dimensions.device.char.left = 0, this.dimensions.device.char.top = 0, this.dimensions.device.canvas.width = this.dimensions.device.cell.width * this._bufferService.cols, this.dimensions.device.canvas.height = this.dimensions.device.cell.height * this._bufferService.rows, this.dimensions.css.canvas.width = Math.round(this.dimensions.device.canvas.width / e), this.dimensions.css.canvas.height = Math.round(this.dimensions.device.canvas.height / e), this.dimensions.css.cell.width = this.dimensions.css.canvas.width / this._bufferService.cols, this.dimensions.css.cell.height = this.dimensions.css.canvas.height / this._bufferService.rows;
		for (let e of this._rowElements) e.style.width = `${this.dimensions.css.canvas.width}px`, e.style.height = `${this.dimensions.css.cell.height}px`, e.style.lineHeight = `${this.dimensions.css.cell.height}px`, e.style.overflow = "hidden";
		this._dimensionsStyleElement || (this._dimensionsStyleElement = this._document.createElement("style"), this._screenElement.appendChild(this._dimensionsStyleElement));
		let t = `${this._terminalSelector} .${mi} span { display: inline-block; height: 100%; vertical-align: top;}`;
		this._dimensionsStyleElement.textContent = t, this._selectionContainer.style.height = this._viewportElement.style.height, this._screenElement.style.width = `${this.dimensions.css.canvas.width}px`, this._screenElement.style.height = `${this.dimensions.css.canvas.height}px`;
	}
	_injectCss(e) {
		this._themeStyleElement || (this._themeStyleElement = this._document.createElement("style"), this._screenElement.appendChild(this._themeStyleElement));
		let t = `${this._terminalSelector} .${mi} { pointer-events: none; color: ${e.foreground.css}; font-family: ${this._optionsService.rawOptions.fontFamily}; font-size: ${this._optionsService.rawOptions.fontSize}px; font-kerning: none; white-space: pre}`;
		t += `${this._terminalSelector} .${mi} .xterm-dim { color: ${I.multiplyOpacity(e.foreground, .5).css};}`, t += `${this._terminalSelector} span:not(.xterm-bold) { font-weight: ${this._optionsService.rawOptions.fontWeight};}${this._terminalSelector} span.xterm-bold { font-weight: ${this._optionsService.rawOptions.fontWeightBold};}${this._terminalSelector} span.xterm-italic { font-style: italic;}`;
		let n = `blink_underline_${this._terminalClass}`, r = `blink_bar_${this._terminalClass}`, i = `blink_block_${this._terminalClass}`;
		t += `@keyframes ${n} { 50% {  border-bottom-style: hidden; }}`, t += `@keyframes ${r} { 50% {  box-shadow: none; }}`, t += `@keyframes ${i} { 0% {  background-color: ${e.cursor.css};  color: ${e.cursorAccent.css}; } 50% {  background-color: inherit;  color: ${e.cursor.css}; }}`, t += `${this._terminalSelector} .${mi}.${_i} .xterm-cursor.xterm-cursor-blink.xterm-cursor-underline { animation: ${n} 1s step-end infinite;}${this._terminalSelector} .${mi}.${_i} .xterm-cursor.xterm-cursor-blink.xterm-cursor-bar { animation: ${r} 1s step-end infinite;}${this._terminalSelector} .${mi}.${_i} .xterm-cursor.xterm-cursor-blink.xterm-cursor-block { animation: ${i} 1s step-end infinite;}${this._terminalSelector} .${mi} .xterm-cursor.xterm-cursor-block { background-color: ${e.cursor.css}; color: ${e.cursorAccent.css};}${this._terminalSelector} .${mi} .xterm-cursor.xterm-cursor-block:not(.xterm-cursor-blink) { background-color: ${e.cursor.css} !important; color: ${e.cursorAccent.css} !important;}${this._terminalSelector} .${mi} .xterm-cursor.xterm-cursor-outline { outline: 1px solid ${e.cursor.css}; outline-offset: -1px;}${this._terminalSelector} .${mi} .xterm-cursor.xterm-cursor-bar { box-shadow: ${this._optionsService.rawOptions.cursorWidth}px 0 0 ${e.cursor.css} inset;}${this._terminalSelector} .${mi} .xterm-cursor.xterm-cursor-underline { border-bottom: 1px ${e.cursor.css}; border-bottom-style: solid; height: calc(100% - 1px);}`, t += `${this._terminalSelector} .${vi} { position: absolute; top: 0; left: 0; z-index: 1; pointer-events: none;}${this._terminalSelector}.focus .${vi} div { position: absolute; background-color: ${e.selectionBackgroundOpaque.css};}${this._terminalSelector} .${vi} div { position: absolute; background-color: ${e.selectionInactiveBackgroundOpaque.css};}`;
		for (let [n, r] of e.ansi.entries()) t += `${this._terminalSelector} .${hi}${n} { color: ${r.css}; }${this._terminalSelector} .${hi}${n}.xterm-dim { color: ${I.multiplyOpacity(r, .5).css}; }${this._terminalSelector} .${gi}${n} { background-color: ${r.css}; }`;
		t += `${this._terminalSelector} .${hi}257 { color: ${I.opaque(e.background).css}; }${this._terminalSelector} .${hi}257.xterm-dim { color: ${I.multiplyOpacity(I.opaque(e.background), .5).css}; }${this._terminalSelector} .${gi}257 { background-color: ${e.foreground.css}; }`, this._themeStyleElement.textContent = t;
	}
	_setDefaultSpacing() {
		let e = this.dimensions.css.cell.width - this._widthCache.get("W", !1, !1);
		this._rowContainer.style.letterSpacing = `${e}px`, this._rowFactory.defaultSpacing = e;
	}
	handleDevicePixelRatioChange() {
		this._updateDimensions(), this._widthCache.clear(), this._setDefaultSpacing();
	}
	_refreshRowElements(e, t) {
		for (let e = this._rowElements.length; e <= t; e++) {
			let e = this._document.createElement("div");
			this._rowContainer.appendChild(e), this._rowElements.push(e);
		}
		for (; this._rowElements.length > t;) this._rowContainer.removeChild(this._rowElements.pop());
	}
	handleResize(e, t) {
		this._refreshRowElements(e, t), this._updateDimensions(), this.handleSelectionChanged(this._selectionRenderModel.selectionStart, this._selectionRenderModel.selectionEnd, this._selectionRenderModel.columnSelectMode);
	}
	handleCharSizeChanged() {
		this._updateDimensions(), this._widthCache.clear(), this._setDefaultSpacing();
	}
	handleBlur() {
		this._rowContainer.classList.remove(_i), this.renderRows(0, this._bufferService.rows - 1);
	}
	handleFocus() {
		this._rowContainer.classList.add(_i), this.renderRows(this._bufferService.buffer.y, this._bufferService.buffer.y);
	}
	handleSelectionChanged(e, t, n) {
		if (this._selectionContainer.replaceChildren(), this._rowFactory.handleSelectionChanged(e, t, n), this.renderRows(0, this._bufferService.rows - 1), !e || !t || (this._selectionRenderModel.update(this._terminal, e, t, n), !this._selectionRenderModel.hasSelection)) return;
		let r = this._selectionRenderModel.viewportStartRow, i = this._selectionRenderModel.viewportEndRow, a = this._selectionRenderModel.viewportCappedStartRow, o = this._selectionRenderModel.viewportCappedEndRow, s = this._document.createDocumentFragment();
		if (n) {
			let n = e[0] > t[0];
			s.appendChild(this._createSelectionElement(a, n ? t[0] : e[0], n ? e[0] : t[0], o - a + 1));
		} else {
			let n = r === a ? e[0] : 0, c = a === i ? t[0] : this._bufferService.cols;
			s.appendChild(this._createSelectionElement(a, n, c));
			let l = o - a - 1;
			if (s.appendChild(this._createSelectionElement(a + 1, 0, this._bufferService.cols, l)), a !== o) {
				let e = i === o ? t[0] : this._bufferService.cols;
				s.appendChild(this._createSelectionElement(o, 0, e));
			}
		}
		this._selectionContainer.appendChild(s);
	}
	_createSelectionElement(e, t, n, r = 1) {
		let i = this._document.createElement("div"), a = t * this.dimensions.css.cell.width, o = this.dimensions.css.cell.width * (n - t);
		return a + o > this.dimensions.css.canvas.width && (o = this.dimensions.css.canvas.width - a), i.style.height = `${r * this.dimensions.css.cell.height}px`, i.style.top = `${e * this.dimensions.css.cell.height}px`, i.style.left = `${a}px`, i.style.width = `${o}px`, i;
	}
	handleCursorMove() {}
	_handleOptionsChanged() {
		this._updateDimensions(), this._injectCss(this._themeService.colors), this._widthCache.setFont(this._optionsService.rawOptions.fontFamily, this._optionsService.rawOptions.fontSize, this._optionsService.rawOptions.fontWeight, this._optionsService.rawOptions.fontWeightBold), this._setDefaultSpacing();
	}
	clear() {
		for (let e of this._rowElements) e.replaceChildren();
	}
	renderRows(e, t) {
		let n = this._bufferService.buffer, r = n.ybase + n.y, i = Math.min(n.x, this._bufferService.cols - 1), a = this._coreService.decPrivateModes.cursorBlink ?? this._optionsService.rawOptions.cursorBlink, o = this._coreService.decPrivateModes.cursorStyle ?? this._optionsService.rawOptions.cursorStyle, s = this._optionsService.rawOptions.cursorInactiveStyle;
		for (let c = e; c <= t; c++) {
			let e = c + n.ydisp, t = this._rowElements[c], l = n.lines.get(e);
			if (!t || !l) break;
			t.replaceChildren(...this._rowFactory.createRow(l, e, e === r, o, s, i, a, this.dimensions.css.cell.width, this._widthCache, -1, -1));
		}
	}
	get _terminalSelector() {
		return `.${pi}${this._terminalClass}`;
	}
	_handleLinkHover(e) {
		this._setCellUnderline(e.x1, e.x2, e.y1, e.y2, e.cols, !0);
	}
	_handleLinkLeave(e) {
		this._setCellUnderline(e.x1, e.x2, e.y1, e.y2, e.cols, !1);
	}
	_setCellUnderline(e, t, n, r, i, a) {
		n < 0 && (e = 0), r < 0 && (t = 0);
		let o = this._bufferService.rows - 1;
		n = Math.max(Math.min(n, o), 0), r = Math.max(Math.min(r, o), 0), i = Math.min(i, this._bufferService.cols);
		let s = this._bufferService.buffer, c = s.ybase + s.y, l = Math.min(s.x, i - 1), u = this._optionsService.rawOptions.cursorBlink, d = this._optionsService.rawOptions.cursorStyle, f = this._optionsService.rawOptions.cursorInactiveStyle;
		for (let o = n; o <= r; ++o) {
			let p = o + s.ydisp, m = this._rowElements[o], h = s.lines.get(p);
			if (!m || !h) break;
			m.replaceChildren(...this._rowFactory.createRow(h, p, p === c, d, f, l, u, this.dimensions.css.cell.width, this._widthCache, a ? o === n ? e : 0 : -1, a ? (o === r ? t : i) - 1 : -1));
		}
	}
};
bi = _([
	v(7, Se),
	v(8, Ae),
	v(9, we),
	v(10, E),
	v(11, be),
	v(12, je),
	v(13, Ie)
], bi);
var xi = class extends O {
	constructor(e, t, n) {
		super(), this._optionsService = n, this.width = 0, this.height = 0, this._onCharSizeChange = this._register(new A()), this.onCharSizeChange = this._onCharSizeChange.event;
		try {
			this._measureStrategy = this._register(new wi(this._optionsService));
		} catch {
			this._measureStrategy = this._register(new Ci(e, t, this._optionsService));
		}
		this._register(this._optionsService.onMultipleOptionChange(["fontFamily", "fontSize"], () => this.measure()));
	}
	get hasValidSize() {
		return this.width > 0 && this.height > 0;
	}
	measure() {
		let e = this._measureStrategy.measure();
		(e.width !== this.width || e.height !== this.height) && (this.width = e.width, this.height = e.height, this._onCharSizeChange.fire());
	}
};
xi = _([v(2, we)], xi);
var Si = class extends O {
	constructor() {
		super(...arguments), this._result = {
			width: 0,
			height: 0
		};
	}
	_validateAndSet(e, t) {
		e !== void 0 && e > 0 && t !== void 0 && t > 0 && (this._result.width = e, this._result.height = t);
	}
}, Ci = class extends Si {
	constructor(e, t, n) {
		super(), this._document = e, this._parentElement = t, this._optionsService = n, this._measureElement = this._document.createElement("span"), this._measureElement.classList.add("xterm-char-measure-element"), this._measureElement.textContent = "W".repeat(32), this._measureElement.setAttribute("aria-hidden", "true"), this._measureElement.style.whiteSpace = "pre", this._measureElement.style.fontKerning = "none", this._parentElement.appendChild(this._measureElement);
	}
	measure() {
		return this._measureElement.style.fontFamily = this._optionsService.rawOptions.fontFamily, this._measureElement.style.fontSize = `${this._optionsService.rawOptions.fontSize}px`, this._validateAndSet(Number(this._measureElement.offsetWidth) / 32, Number(this._measureElement.offsetHeight)), this._result;
	}
}, wi = class extends Si {
	constructor(e) {
		super(), this._optionsService = e, this._canvas = new OffscreenCanvas(100, 100), this._ctx = this._canvas.getContext("2d");
		let t = this._ctx.measureText("W");
		if (!("width" in t && "fontBoundingBoxAscent" in t && "fontBoundingBoxDescent" in t)) throw Error("Required font metrics not supported");
	}
	measure() {
		this._ctx.font = `${this._optionsService.rawOptions.fontSize}px ${this._optionsService.rawOptions.fontFamily}`;
		let e = this._ctx.measureText("W");
		return this._validateAndSet(e.width, e.fontBoundingBoxAscent + e.fontBoundingBoxDescent), this._result;
	}
}, Ti = class extends O {
	constructor(e, t, n) {
		super(), this._textarea = e, this._window = t, this.mainDocument = n, this._isFocused = !1, this._cachedIsFocused = void 0, this._screenDprMonitor = this._register(new Ei(this._window)), this._onDprChange = this._register(new A()), this.onDprChange = this._onDprChange.event, this._onWindowChange = this._register(new A()), this.onWindowChange = this._onWindowChange.event, this._register(this.onWindowChange((e) => this._screenDprMonitor.setWindow(e))), this._register(ft.forward(this._screenDprMonitor.onDprChange, this._onDprChange)), this._register(j(this._textarea, "focus", () => this._isFocused = !0)), this._register(j(this._textarea, "blur", () => this._isFocused = !1));
	}
	get window() {
		return this._window;
	}
	set window(e) {
		this._window !== e && (this._window = e, this._onWindowChange.fire(this._window));
	}
	get dpr() {
		return this.window.devicePixelRatio;
	}
	get isFocused() {
		return this._cachedIsFocused === void 0 && (this._cachedIsFocused = this._isFocused && this._textarea.ownerDocument.hasFocus(), queueMicrotask(() => this._cachedIsFocused = void 0)), this._cachedIsFocused;
	}
}, Ei = class extends O {
	constructor(e) {
		super(), this._parentWindow = e, this._windowResizeListener = this._register(new ot()), this._onDprChange = this._register(new A()), this.onDprChange = this._onDprChange.event, this._outerListener = () => this._setDprAndFireIfDiffers(), this._currentDevicePixelRatio = this._parentWindow.devicePixelRatio, this._updateDpr(), this._setWindowResizeListener(), this._register(D(() => this.clearListener()));
	}
	setWindow(e) {
		this._parentWindow = e, this._setWindowResizeListener(), this._setDprAndFireIfDiffers();
	}
	_setWindowResizeListener() {
		this._windowResizeListener.value = j(this._parentWindow, "resize", () => this._setDprAndFireIfDiffers());
	}
	_setDprAndFireIfDiffers() {
		this._parentWindow.devicePixelRatio !== this._currentDevicePixelRatio && this._onDprChange.fire(this._parentWindow.devicePixelRatio), this._updateDpr();
	}
	_updateDpr() {
		this._outerListener && (this._resolutionMediaMatchList?.removeListener(this._outerListener), this._currentDevicePixelRatio = this._parentWindow.devicePixelRatio, this._resolutionMediaMatchList = this._parentWindow.matchMedia(`screen and (resolution: ${this._parentWindow.devicePixelRatio}dppx)`), this._resolutionMediaMatchList.addListener(this._outerListener));
	}
	clearListener() {
		!this._resolutionMediaMatchList || !this._outerListener || (this._resolutionMediaMatchList.removeListener(this._outerListener), this._resolutionMediaMatchList = void 0, this._outerListener = void 0);
	}
}, Di = class extends O {
	constructor() {
		super(), this.linkProviders = [], this._register(D(() => this.linkProviders.length = 0));
	}
	registerLinkProvider(e) {
		return this.linkProviders.push(e), { dispose: () => {
			let t = this.linkProviders.indexOf(e);
			t !== -1 && this.linkProviders.splice(t, 1);
		} };
	}
};
function Oi(e, t, n) {
	let r = n.getBoundingClientRect(), i = e.getComputedStyle(n), a = parseInt(i.getPropertyValue("padding-left")), o = parseInt(i.getPropertyValue("padding-top"));
	return [t.clientX - r.left - a, t.clientY - r.top - o];
}
function ki(e, t, n, r, i, a, o, s, c) {
	if (!a) return;
	let l = Oi(e, t, n);
	if (l) return l[0] = Math.ceil((l[0] + (c ? o / 2 : 0)) / o), l[1] = Math.ceil(l[1] / s), l[0] = Math.min(Math.max(l[0], 1), r + +!!c), l[1] = Math.min(Math.max(l[1], 1), i), l;
}
var Ai = class {
	constructor(e, t) {
		this._renderService = e, this._charSizeService = t;
	}
	getCoords(e, t, n, r, i) {
		return ki(window, e, t, n, r, this._charSizeService.hasValidSize, this._renderService.dimensions.css.cell.width, this._renderService.dimensions.css.cell.height, i);
	}
	getMouseReportCoords(e, t) {
		let n = Oi(window, e, t);
		if (this._charSizeService.hasValidSize) return n[0] = Math.min(Math.max(n[0], 0), this._renderService.dimensions.css.canvas.width - 1), n[1] = Math.min(Math.max(n[1], 0), this._renderService.dimensions.css.canvas.height - 1), {
			col: Math.floor(n[0] / this._renderService.dimensions.css.cell.width),
			row: Math.floor(n[1] / this._renderService.dimensions.css.cell.height),
			x: Math.floor(n[0]),
			y: Math.floor(n[1])
		};
	}
};
Ai = _([v(0, Ne), v(1, Ae)], Ai);
var ji = class {
	constructor(e, t) {
		this._renderCallback = e, this._coreBrowserService = t, this._refreshCallbacks = [];
	}
	dispose() {
		this._animationFrame &&= (this._coreBrowserService.window.cancelAnimationFrame(this._animationFrame), void 0);
	}
	addRefreshCallback(e) {
		return this._refreshCallbacks.push(e), this._animationFrame ||= this._coreBrowserService.window.requestAnimationFrame(() => this._innerRefresh()), this._animationFrame;
	}
	refresh(e, t, n) {
		this._rowCount = n, e = e === void 0 ? 0 : e, t = t === void 0 ? this._rowCount - 1 : t, this._rowStart = this._rowStart === void 0 ? e : Math.min(this._rowStart, e), this._rowEnd = this._rowEnd === void 0 ? t : Math.max(this._rowEnd, t), !this._animationFrame && (this._animationFrame = this._coreBrowserService.window.requestAnimationFrame(() => this._innerRefresh()));
	}
	_innerRefresh() {
		if (this._animationFrame = void 0, this._rowStart === void 0 || this._rowEnd === void 0 || this._rowCount === void 0) {
			this._runRefreshCallbacks();
			return;
		}
		let e = Math.max(this._rowStart, 0), t = Math.min(this._rowEnd, this._rowCount - 1);
		this._rowStart = void 0, this._rowEnd = void 0, this._renderCallback(e, t), this._runRefreshCallbacks();
	}
	_runRefreshCallbacks() {
		for (let e of this._refreshCallbacks) e(0);
		this._refreshCallbacks = [];
	}
}, Mi = {};
g(Mi, {
	getSafariVersion: () => zi,
	isChromeOS: () => Gi,
	isFirefox: () => Ii,
	isIpad: () => Vi,
	isIphone: () => Hi,
	isLegacyEdge: () => Li,
	isLinux: () => Wi,
	isMac: () => Bi,
	isNode: () => Ni,
	isSafari: () => Ri,
	isWindows: () => Ui
});
var Ni = typeof process < "u" && "title" in process, Pi = Ni ? "node" : navigator.userAgent, Fi = Ni ? "node" : navigator.platform, Ii = Pi.includes("Firefox"), Li = Pi.includes("Edge"), Ri = /^((?!chrome|android).)*safari/i.test(Pi);
function zi() {
	if (!Ri) return 0;
	let e = Pi.match(/Version\/(\d+)/);
	return e === null || e.length < 2 ? 0 : parseInt(e[1]);
}
var Bi = [
	"Macintosh",
	"MacIntel",
	"MacPPC",
	"Mac68K"
].includes(Fi), Vi = Fi === "iPad", Hi = Fi === "iPhone", Ui = [
	"Windows",
	"Win16",
	"Win32",
	"WinCE"
].includes(Fi), Wi = Fi.indexOf("Linux") >= 0, Gi = /\bCrOS\b/.test(Pi), Ki = class {
	constructor() {
		this._tasks = [], this._i = 0;
	}
	enqueue(e) {
		this._tasks.push(e), this._start();
	}
	flush() {
		for (; this._i < this._tasks.length;) this._tasks[this._i]() || this._i++;
		this.clear();
	}
	clear() {
		this._idleCallback &&= (this._cancelCallback(this._idleCallback), void 0), this._i = 0, this._tasks.length = 0;
	}
	_start() {
		this._idleCallback ||= this._requestCallback(this._process.bind(this));
	}
	_process(e) {
		this._idleCallback = void 0;
		let t = 0, n = 0, r = e.timeRemaining(), i = 0;
		for (; this._i < this._tasks.length;) {
			if (t = performance.now(), this._tasks[this._i]() || this._i++, t = Math.max(1, performance.now() - t), n = Math.max(t, n), i = e.timeRemaining(), n * 1.5 > i) {
				r - t < -20 && console.warn(`task queue exceeded allotted deadline by ${Math.abs(Math.round(r - t))}ms`), this._start();
				return;
			}
			r = i;
		}
		this.clear();
	}
}, qi = class extends Ki {
	_requestCallback(e) {
		return setTimeout(() => e(this._createDeadline(16)));
	}
	_cancelCallback(e) {
		clearTimeout(e);
	}
	_createDeadline(e) {
		let t = performance.now() + e;
		return { timeRemaining: () => Math.max(0, t - performance.now()) };
	}
}, Ji = class extends Ki {
	_requestCallback(e) {
		return requestIdleCallback(e);
	}
	_cancelCallback(e) {
		cancelIdleCallback(e);
	}
}, Yi = !Ni && "requestIdleCallback" in window ? Ji : qi, Xi = class {
	constructor() {
		this._queue = new Yi();
	}
	set(e) {
		this._queue.clear(), this._queue.enqueue(e);
	}
	flush() {
		this._queue.flush();
	}
}, Zi = class extends O {
	constructor(e, t, n, r, i, a, o, s, c) {
		super(), this._rowCount = e, this._optionsService = n, this._charSizeService = r, this._coreService = i, this._coreBrowserService = s, this._renderer = this._register(new ot()), this._pausedResizeTask = new Xi(), this._observerDisposable = this._register(new ot()), this._isPaused = !1, this._needsFullRefresh = !1, this._isNextRenderRedrawOnly = !0, this._needsSelectionRefresh = !1, this._canvasWidth = 0, this._canvasHeight = 0, this._selectionState = {
			start: void 0,
			end: void 0,
			columnSelectMode: !1
		}, this._onDimensionsChange = this._register(new A()), this.onDimensionsChange = this._onDimensionsChange.event, this._onRenderedViewportChange = this._register(new A()), this.onRenderedViewportChange = this._onRenderedViewportChange.event, this._onRender = this._register(new A()), this.onRender = this._onRender.event, this._onRefreshRequest = this._register(new A()), this.onRefreshRequest = this._onRefreshRequest.event, this._renderDebouncer = new ji((e, t) => this._renderRows(e, t), this._coreBrowserService), this._register(this._renderDebouncer), this._syncOutputHandler = new Qi(this._coreBrowserService, this._coreService, () => this._fullRefresh()), this._register(D(() => this._syncOutputHandler.dispose())), this._register(this._coreBrowserService.onDprChange(() => this.handleDevicePixelRatioChange())), this._register(o.onResize(() => this._fullRefresh())), this._register(o.buffers.onBufferActivate(() => this._renderer.value?.clear())), this._register(this._optionsService.onOptionChange(() => this._handleOptionsChanged())), this._register(this._charSizeService.onCharSizeChange(() => this.handleCharSizeChanged())), this._register(a.onDecorationRegistered(() => this._fullRefresh())), this._register(a.onDecorationRemoved(() => this._fullRefresh())), this._register(this._optionsService.onMultipleOptionChange([
			"customGlyphs",
			"drawBoldTextInBrightColors",
			"letterSpacing",
			"lineHeight",
			"fontFamily",
			"fontSize",
			"fontWeight",
			"fontWeightBold",
			"minimumContrastRatio",
			"rescaleOverlappingGlyphs"
		], () => {
			this.clear(), this.handleResize(o.cols, o.rows), this._fullRefresh();
		})), this._register(this._optionsService.onMultipleOptionChange(["cursorBlink", "cursorStyle"], () => this.refreshRows(o.buffer.y, o.buffer.y, !0))), this._register(c.onChangeColors(() => this._fullRefresh())), this._registerIntersectionObserver(this._coreBrowserService.window, t), this._register(this._coreBrowserService.onWindowChange((e) => this._registerIntersectionObserver(e, t)));
	}
	get dimensions() {
		return this._renderer.value.dimensions;
	}
	_registerIntersectionObserver(e, t) {
		if ("IntersectionObserver" in e) {
			let n = new e.IntersectionObserver((e) => this._handleIntersectionChange(e[e.length - 1]), { threshold: 0 });
			n.observe(t), this._observerDisposable.value = D(() => n.disconnect());
		}
	}
	_handleIntersectionChange(e) {
		this._isPaused = e.isIntersecting === void 0 ? e.intersectionRatio === 0 : !e.isIntersecting, !this._isPaused && !this._charSizeService.hasValidSize && this._charSizeService.measure(), !this._isPaused && this._needsFullRefresh && (this._pausedResizeTask.flush(), this.refreshRows(0, this._rowCount - 1), this._needsFullRefresh = !1);
	}
	refreshRows(e, t, n = !1) {
		if (this._isPaused) {
			this._needsFullRefresh = !0;
			return;
		}
		if (this._coreService.decPrivateModes.synchronizedOutput) {
			this._syncOutputHandler.bufferRows(e, t);
			return;
		}
		let r = this._syncOutputHandler.flush();
		r && (e = Math.min(e, r.start), t = Math.max(t, r.end)), n || (this._isNextRenderRedrawOnly = !1), this._renderDebouncer.refresh(e, t, this._rowCount);
	}
	_renderRows(e, t) {
		if (this._renderer.value) {
			if (this._coreService.decPrivateModes.synchronizedOutput) {
				this._syncOutputHandler.bufferRows(e, t);
				return;
			}
			e = Math.min(e, this._rowCount - 1), t = Math.min(t, this._rowCount - 1), this._renderer.value.renderRows(e, t), this._needsSelectionRefresh &&= (this._renderer.value.handleSelectionChanged(this._selectionState.start, this._selectionState.end, this._selectionState.columnSelectMode), !1), this._isNextRenderRedrawOnly || this._onRenderedViewportChange.fire({
				start: e,
				end: t
			}), this._onRender.fire({
				start: e,
				end: t
			}), this._isNextRenderRedrawOnly = !0;
		}
	}
	resize(e, t) {
		this._rowCount = t, this._fireOnCanvasResize();
	}
	_handleOptionsChanged() {
		this._renderer.value && (this.refreshRows(0, this._rowCount - 1), this._fireOnCanvasResize());
	}
	_fireOnCanvasResize() {
		this._renderer.value && (this._renderer.value.dimensions.css.canvas.width === this._canvasWidth && this._renderer.value.dimensions.css.canvas.height === this._canvasHeight || this._onDimensionsChange.fire(this._renderer.value.dimensions));
	}
	hasRenderer() {
		return !!this._renderer.value;
	}
	setRenderer(e) {
		this._renderer.value = e, this._renderer.value && (this._renderer.value.onRequestRedraw((e) => this.refreshRows(e.start, e.end, !0)), this._needsSelectionRefresh = !0, this._fullRefresh());
	}
	addRefreshCallback(e) {
		return this._renderDebouncer.addRefreshCallback(e);
	}
	_fullRefresh() {
		this._isPaused ? this._needsFullRefresh = !0 : this.refreshRows(0, this._rowCount - 1);
	}
	clearTextureAtlas() {
		this._renderer.value && (this._renderer.value.clearTextureAtlas?.(), this._fullRefresh());
	}
	handleDevicePixelRatioChange() {
		this._charSizeService.measure(), this._renderer.value && (this._renderer.value.handleDevicePixelRatioChange(), this.refreshRows(0, this._rowCount - 1));
	}
	handleResize(e, t) {
		this._renderer.value && (this._isPaused ? this._pausedResizeTask.set(() => this._renderer.value?.handleResize(e, t)) : this._renderer.value.handleResize(e, t), this._fullRefresh());
	}
	handleCharSizeChanged() {
		this._renderer.value?.handleCharSizeChanged();
	}
	handleBlur() {
		this._renderer.value?.handleBlur();
	}
	handleFocus() {
		this._renderer.value?.handleFocus();
	}
	handleSelectionChanged(e, t, n) {
		this._selectionState.start = e, this._selectionState.end = t, this._selectionState.columnSelectMode = n, this._renderer.value?.handleSelectionChanged(e, t, n);
	}
	handleCursorMove() {
		this._renderer.value?.handleCursorMove();
	}
	clear() {
		this._renderer.value?.clear();
	}
};
Zi = _([
	v(2, we),
	v(3, Ae),
	v(4, be),
	v(5, De),
	v(6, E),
	v(7, je),
	v(8, Ie)
], Zi);
var Qi = class {
	constructor(e, t, n) {
		this._coreBrowserService = e, this._coreService = t, this._onTimeout = n, this._start = 0, this._end = 0, this._isBuffering = !1;
	}
	bufferRows(e, t) {
		this._isBuffering ? (this._start = Math.min(this._start, e), this._end = Math.max(this._end, t)) : (this._start = e, this._end = t, this._isBuffering = !0), this._timeout === void 0 && (this._timeout = this._coreBrowserService.window.setTimeout(() => {
			this._timeout = void 0, this._coreService.decPrivateModes.synchronizedOutput = !1, this._onTimeout();
		}, 1e3));
	}
	flush() {
		if (this._timeout !== void 0 && (this._coreBrowserService.window.clearTimeout(this._timeout), this._timeout = void 0), !this._isBuffering) return;
		let e = {
			start: this._start,
			end: this._end
		};
		return this._isBuffering = !1, e;
	}
	dispose() {
		this._timeout !== void 0 && (this._coreBrowserService.window.clearTimeout(this._timeout), this._timeout = void 0);
	}
};
function $i(e, t, n, r) {
	let i = n.buffer.x, a = n.buffer.y;
	if (!n.buffer.hasScrollback) return na(i, a, e, t, n, r) + ra(a, t, n, r) + ia(i, a, e, t, n, r);
	let o;
	if (a === t) return o = i > e ? "D" : "C", da(Math.abs(i - e), ua(o, r));
	o = a > t ? "D" : "C";
	let s = Math.abs(a - t);
	return da(ta(a > t ? e : i, n) + (s - 1) * n.cols + 1 + ea(a > t ? i : e, n), ua(o, r));
}
function ea(e, t) {
	return e - 1;
}
function ta(e, t) {
	return t.cols - e;
}
function na(e, t, n, r, i, a) {
	return ra(t, r, i, a).length === 0 ? "" : da(la(e, t, e, t - oa(t, i), !1, i).length, ua("D", a));
}
function ra(e, t, n, r) {
	let i = e - oa(e, n), a = t - oa(t, n);
	return da(Math.abs(i - a) - aa(e, t, n), ua(ca(e, t), r));
}
function ia(e, t, n, r, i, a) {
	let o;
	o = ra(t, r, i, a).length > 0 ? r - oa(r, i) : t;
	let s = r, c = sa(e, t, n, r, i, a);
	return da(la(e, o, n, s, c === "C", i).length, ua(c, a));
}
function aa(e, t, n) {
	let r = 0, i = e - oa(e, n), a = t - oa(t, n);
	for (let o = 0; o < Math.abs(i - a); o++) {
		let a = ca(e, t) === "A" ? -1 : 1;
		n.buffer.lines.get(i + a * o)?.isWrapped && r++;
	}
	return r;
}
function oa(e, t) {
	let n = 0, r = t.buffer.lines.get(e), i = r?.isWrapped;
	for (; i && e >= 0 && e < t.rows;) n++, r = t.buffer.lines.get(--e), i = r?.isWrapped;
	return n;
}
function sa(e, t, n, r, i, a) {
	let o;
	return o = ra(n, r, i, a).length > 0 ? r - oa(r, i) : t, e < n && o <= r || e >= n && o < r ? "C" : "D";
}
function ca(e, t) {
	return e > t ? "A" : "B";
}
function la(e, t, n, r, i, a) {
	let o = e, s = t, c = "";
	for (; (o !== n || s !== r) && s >= 0 && s < a.buffer.lines.length;) o += i ? 1 : -1, i && o > a.cols - 1 ? (c += a.buffer.translateBufferLineToString(s, !1, e, o), o = 0, e = 0, s++) : !i && o < 0 && (c += a.buffer.translateBufferLineToString(s, !1, 0, e + 1), o = a.cols - 1, e = o, s--);
	return c + a.buffer.translateBufferLineToString(s, !1, e, o);
}
function ua(e, t) {
	let n = t ? "O" : "[";
	return M.ESC + n + e;
}
function da(e, t) {
	e = Math.floor(e);
	let n = "";
	for (let r = 0; r < e; r++) n += t;
	return n;
}
var fa = class {
	constructor(e) {
		this._bufferService = e, this.isSelectAllActive = !1, this.selectionStartLength = 0;
	}
	clearSelection() {
		this.selectionStart = void 0, this.selectionEnd = void 0, this.isSelectAllActive = !1, this.selectionStartLength = 0;
	}
	get finalSelectionStart() {
		return this.isSelectAllActive ? [0, 0] : !this.selectionEnd || !this.selectionStart ? this.selectionStart : this.areSelectionValuesReversed() ? this.selectionEnd : this.selectionStart;
	}
	get finalSelectionEnd() {
		if (this.isSelectAllActive) return [this._bufferService.cols, this._bufferService.buffer.ybase + this._bufferService.rows - 1];
		if (this.selectionStart) {
			if (!this.selectionEnd || this.areSelectionValuesReversed()) {
				let e = this.selectionStart[0] + this.selectionStartLength;
				return e > this._bufferService.cols ? e % this._bufferService.cols === 0 ? [this._bufferService.cols, this.selectionStart[1] + Math.floor(e / this._bufferService.cols) - 1] : [e % this._bufferService.cols, this.selectionStart[1] + Math.floor(e / this._bufferService.cols)] : [e, this.selectionStart[1]];
			}
			if (this.selectionStartLength && this.selectionEnd[1] === this.selectionStart[1]) {
				let e = this.selectionStart[0] + this.selectionStartLength;
				return e > this._bufferService.cols ? [e % this._bufferService.cols, this.selectionStart[1] + Math.floor(e / this._bufferService.cols)] : [Math.max(e, this.selectionEnd[0]), this.selectionEnd[1]];
			}
			return this.selectionEnd;
		}
	}
	areSelectionValuesReversed() {
		let e = this.selectionStart, t = this.selectionEnd;
		return !e || !t ? !1 : e[1] > t[1] || e[1] === t[1] && e[0] > t[0];
	}
	handleTrim(e) {
		return this.selectionStart && (this.selectionStart[1] -= e), this.selectionEnd && (this.selectionEnd[1] -= e), this.selectionEnd && this.selectionEnd[1] < 0 ? (this.clearSelection(), !0) : (this.selectionStart && this.selectionStart[1] < 0 && (this.selectionStart[1] = 0), !1);
	}
};
function pa(e, t) {
	if (e.start.y > e.end.y) throw Error(`Buffer range end (${e.end.x}, ${e.end.y}) cannot be before start (${e.start.x}, ${e.start.y})`);
	return t * (e.end.y - e.start.y) + (e.end.x - e.start.x + 1);
}
var ma = 50, ha = 15, ga = 50, _a = 500, va = /* @__PURE__ */ RegExp("\xA0", "g"), ya = class extends O {
	constructor(e, t, n, r, i, a, o, s, c) {
		super(), this._element = e, this._screenElement = t, this._linkifier = n, this._bufferService = r, this._coreService = i, this._mouseService = a, this._optionsService = o, this._renderService = s, this._coreBrowserService = c, this._dragScrollAmount = 0, this._enabled = !0, this._workCell = new pe(), this._mouseDownTimeStamp = 0, this._oldHasSelection = !1, this._oldSelectionStart = void 0, this._oldSelectionEnd = void 0, this._onLinuxMouseSelection = this._register(new A()), this.onLinuxMouseSelection = this._onLinuxMouseSelection.event, this._onRedrawRequest = this._register(new A()), this.onRequestRedraw = this._onRedrawRequest.event, this._onSelectionChange = this._register(new A()), this.onSelectionChange = this._onSelectionChange.event, this._onRequestScrollLines = this._register(new A()), this.onRequestScrollLines = this._onRequestScrollLines.event, this._mouseMoveListener = (e) => this._handleMouseMove(e), this._mouseUpListener = (e) => this._handleMouseUp(e), this._coreService.onUserInput(() => {
			this.hasSelection && this.clearSelection();
		}), this._trimListener = this._bufferService.buffer.lines.onTrim((e) => this._handleTrim(e)), this._register(this._bufferService.buffers.onBufferActivate((e) => this._handleBufferActivate(e))), this.enable(), this._model = new fa(this._bufferService), this._activeSelectionMode = 0, this._register(D(() => {
			this._removeMouseDownListeners();
		})), this._register(this._bufferService.onResize((e) => {
			e.rowsChanged && this.clearSelection();
		}));
	}
	reset() {
		this.clearSelection();
	}
	disable() {
		this.clearSelection(), this._enabled = !1;
	}
	enable() {
		this._enabled = !0;
	}
	get selectionStart() {
		return this._model.finalSelectionStart;
	}
	get selectionEnd() {
		return this._model.finalSelectionEnd;
	}
	get hasSelection() {
		let e = this._model.finalSelectionStart, t = this._model.finalSelectionEnd;
		return !e || !t ? !1 : e[0] !== t[0] || e[1] !== t[1];
	}
	get selectionText() {
		let e = this._model.finalSelectionStart, t = this._model.finalSelectionEnd;
		if (!e || !t) return "";
		let n = this._bufferService.buffer, r = [];
		if (this._activeSelectionMode === 3) {
			if (e[0] === t[0]) return "";
			let i = e[0] < t[0] ? e[0] : t[0], a = e[0] < t[0] ? t[0] : e[0];
			for (let o = e[1]; o <= t[1]; o++) {
				let e = n.translateBufferLineToString(o, !0, i, a);
				r.push(e);
			}
		} else {
			let i = e[1] === t[1] ? t[0] : void 0;
			r.push(n.translateBufferLineToString(e[1], !0, e[0], i));
			for (let i = e[1] + 1; i <= t[1] - 1; i++) {
				let e = n.lines.get(i), t = n.translateBufferLineToString(i, !0);
				e?.isWrapped ? r[r.length - 1] += t : r.push(t);
			}
			if (e[1] !== t[1]) {
				let e = n.lines.get(t[1]), i = n.translateBufferLineToString(t[1], !0, 0, t[0]);
				e && e.isWrapped ? r[r.length - 1] += i : r.push(i);
			}
		}
		return r.map((e) => e.replace(va, " ")).join(Ui ? "\r\n" : "\n");
	}
	clearSelection() {
		this._model.clearSelection(), this._removeMouseDownListeners(), this.refresh(), this._onSelectionChange.fire();
	}
	refresh(e) {
		this._refreshAnimationFrame ||= this._coreBrowserService.window.requestAnimationFrame(() => this._refresh()), Wi && e && this.selectionText.length && this._onLinuxMouseSelection.fire(this.selectionText);
	}
	_refresh() {
		this._refreshAnimationFrame = void 0, this._onRedrawRequest.fire({
			start: this._model.finalSelectionStart,
			end: this._model.finalSelectionEnd,
			columnSelectMode: this._activeSelectionMode === 3
		});
	}
	_isClickInSelection(e) {
		let t = this._getMouseBufferCoords(e), n = this._model.finalSelectionStart, r = this._model.finalSelectionEnd;
		return !n || !r || !t ? !1 : this._areCoordsInSelection(t, n, r);
	}
	isCellInSelection(e, t) {
		let n = this._model.finalSelectionStart, r = this._model.finalSelectionEnd;
		return !n || !r ? !1 : this._areCoordsInSelection([e, t], n, r);
	}
	_areCoordsInSelection(e, t, n) {
		return e[1] > t[1] && e[1] < n[1] || t[1] === n[1] && e[1] === t[1] && e[0] >= t[0] && e[0] < n[0] || t[1] < n[1] && e[1] === n[1] && e[0] < n[0] || t[1] < n[1] && e[1] === t[1] && e[0] >= t[0];
	}
	_selectWordAtCursor(e, t) {
		let n = this._linkifier.currentLink?.link?.range;
		if (n) return this._model.selectionStart = [n.start.x - 1, n.start.y - 1], this._model.selectionStartLength = pa(n, this._bufferService.cols), this._model.selectionEnd = void 0, !0;
		let r = this._getMouseBufferCoords(e);
		return r ? (this._selectWordAt(r, t), this._model.selectionEnd = void 0, !0) : !1;
	}
	selectAll() {
		this._model.isSelectAllActive = !0, this.refresh(), this._onSelectionChange.fire();
	}
	selectLines(e, t) {
		this._model.clearSelection(), e = Math.max(e, 0), t = Math.min(t, this._bufferService.buffer.lines.length - 1), this._model.selectionStart = [0, e], this._model.selectionEnd = [this._bufferService.cols, t], this.refresh(), this._onSelectionChange.fire();
	}
	_handleTrim(e) {
		this._model.handleTrim(e) && this.refresh();
	}
	_getMouseBufferCoords(e) {
		let t = this._mouseService.getCoords(e, this._screenElement, this._bufferService.cols, this._bufferService.rows, !0);
		if (t) return t[0]--, t[1]--, t[1] += this._bufferService.buffer.ydisp, t;
	}
	_getMouseEventScrollAmount(e) {
		let t = Oi(this._coreBrowserService.window, e, this._screenElement)[1], n = this._renderService.dimensions.css.canvas.height;
		return t >= 0 && t <= n ? 0 : (t > n && (t -= n), t = Math.min(Math.max(t, -ma), ma), t /= ma, t / Math.abs(t) + Math.round(t * (ha - 1)));
	}
	shouldForceSelection(e) {
		return Bi ? e.altKey && this._optionsService.rawOptions.macOptionClickForcesSelection : e.shiftKey;
	}
	handleMouseDown(e) {
		if (this._mouseDownTimeStamp = e.timeStamp, !(e.button === 2 && this.hasSelection) && e.button === 0) {
			if (!this._enabled) {
				if (!this.shouldForceSelection(e)) return;
				e.stopPropagation();
			}
			e.preventDefault(), this._dragScrollAmount = 0, this._enabled && e.shiftKey ? this._handleIncrementalClick(e) : e.detail === 1 ? this._handleSingleClick(e) : e.detail === 2 ? this._handleDoubleClick(e) : e.detail === 3 && this._handleTripleClick(e), this._addMouseDownListeners(), this.refresh(!0);
		}
	}
	_addMouseDownListeners() {
		this._screenElement.ownerDocument && (this._screenElement.ownerDocument.addEventListener("mousemove", this._mouseMoveListener), this._screenElement.ownerDocument.addEventListener("mouseup", this._mouseUpListener)), this._dragScrollIntervalTimer = this._coreBrowserService.window.setInterval(() => this._dragScroll(), ga);
	}
	_removeMouseDownListeners() {
		this._screenElement.ownerDocument && (this._screenElement.ownerDocument.removeEventListener("mousemove", this._mouseMoveListener), this._screenElement.ownerDocument.removeEventListener("mouseup", this._mouseUpListener)), this._coreBrowserService.window.clearInterval(this._dragScrollIntervalTimer), this._dragScrollIntervalTimer = void 0;
	}
	_handleIncrementalClick(e) {
		this._model.selectionStart && (this._model.selectionEnd = this._getMouseBufferCoords(e));
	}
	_handleSingleClick(e) {
		if (this._model.selectionStartLength = 0, this._model.isSelectAllActive = !1, this._activeSelectionMode = this.shouldColumnSelect(e) ? 3 : 0, this._model.selectionStart = this._getMouseBufferCoords(e), !this._model.selectionStart) return;
		this._model.selectionEnd = void 0;
		let t = this._bufferService.buffer.lines.get(this._model.selectionStart[1]);
		t && t.length !== this._model.selectionStart[0] && t.hasWidth(this._model.selectionStart[0]) === 0 && this._model.selectionStart[0]++;
	}
	_handleDoubleClick(e) {
		this._selectWordAtCursor(e, !0) && (this._activeSelectionMode = 1);
	}
	_handleTripleClick(e) {
		let t = this._getMouseBufferCoords(e);
		t && (this._activeSelectionMode = 2, this._selectLineAt(t[1]));
	}
	shouldColumnSelect(e) {
		return e.altKey && !(Bi && this._optionsService.rawOptions.macOptionClickForcesSelection);
	}
	_handleMouseMove(e) {
		if (e.stopImmediatePropagation(), !this._model.selectionStart) return;
		let t = this._model.selectionEnd ? [this._model.selectionEnd[0], this._model.selectionEnd[1]] : null;
		if (this._model.selectionEnd = this._getMouseBufferCoords(e), !this._model.selectionEnd) {
			this.refresh(!0);
			return;
		}
		this._activeSelectionMode === 2 ? this._model.selectionEnd[1] < this._model.selectionStart[1] ? this._model.selectionEnd[0] = 0 : this._model.selectionEnd[0] = this._bufferService.cols : this._activeSelectionMode === 1 && this._selectToWordAt(this._model.selectionEnd), this._dragScrollAmount = this._getMouseEventScrollAmount(e), this._activeSelectionMode !== 3 && (this._dragScrollAmount > 0 ? this._model.selectionEnd[0] = this._bufferService.cols : this._dragScrollAmount < 0 && (this._model.selectionEnd[0] = 0));
		let n = this._bufferService.buffer;
		if (this._model.selectionEnd[1] < n.lines.length) {
			let e = n.lines.get(this._model.selectionEnd[1]);
			e && e.hasWidth(this._model.selectionEnd[0]) === 0 && this._model.selectionEnd[0] < this._bufferService.cols && this._model.selectionEnd[0]++;
		}
		(!t || t[0] !== this._model.selectionEnd[0] || t[1] !== this._model.selectionEnd[1]) && this.refresh(!0);
	}
	_dragScroll() {
		if (this._model.selectionEnd && this._model.selectionStart && this._dragScrollAmount) {
			this._onRequestScrollLines.fire({
				amount: this._dragScrollAmount,
				suppressScrollEvent: !1
			});
			let e = this._bufferService.buffer;
			this._dragScrollAmount > 0 ? (this._activeSelectionMode !== 3 && (this._model.selectionEnd[0] = this._bufferService.cols), this._model.selectionEnd[1] = Math.min(e.ydisp + this._bufferService.rows, e.lines.length - 1)) : (this._activeSelectionMode !== 3 && (this._model.selectionEnd[0] = 0), this._model.selectionEnd[1] = e.ydisp), this.refresh();
		}
	}
	_handleMouseUp(e) {
		let t = e.timeStamp - this._mouseDownTimeStamp;
		if (this._removeMouseDownListeners(), this.selectionText.length <= 1 && t < _a && e.altKey && this._optionsService.rawOptions.altClickMovesCursor) {
			if (this._bufferService.buffer.ybase === this._bufferService.buffer.ydisp) {
				let t = this._mouseService.getCoords(e, this._element, this._bufferService.cols, this._bufferService.rows, !1);
				if (t && t[0] !== void 0 && t[1] !== void 0) {
					let e = $i(t[0] - 1, t[1] - 1, this._bufferService, this._coreService.decPrivateModes.applicationCursorKeys);
					this._coreService.triggerDataEvent(e, !0);
				}
			}
		} else this._fireEventIfSelectionChanged();
	}
	_fireEventIfSelectionChanged() {
		let e = this._model.finalSelectionStart, t = this._model.finalSelectionEnd, n = !!e && !!t && (e[0] !== t[0] || e[1] !== t[1]);
		n ? !e || !t || (!this._oldSelectionStart || !this._oldSelectionEnd || e[0] !== this._oldSelectionStart[0] || e[1] !== this._oldSelectionStart[1] || t[0] !== this._oldSelectionEnd[0] || t[1] !== this._oldSelectionEnd[1]) && this._fireOnSelectionChange(e, t, n) : this._oldHasSelection && this._fireOnSelectionChange(e, t, n);
	}
	_fireOnSelectionChange(e, t, n) {
		this._oldSelectionStart = e, this._oldSelectionEnd = t, this._oldHasSelection = n, this._onSelectionChange.fire();
	}
	_handleBufferActivate(e) {
		this.clearSelection(), this._trimListener.dispose(), this._trimListener = e.activeBuffer.lines.onTrim((e) => this._handleTrim(e));
	}
	_convertViewportColToCharacterIndex(e, t) {
		let n = t;
		for (let r = 0; t >= r; r++) {
			let i = e.loadCell(r, this._workCell).getChars().length;
			this._workCell.getWidth() === 0 ? n-- : i > 1 && t !== r && (n += i - 1);
		}
		return n;
	}
	setSelection(e, t, n) {
		this._model.clearSelection(), this._removeMouseDownListeners(), this._model.selectionStart = [e, t], this._model.selectionStartLength = n, this.refresh(), this._fireEventIfSelectionChanged();
	}
	rightClickSelect(e) {
		this._isClickInSelection(e) || (this._selectWordAtCursor(e, !1) && this.refresh(!0), this._fireEventIfSelectionChanged());
	}
	_getWordAt(e, t, n = !0, r = !0) {
		if (e[0] >= this._bufferService.cols) return;
		let i = this._bufferService.buffer, a = i.lines.get(e[1]);
		if (!a) return;
		let o = i.translateBufferLineToString(e[1], !1), s = this._convertViewportColToCharacterIndex(a, e[0]), c = s, l = e[0] - s, u = 0, d = 0, f = 0, p = 0;
		if (o.charAt(s) === " ") {
			for (; s > 0 && o.charAt(s - 1) === " ";) s--;
			for (; c < o.length && o.charAt(c + 1) === " ";) c++;
		} else {
			let t = e[0], n = e[0];
			a.getWidth(t) === 0 && (u++, t--), a.getWidth(n) === 2 && (d++, n++);
			let r = a.getString(n).length;
			for (r > 1 && (p += r - 1, c += r - 1); t > 0 && s > 0 && !this._isCharWordSeparator(a.loadCell(t - 1, this._workCell));) {
				a.loadCell(t - 1, this._workCell);
				let e = this._workCell.getChars().length;
				this._workCell.getWidth() === 0 ? (u++, t--) : e > 1 && (f += e - 1, s -= e - 1), s--, t--;
			}
			for (; n < a.length && c + 1 < o.length && !this._isCharWordSeparator(a.loadCell(n + 1, this._workCell));) {
				a.loadCell(n + 1, this._workCell);
				let e = this._workCell.getChars().length;
				this._workCell.getWidth() === 2 ? (d++, n++) : e > 1 && (p += e - 1, c += e - 1), c++, n++;
			}
		}
		c++;
		let m = s + l - u + f, h = Math.min(this._bufferService.cols, c - s + u + d - f - p);
		if (t || o.slice(s, c).trim() !== "") {
			if (n && m === 0 && a.getCodePoint(0) !== 32) {
				let t = i.lines.get(e[1] - 1);
				if (t && a.isWrapped && t.getCodePoint(this._bufferService.cols - 1) !== 32) {
					let t = this._getWordAt([this._bufferService.cols - 1, e[1] - 1], !1, !0, !1);
					if (t) {
						let e = this._bufferService.cols - t.start;
						m -= e, h += e;
					}
				}
			}
			if (r && m + h === this._bufferService.cols && a.getCodePoint(this._bufferService.cols - 1) !== 32) {
				let t = i.lines.get(e[1] + 1);
				if (t?.isWrapped && t.getCodePoint(0) !== 32) {
					let t = this._getWordAt([0, e[1] + 1], !1, !1, !0);
					t && (h += t.length);
				}
			}
			return {
				start: m,
				length: h
			};
		}
	}
	_selectWordAt(e, t) {
		let n = this._getWordAt(e, t);
		if (n) {
			for (; n.start < 0;) n.start += this._bufferService.cols, e[1]--;
			this._model.selectionStart = [n.start, e[1]], this._model.selectionStartLength = n.length;
		}
	}
	_selectToWordAt(e) {
		let t = this._getWordAt(e, !0);
		if (t) {
			let n = e[1];
			for (; t.start < 0;) t.start += this._bufferService.cols, n--;
			if (!this._model.areSelectionValuesReversed()) for (; t.start + t.length > this._bufferService.cols;) t.length -= this._bufferService.cols, n++;
			this._model.selectionEnd = [this._model.areSelectionValuesReversed() ? t.start : t.start + t.length, n];
		}
	}
	_isCharWordSeparator(e) {
		return e.getWidth() !== 0 && this._optionsService.rawOptions.wordSeparator.indexOf(e.getChars()) >= 0;
	}
	_selectLineAt(e) {
		let t = this._bufferService.buffer.getWrappedRangeForLine(e), n = {
			start: {
				x: 0,
				y: t.first
			},
			end: {
				x: this._bufferService.cols - 1,
				y: t.last
			}
		};
		this._model.selectionStart = [0, t.first], this._model.selectionEnd = void 0, this._model.selectionStartLength = pa(n, this._bufferService.cols);
	}
};
ya = _([
	v(3, E),
	v(4, be),
	v(5, Me),
	v(6, we),
	v(7, Ne),
	v(8, je)
], ya);
var ba = class {
	constructor() {
		this._data = {};
	}
	set(e, t, n) {
		this._data[e] || (this._data[e] = {}), this._data[e][t] = n;
	}
	get(e, t) {
		return this._data[e] ? this._data[e][t] : void 0;
	}
	clear() {
		this._data = {};
	}
}, xa = class {
	constructor() {
		this._color = new ba(), this._css = new ba();
	}
	setCss(e, t, n) {
		this._css.set(e, t, n);
	}
	getCss(e, t) {
		return this._css.get(e, t);
	}
	setColor(e, t, n) {
		this._color.set(e, t, n);
	}
	getColor(e, t) {
		return this._color.get(e, t);
	}
	clear() {
		this._color.clear(), this._css.clear();
	}
}, R = Object.freeze((() => {
	let e = [
		L.toColor("#2e3436"),
		L.toColor("#cc0000"),
		L.toColor("#4e9a06"),
		L.toColor("#c4a000"),
		L.toColor("#3465a4"),
		L.toColor("#75507b"),
		L.toColor("#06989a"),
		L.toColor("#d3d7cf"),
		L.toColor("#555753"),
		L.toColor("#ef2929"),
		L.toColor("#8ae234"),
		L.toColor("#fce94f"),
		L.toColor("#729fcf"),
		L.toColor("#ad7fa8"),
		L.toColor("#34e2e2"),
		L.toColor("#eeeeec")
	], t = [
		0,
		95,
		135,
		175,
		215,
		255
	];
	for (let n = 0; n < 216; n++) {
		let r = t[n / 36 % 6 | 0], i = t[n / 6 % 6 | 0], a = t[n % 6];
		e.push({
			css: F.toCss(r, i, a),
			rgba: F.toRgba(r, i, a)
		});
	}
	for (let t = 0; t < 24; t++) {
		let n = 8 + t * 10;
		e.push({
			css: F.toCss(n, n, n),
			rgba: F.toRgba(n, n, n)
		});
	}
	return e;
})()), Sa = L.toColor("#ffffff"), Ca = L.toColor("#000000"), wa = L.toColor("#ffffff"), Ta = Ca, Ea = {
	css: "rgba(255, 255, 255, 0.3)",
	rgba: 4294967117
}, Da = Sa, Oa = class extends O {
	constructor(e) {
		super(), this._optionsService = e, this._contrastCache = new xa(), this._halfContrastCache = new xa(), this._onChangeColors = this._register(new A()), this.onChangeColors = this._onChangeColors.event, this._colors = {
			foreground: Sa,
			background: Ca,
			cursor: wa,
			cursorAccent: Ta,
			selectionForeground: void 0,
			selectionBackgroundTransparent: Ea,
			selectionBackgroundOpaque: I.blend(Ca, Ea),
			selectionInactiveBackgroundTransparent: Ea,
			selectionInactiveBackgroundOpaque: I.blend(Ca, Ea),
			scrollbarSliderBackground: I.opacity(Sa, .2),
			scrollbarSliderHoverBackground: I.opacity(Sa, .4),
			scrollbarSliderActiveBackground: I.opacity(Sa, .5),
			overviewRulerBorder: Sa,
			ansi: R.slice(),
			contrastCache: this._contrastCache,
			halfContrastCache: this._halfContrastCache
		}, this._updateRestoreColors(), this._setTheme(this._optionsService.rawOptions.theme), this._register(this._optionsService.onSpecificOptionChange("minimumContrastRatio", () => this._contrastCache.clear())), this._register(this._optionsService.onSpecificOptionChange("theme", () => this._setTheme(this._optionsService.rawOptions.theme)));
	}
	get colors() {
		return this._colors;
	}
	_setTheme(e = {}) {
		let t = this._colors;
		if (t.foreground = z(e.foreground, Sa), t.background = z(e.background, Ca), t.cursor = I.blend(t.background, z(e.cursor, wa)), t.cursorAccent = I.blend(t.background, z(e.cursorAccent, Ta)), t.selectionBackgroundTransparent = z(e.selectionBackground, Ea), t.selectionBackgroundOpaque = I.blend(t.background, t.selectionBackgroundTransparent), t.selectionInactiveBackgroundTransparent = z(e.selectionInactiveBackground, t.selectionBackgroundTransparent), t.selectionInactiveBackgroundOpaque = I.blend(t.background, t.selectionInactiveBackgroundTransparent), t.selectionForeground = e.selectionForeground ? z(e.selectionForeground, Xr) : void 0, t.selectionForeground === Xr && (t.selectionForeground = void 0), I.isOpaque(t.selectionBackgroundTransparent) && (t.selectionBackgroundTransparent = I.opacity(t.selectionBackgroundTransparent, .3)), I.isOpaque(t.selectionInactiveBackgroundTransparent) && (t.selectionInactiveBackgroundTransparent = I.opacity(t.selectionInactiveBackgroundTransparent, .3)), t.scrollbarSliderBackground = z(e.scrollbarSliderBackground, I.opacity(t.foreground, .2)), t.scrollbarSliderHoverBackground = z(e.scrollbarSliderHoverBackground, I.opacity(t.foreground, .4)), t.scrollbarSliderActiveBackground = z(e.scrollbarSliderActiveBackground, I.opacity(t.foreground, .5)), t.overviewRulerBorder = z(e.overviewRulerBorder, Da), t.ansi = R.slice(), t.ansi[0] = z(e.black, R[0]), t.ansi[1] = z(e.red, R[1]), t.ansi[2] = z(e.green, R[2]), t.ansi[3] = z(e.yellow, R[3]), t.ansi[4] = z(e.blue, R[4]), t.ansi[5] = z(e.magenta, R[5]), t.ansi[6] = z(e.cyan, R[6]), t.ansi[7] = z(e.white, R[7]), t.ansi[8] = z(e.brightBlack, R[8]), t.ansi[9] = z(e.brightRed, R[9]), t.ansi[10] = z(e.brightGreen, R[10]), t.ansi[11] = z(e.brightYellow, R[11]), t.ansi[12] = z(e.brightBlue, R[12]), t.ansi[13] = z(e.brightMagenta, R[13]), t.ansi[14] = z(e.brightCyan, R[14]), t.ansi[15] = z(e.brightWhite, R[15]), e.extendedAnsi) {
			let n = Math.min(t.ansi.length - 16, e.extendedAnsi.length);
			for (let r = 0; r < n; r++) t.ansi[r + 16] = z(e.extendedAnsi[r], R[r + 16]);
		}
		this._contrastCache.clear(), this._halfContrastCache.clear(), this._updateRestoreColors(), this._onChangeColors.fire(this.colors);
	}
	restoreColor(e) {
		this._restoreColor(e), this._onChangeColors.fire(this.colors);
	}
	_restoreColor(e) {
		if (e === void 0) for (let e = 0; e < this._restoreColors.ansi.length; ++e) this._colors.ansi[e] = this._restoreColors.ansi[e];
		else switch (e) {
			case 256:
				this._colors.foreground = this._restoreColors.foreground;
				break;
			case 257:
				this._colors.background = this._restoreColors.background;
				break;
			case 258:
				this._colors.cursor = this._restoreColors.cursor;
				break;
			default: this._colors.ansi[e] = this._restoreColors.ansi[e];
		}
	}
	modifyColors(e) {
		e(this._colors), this._onChangeColors.fire(this.colors);
	}
	_updateRestoreColors() {
		this._restoreColors = {
			foreground: this._colors.foreground,
			background: this._colors.background,
			cursor: this._colors.cursor,
			ansi: this._colors.ansi.slice()
		};
	}
};
Oa = _([v(0, we)], Oa);
function z(e, t) {
	if (e !== void 0) try {
		return L.toColor(e);
	} catch {}
	return t;
}
var ka = class {
	constructor(...e) {
		this._entries = /* @__PURE__ */ new Map();
		for (let [t, n] of e) this.set(t, n);
	}
	set(e, t) {
		let n = this._entries.get(e);
		return this._entries.set(e, t), n;
	}
	forEach(e) {
		for (let [t, n] of this._entries.entries()) e(t, n);
	}
	has(e) {
		return this._entries.has(e);
	}
	get(e) {
		return this._entries.get(e);
	}
}, Aa = class {
	constructor() {
		this._services = new ka(), this._services.set(Se, this);
	}
	setService(e, t) {
		this._services.set(e, t);
	}
	getService(e) {
		return this._services.get(e);
	}
	createInstance(e, ...t) {
		let n = _e(e).sort((e, t) => e.index - t.index), r = [];
		for (let t of n) {
			let n = this._services.get(t.id);
			if (!n) throw Error(`[createInstance] ${e.name} depends on UNKNOWN service ${t.id._id}.`);
			r.push(n);
		}
		let i = n.length > 0 ? n[0].index : t.length;
		if (t.length !== i) throw Error(`[createInstance] First service dependency of ${e.name} at position ${i + 1} conflicts with ${t.length} static arguments`);
		return new e(...t, ...r);
	}
}, ja = {
	trace: 0,
	debug: 1,
	info: 2,
	warn: 3,
	error: 4,
	off: 5
}, Ma = "xterm.js: ", Na = class extends O {
	constructor(e) {
		super(), this._optionsService = e, this._logLevel = 5, this._updateLogLevel(), this._register(this._optionsService.onSpecificOptionChange("logLevel", () => this._updateLogLevel())), Pa = this;
	}
	get logLevel() {
		return this._logLevel;
	}
	_updateLogLevel() {
		this._logLevel = ja[this._optionsService.rawOptions.logLevel];
	}
	_evalLazyOptionalParams(e) {
		for (let t = 0; t < e.length; t++) typeof e[t] == "function" && (e[t] = e[t]());
	}
	_log(e, t, n) {
		this._evalLazyOptionalParams(n), e.call(console, (this._optionsService.options.logger ? "" : Ma) + t, ...n);
	}
	trace(e, ...t) {
		this._logLevel <= 0 && this._log(this._optionsService.options.logger?.trace.bind(this._optionsService.options.logger) ?? console.log, e, t);
	}
	debug(e, ...t) {
		this._logLevel <= 1 && this._log(this._optionsService.options.logger?.debug.bind(this._optionsService.options.logger) ?? console.log, e, t);
	}
	info(e, ...t) {
		this._logLevel <= 2 && this._log(this._optionsService.options.logger?.info.bind(this._optionsService.options.logger) ?? console.info, e, t);
	}
	warn(e, ...t) {
		this._logLevel <= 3 && this._log(this._optionsService.options.logger?.warn.bind(this._optionsService.options.logger) ?? console.warn, e, t);
	}
	error(e, ...t) {
		this._logLevel <= 4 && this._log(this._optionsService.options.logger?.error.bind(this._optionsService.options.logger) ?? console.error, e, t);
	}
};
Na = _([v(0, we)], Na);
var Pa, Fa = class extends O {
	constructor(e) {
		super(), this._maxLength = e, this.onDeleteEmitter = this._register(new A()), this.onDelete = this.onDeleteEmitter.event, this.onInsertEmitter = this._register(new A()), this.onInsert = this.onInsertEmitter.event, this.onTrimEmitter = this._register(new A()), this.onTrim = this.onTrimEmitter.event, this._array = Array(this._maxLength), this._startIndex = 0, this._length = 0;
	}
	get maxLength() {
		return this._maxLength;
	}
	set maxLength(e) {
		if (this._maxLength === e) return;
		let t = Array(e);
		for (let n = 0; n < Math.min(e, this.length); n++) t[n] = this._array[this._getCyclicIndex(n)];
		this._array = t, this._maxLength = e, this._startIndex = 0;
	}
	get length() {
		return this._length;
	}
	set length(e) {
		if (e > this._length) for (let t = this._length; t < e; t++) this._array[t] = void 0;
		this._length = e;
	}
	get(e) {
		return this._array[this._getCyclicIndex(e)];
	}
	set(e, t) {
		this._array[this._getCyclicIndex(e)] = t;
	}
	push(e) {
		this._array[this._getCyclicIndex(this._length)] = e, this._length === this._maxLength ? (this._startIndex = ++this._startIndex % this._maxLength, this.onTrimEmitter.fire(1)) : this._length++;
	}
	recycle() {
		if (this._length !== this._maxLength) throw Error("Can only recycle when the buffer is full");
		return this._startIndex = ++this._startIndex % this._maxLength, this.onTrimEmitter.fire(1), this._array[this._getCyclicIndex(this._length - 1)];
	}
	get isFull() {
		return this._length === this._maxLength;
	}
	pop() {
		return this._array[this._getCyclicIndex(this._length-- - 1)];
	}
	splice(e, t, ...n) {
		if (t) {
			for (let n = e; n < this._length - t; n++) this._array[this._getCyclicIndex(n)] = this._array[this._getCyclicIndex(n + t)];
			this._length -= t, this.onDeleteEmitter.fire({
				index: e,
				amount: t
			});
		}
		for (let t = this._length - 1; t >= e; t--) this._array[this._getCyclicIndex(t + n.length)] = this._array[this._getCyclicIndex(t)];
		for (let t = 0; t < n.length; t++) this._array[this._getCyclicIndex(e + t)] = n[t];
		if (n.length && this.onInsertEmitter.fire({
			index: e,
			amount: n.length
		}), this._length + n.length > this._maxLength) {
			let e = this._length + n.length - this._maxLength;
			this._startIndex += e, this._length = this._maxLength, this.onTrimEmitter.fire(e);
		} else this._length += n.length;
	}
	trimStart(e) {
		e > this._length && (e = this._length), this._startIndex += e, this._length -= e, this.onTrimEmitter.fire(e);
	}
	shiftElements(e, t, n) {
		if (!(t <= 0)) {
			if (e < 0 || e >= this._length) throw Error("start argument out of range");
			if (e + n < 0) throw Error("Cannot shift elements in list beyond index 0");
			if (n > 0) {
				for (let r = t - 1; r >= 0; r--) this.set(e + r + n, this.get(e + r));
				let r = e + t + n - this._length;
				if (r > 0) for (this._length += r; this._length > this._maxLength;) this._length--, this._startIndex++, this.onTrimEmitter.fire(1);
			} else for (let r = 0; r < t; r++) this.set(e + r + n, this.get(e + r));
		}
	}
	_getCyclicIndex(e) {
		return (this._startIndex + e) % this._maxLength;
	}
}, B = 3, V = Object.freeze(new de()), Ia = 0, La = 2, Ra = class e {
	constructor(e, t, n = !1) {
		this.isWrapped = n, this._combined = {}, this._extendedAttrs = {}, this._data = new Uint32Array(e * B);
		let r = t || pe.fromCharData([
			0,
			C,
			1,
			0
		]);
		for (let t = 0; t < e; ++t) this.setCell(t, r);
		this.length = e;
	}
	get(e) {
		let t = this._data[e * B + 0], n = t & 2097151;
		return [
			this._data[e * B + 1],
			t & 2097152 ? this._combined[e] : n ? ce(n) : "",
			t >> 22,
			t & 2097152 ? this._combined[e].charCodeAt(this._combined[e].length - 1) : n
		];
	}
	set(e, t) {
		this._data[e * B + 1] = t[0], t[1].length > 1 ? (this._combined[e] = t[1], this._data[e * B + 0] = e | 2097152 | t[2] << 22) : this._data[e * B + 0] = t[1].charCodeAt(0) | t[2] << 22;
	}
	getWidth(e) {
		return this._data[e * B + 0] >> 22;
	}
	hasWidth(e) {
		return this._data[e * B + 0] & 12582912;
	}
	getFg(e) {
		return this._data[e * B + 1];
	}
	getBg(e) {
		return this._data[e * B + 2];
	}
	hasContent(e) {
		return this._data[e * B + 0] & 4194303;
	}
	getCodePoint(e) {
		let t = this._data[e * B + 0];
		return t & 2097152 ? this._combined[e].charCodeAt(this._combined[e].length - 1) : t & 2097151;
	}
	isCombined(e) {
		return this._data[e * B + 0] & 2097152;
	}
	getString(e) {
		let t = this._data[e * B + 0];
		return t & 2097152 ? this._combined[e] : t & 2097151 ? ce(t & 2097151) : "";
	}
	isProtected(e) {
		return this._data[e * B + 2] & 536870912;
	}
	loadCell(e, t) {
		return Ia = e * B, t.content = this._data[Ia + 0], t.fg = this._data[Ia + 1], t.bg = this._data[Ia + 2], t.content & 2097152 && (t.combinedData = this._combined[e]), t.bg & 268435456 && (t.extended = this._extendedAttrs[e]), t;
	}
	setCell(e, t) {
		t.content & 2097152 && (this._combined[e] = t.combinedData), t.bg & 268435456 && (this._extendedAttrs[e] = t.extended), this._data[e * B + 0] = t.content, this._data[e * B + 1] = t.fg, this._data[e * B + 2] = t.bg;
	}
	setCellFromCodepoint(e, t, n, r) {
		r.bg & 268435456 && (this._extendedAttrs[e] = r.extended), this._data[e * B + 0] = t | n << 22, this._data[e * B + 1] = r.fg, this._data[e * B + 2] = r.bg;
	}
	addCodepointToCell(e, t, n) {
		let r = this._data[e * B + 0];
		r & 2097152 ? this._combined[e] += ce(t) : r & 2097151 ? (this._combined[e] = ce(r & 2097151) + ce(t), r &= -2097152, r |= 2097152) : r = t | 1 << 22, n && (r &= -12582913, r |= n << 22), this._data[e * B + 0] = r;
	}
	insertCells(e, t, n) {
		if (e %= this.length, e && this.getWidth(e - 1) === 2 && this.setCellFromCodepoint(e - 1, 0, 1, n), t < this.length - e) {
			let r = new pe();
			for (let n = this.length - e - t - 1; n >= 0; --n) this.setCell(e + t + n, this.loadCell(e + n, r));
			for (let r = 0; r < t; ++r) this.setCell(e + r, n);
		} else for (let t = e; t < this.length; ++t) this.setCell(t, n);
		this.getWidth(this.length - 1) === 2 && this.setCellFromCodepoint(this.length - 1, 0, 1, n);
	}
	deleteCells(e, t, n) {
		if (e %= this.length, t < this.length - e) {
			let r = new pe();
			for (let n = 0; n < this.length - e - t; ++n) this.setCell(e + n, this.loadCell(e + t + n, r));
			for (let e = this.length - t; e < this.length; ++e) this.setCell(e, n);
		} else for (let t = e; t < this.length; ++t) this.setCell(t, n);
		e && this.getWidth(e - 1) === 2 && this.setCellFromCodepoint(e - 1, 0, 1, n), this.getWidth(e) === 0 && !this.hasContent(e) && this.setCellFromCodepoint(e, 0, 1, n);
	}
	replaceCells(e, t, n, r = !1) {
		if (r) for (e && this.getWidth(e - 1) === 2 && !this.isProtected(e - 1) && this.setCellFromCodepoint(e - 1, 0, 1, n), t < this.length && this.getWidth(t - 1) === 2 && !this.isProtected(t) && this.setCellFromCodepoint(t, 0, 1, n); e < t && e < this.length;) this.isProtected(e) || this.setCell(e, n), e++;
		else for (e && this.getWidth(e - 1) === 2 && this.setCellFromCodepoint(e - 1, 0, 1, n), t < this.length && this.getWidth(t - 1) === 2 && this.setCellFromCodepoint(t, 0, 1, n); e < t && e < this.length;) this.setCell(e++, n);
	}
	resize(e, t) {
		if (e === this.length) return this._data.length * 4 * La < this._data.buffer.byteLength;
		let n = e * B;
		if (e > this.length) {
			if (this._data.buffer.byteLength >= n * 4) this._data = new Uint32Array(this._data.buffer, 0, n);
			else {
				let e = new Uint32Array(n);
				e.set(this._data), this._data = e;
			}
			for (let n = this.length; n < e; ++n) this.setCell(n, t);
		} else {
			this._data = this._data.subarray(0, n);
			let t = Object.keys(this._combined);
			for (let n = 0; n < t.length; n++) {
				let r = parseInt(t[n], 10);
				r >= e && delete this._combined[r];
			}
			let r = Object.keys(this._extendedAttrs);
			for (let t = 0; t < r.length; t++) {
				let n = parseInt(r[t], 10);
				n >= e && delete this._extendedAttrs[n];
			}
		}
		return this.length = e, n * 4 * La < this._data.buffer.byteLength;
	}
	cleanupMemory() {
		if (this._data.length * 4 * La < this._data.buffer.byteLength) {
			let e = new Uint32Array(this._data.length);
			return e.set(this._data), this._data = e, 1;
		}
		return 0;
	}
	fill(e, t = !1) {
		if (t) for (let t = 0; t < this.length; ++t) this.isProtected(t) || this.setCell(t, e);
		else {
			this._combined = {}, this._extendedAttrs = {};
			for (let t = 0; t < this.length; ++t) this.setCell(t, e);
		}
	}
	copyFrom(e) {
		this.length === e.length ? this._data.set(e._data) : this._data = new Uint32Array(e._data), this.length = e.length, this._combined = {};
		for (let t in e._combined) this._combined[t] = e._combined[t];
		this._extendedAttrs = {};
		for (let t in e._extendedAttrs) this._extendedAttrs[t] = e._extendedAttrs[t];
		this.isWrapped = e.isWrapped;
	}
	clone() {
		let t = new e(0);
		t._data = new Uint32Array(this._data), t.length = this.length;
		for (let e in this._combined) t._combined[e] = this._combined[e];
		for (let e in this._extendedAttrs) t._extendedAttrs[e] = this._extendedAttrs[e];
		return t.isWrapped = this.isWrapped, t;
	}
	getTrimmedLength() {
		for (let e = this.length - 1; e >= 0; --e) if (this._data[e * B + 0] & 4194303) return e + (this._data[e * B + 0] >> 22);
		return 0;
	}
	getNoBgTrimmedLength() {
		for (let e = this.length - 1; e >= 0; --e) if (this._data[e * B + 0] & 4194303 || this._data[e * B + 2] & 50331648) return e + (this._data[e * B + 0] >> 22);
		return 0;
	}
	copyCellsFrom(e, t, n, r, i) {
		let a = e._data;
		if (i) for (let i = r - 1; i >= 0; i--) {
			for (let e = 0; e < B; e++) this._data[(n + i) * B + e] = a[(t + i) * B + e];
			a[(t + i) * B + 2] & 268435456 && (this._extendedAttrs[n + i] = e._extendedAttrs[t + i]);
		}
		else for (let i = 0; i < r; i++) {
			for (let e = 0; e < B; e++) this._data[(n + i) * B + e] = a[(t + i) * B + e];
			a[(t + i) * B + 2] & 268435456 && (this._extendedAttrs[n + i] = e._extendedAttrs[t + i]);
		}
		let o = Object.keys(e._combined);
		for (let r = 0; r < o.length; r++) {
			let i = parseInt(o[r], 10);
			i >= t && (this._combined[i - t + n] = e._combined[i]);
		}
	}
	translateToString(e, t, n, r) {
		t ??= 0, n ??= this.length, e && (n = Math.min(n, this.getTrimmedLength())), r && (r.length = 0);
		let i = "";
		for (; t < n;) {
			let e = this._data[t * B + 0], n = e & 2097151, a = e & 2097152 ? this._combined[t] : n ? ce(n) : w;
			if (i += a, r) for (let e = 0; e < a.length; ++e) r.push(t);
			t += e >> 22 || 1;
		}
		return r && r.push(t), i;
	}
};
function za(e, t, n, r, i, a) {
	let o = [];
	for (let s = 0; s < e.length - 1; s++) {
		let c = s, l = e.get(++c);
		if (!l.isWrapped) continue;
		let u = [e.get(s)];
		for (; c < e.length && l.isWrapped;) u.push(l), l = e.get(++c);
		if (!a && r >= s && r < c) {
			s += u.length - 1;
			continue;
		}
		let d = 0, f = Ua(u, d, t), p = 1, m = 0;
		for (; p < u.length;) {
			let e = Ua(u, p, t), r = e - m, a = n - f, o = Math.min(r, a);
			u[d].copyCellsFrom(u[p], m, f, o, !1), f += o, f === n && (d++, f = 0), m += o, m === e && (p++, m = 0), f === 0 && d !== 0 && u[d - 1].getWidth(n - 1) === 2 && (u[d].copyCellsFrom(u[d - 1], n - 1, f++, 1, !1), u[d - 1].setCell(n - 1, i));
		}
		u[d].replaceCells(f, n, i);
		let h = 0;
		for (let e = u.length - 1; e > 0 && (e > d || u[e].getTrimmedLength() === 0); e--) h++;
		h > 0 && (o.push(s + u.length - h), o.push(h)), s += u.length - 1;
	}
	return o;
}
function Ba(e, t) {
	let n = [], r = 0, i = t[r], a = 0;
	for (let o = 0; o < e.length; o++) if (i === o) {
		let n = t[++r];
		e.onDeleteEmitter.fire({
			index: o - a,
			amount: n
		}), o += n - 1, a += n, i = t[++r];
	} else n.push(o);
	return {
		layout: n,
		countRemoved: a
	};
}
function Va(e, t) {
	let n = [];
	for (let r = 0; r < t.length; r++) n.push(e.get(t[r]));
	for (let t = 0; t < n.length; t++) e.set(t, n[t]);
	e.length = t.length;
}
function Ha(e, t, n) {
	let r = [], i = e.map((n, r) => Ua(e, r, t)).reduce((e, t) => e + t), a = 0, o = 0, s = 0;
	for (; s < i;) {
		if (i - s < n) {
			r.push(i - s);
			break;
		}
		a += n;
		let c = Ua(e, o, t);
		a > c && (a -= c, o++);
		let l = e[o].getWidth(a - 1) === 2;
		l && a--;
		let u = l ? n - 1 : n;
		r.push(u), s += u;
	}
	return r;
}
function Ua(e, t, n) {
	if (t === e.length - 1) return e[t].getTrimmedLength();
	let r = !e[t].hasContent(n - 1) && e[t].getWidth(n - 1) === 1, i = e[t + 1].getWidth(0) === 2;
	return r && i ? n - 1 : n;
}
var Wa = class e {
	constructor(t) {
		this.line = t, this.isDisposed = !1, this._disposables = [], this._id = e._nextId++, this._onDispose = this.register(new A()), this.onDispose = this._onDispose.event;
	}
	get id() {
		return this._id;
	}
	dispose() {
		this.isDisposed || (this.isDisposed = !0, this.line = -1, this._onDispose.fire(), nt(this._disposables), this._disposables.length = 0);
	}
	register(e) {
		return this._disposables.push(e), e;
	}
};
Wa._nextId = 1;
var Ga = Wa, H = {}, Ka = H.B;
H[0] = {
	"`": "◆",
	a: "▒",
	b: "␉",
	c: "␌",
	d: "␍",
	e: "␊",
	f: "°",
	g: "±",
	h: "␤",
	i: "␋",
	j: "┘",
	k: "┐",
	l: "┌",
	m: "└",
	n: "┼",
	o: "⎺",
	p: "⎻",
	q: "─",
	r: "⎼",
	s: "⎽",
	t: "├",
	u: "┤",
	v: "┴",
	w: "┬",
	x: "│",
	y: "≤",
	z: "≥",
	"{": "π",
	"|": "≠",
	"}": "£",
	"~": "·"
}, H.A = { "#": "£" }, H.B = void 0, H[4] = {
	"#": "£",
	"@": "¾",
	"[": "ij",
	"\\": "½",
	"]": "|",
	"{": "¨",
	"|": "f",
	"}": "¼",
	"~": "´"
}, H.C = H[5] = {
	"[": "Ä",
	"\\": "Ö",
	"]": "Å",
	"^": "Ü",
	"`": "é",
	"{": "ä",
	"|": "ö",
	"}": "å",
	"~": "ü"
}, H.R = {
	"#": "£",
	"@": "à",
	"[": "°",
	"\\": "ç",
	"]": "§",
	"{": "é",
	"|": "ù",
	"}": "è",
	"~": "¨"
}, H.Q = {
	"@": "à",
	"[": "â",
	"\\": "ç",
	"]": "ê",
	"^": "î",
	"`": "ô",
	"{": "é",
	"|": "ù",
	"}": "è",
	"~": "û"
}, H.K = {
	"@": "§",
	"[": "Ä",
	"\\": "Ö",
	"]": "Ü",
	"{": "ä",
	"|": "ö",
	"}": "ü",
	"~": "ß"
}, H.Y = {
	"#": "£",
	"@": "§",
	"[": "°",
	"\\": "ç",
	"]": "é",
	"`": "ù",
	"{": "à",
	"|": "ò",
	"}": "è",
	"~": "ì"
}, H.E = H[6] = {
	"@": "Ä",
	"[": "Æ",
	"\\": "Ø",
	"]": "Å",
	"^": "Ü",
	"`": "ä",
	"{": "æ",
	"|": "ø",
	"}": "å",
	"~": "ü"
}, H.Z = {
	"#": "£",
	"@": "§",
	"[": "¡",
	"\\": "Ñ",
	"]": "¿",
	"{": "°",
	"|": "ñ",
	"}": "ç"
}, H.H = H[7] = {
	"@": "É",
	"[": "Ä",
	"\\": "Ö",
	"]": "Å",
	"^": "Ü",
	"`": "é",
	"{": "ä",
	"|": "ö",
	"}": "å",
	"~": "ü"
}, H["="] = {
	"#": "ù",
	"@": "à",
	"[": "é",
	"\\": "ç",
	"]": "ê",
	"^": "î",
	_: "è",
	"`": "ô",
	"{": "ä",
	"|": "ö",
	"}": "ü",
	"~": "û"
};
var qa = 4294967295, Ja = class {
	constructor(e, t, n) {
		this._hasScrollback = e, this._optionsService = t, this._bufferService = n, this.ydisp = 0, this.ybase = 0, this.y = 0, this.x = 0, this.tabs = {}, this.savedY = 0, this.savedX = 0, this.savedCurAttrData = V.clone(), this.savedCharset = Ka, this.markers = [], this._nullCell = pe.fromCharData([
			0,
			C,
			1,
			0
		]), this._whitespaceCell = pe.fromCharData([
			0,
			w,
			1,
			32
		]), this._isClearing = !1, this._memoryCleanupQueue = new Yi(), this._memoryCleanupPosition = 0, this._cols = this._bufferService.cols, this._rows = this._bufferService.rows, this.lines = new Fa(this._getCorrectBufferLength(this._rows)), this.scrollTop = 0, this.scrollBottom = this._rows - 1, this.setupTabStops();
	}
	getNullCell(e) {
		return e ? (this._nullCell.fg = e.fg, this._nullCell.bg = e.bg, this._nullCell.extended = e.extended) : (this._nullCell.fg = 0, this._nullCell.bg = 0, this._nullCell.extended = new fe()), this._nullCell;
	}
	getWhitespaceCell(e) {
		return e ? (this._whitespaceCell.fg = e.fg, this._whitespaceCell.bg = e.bg, this._whitespaceCell.extended = e.extended) : (this._whitespaceCell.fg = 0, this._whitespaceCell.bg = 0, this._whitespaceCell.extended = new fe()), this._whitespaceCell;
	}
	getBlankLine(e, t) {
		return new Ra(this._bufferService.cols, this.getNullCell(e), t);
	}
	get hasScrollback() {
		return this._hasScrollback && this.lines.maxLength > this._rows;
	}
	get isCursorInViewport() {
		let e = this.ybase + this.y - this.ydisp;
		return e >= 0 && e < this._rows;
	}
	_getCorrectBufferLength(e) {
		if (!this._hasScrollback) return e;
		let t = e + this._optionsService.rawOptions.scrollback;
		return t > qa ? qa : t;
	}
	fillViewportRows(e) {
		if (this.lines.length === 0) {
			e === void 0 && (e = V);
			let t = this._rows;
			for (; t--;) this.lines.push(this.getBlankLine(e));
		}
	}
	clear() {
		this.ydisp = 0, this.ybase = 0, this.y = 0, this.x = 0, this.lines = new Fa(this._getCorrectBufferLength(this._rows)), this.scrollTop = 0, this.scrollBottom = this._rows - 1, this.setupTabStops();
	}
	resize(e, t) {
		let n = this.getNullCell(V), r = 0, i = this._getCorrectBufferLength(t);
		if (i > this.lines.maxLength && (this.lines.maxLength = i), this.lines.length > 0) {
			if (this._cols < e) for (let t = 0; t < this.lines.length; t++) r += +this.lines.get(t).resize(e, n);
			let a = 0;
			if (this._rows < t) for (let r = this._rows; r < t; r++) this.lines.length < t + this.ybase && (this._optionsService.rawOptions.windowsMode || this._optionsService.rawOptions.windowsPty.backend !== void 0 || this._optionsService.rawOptions.windowsPty.buildNumber !== void 0 ? this.lines.push(new Ra(e, n)) : this.ybase > 0 && this.lines.length <= this.ybase + this.y + a + 1 ? (this.ybase--, a++, this.ydisp > 0 && this.ydisp--) : this.lines.push(new Ra(e, n)));
			else for (let e = this._rows; e > t; e--) this.lines.length > t + this.ybase && (this.lines.length > this.ybase + this.y + 1 ? this.lines.pop() : (this.ybase++, this.ydisp++));
			if (i < this.lines.maxLength) {
				let e = this.lines.length - i;
				e > 0 && (this.lines.trimStart(e), this.ybase = Math.max(this.ybase - e, 0), this.ydisp = Math.max(this.ydisp - e, 0), this.savedY = Math.max(this.savedY - e, 0)), this.lines.maxLength = i;
			}
			this.x = Math.min(this.x, e - 1), this.y = Math.min(this.y, t - 1), a && (this.y += a), this.savedX = Math.min(this.savedX, e - 1), this.scrollTop = 0;
		}
		if (this.scrollBottom = t - 1, this._isReflowEnabled && (this._reflow(e, t), this._cols > e)) for (let t = 0; t < this.lines.length; t++) r += +this.lines.get(t).resize(e, n);
		this._cols = e, this._rows = t, this._memoryCleanupQueue.clear(), r > .1 * this.lines.length && (this._memoryCleanupPosition = 0, this._memoryCleanupQueue.enqueue(() => this._batchedMemoryCleanup()));
	}
	_batchedMemoryCleanup() {
		let e = !0;
		this._memoryCleanupPosition >= this.lines.length && (this._memoryCleanupPosition = 0, e = !1);
		let t = 0;
		for (; this._memoryCleanupPosition < this.lines.length;) if (t += this.lines.get(this._memoryCleanupPosition++).cleanupMemory(), t > 100) return !0;
		return e;
	}
	get _isReflowEnabled() {
		let e = this._optionsService.rawOptions.windowsPty;
		return e && e.buildNumber ? this._hasScrollback && e.backend === "conpty" && e.buildNumber >= 21376 : this._hasScrollback && !this._optionsService.rawOptions.windowsMode;
	}
	_reflow(e, t) {
		this._cols !== e && (e > this._cols ? this._reflowLarger(e, t) : this._reflowSmaller(e, t));
	}
	_reflowLarger(e, t) {
		let n = this._optionsService.rawOptions.reflowCursorLine, r = za(this.lines, this._cols, e, this.ybase + this.y, this.getNullCell(V), n);
		if (r.length > 0) {
			let n = Ba(this.lines, r);
			Va(this.lines, n.layout), this._reflowLargerAdjustViewport(e, t, n.countRemoved);
		}
	}
	_reflowLargerAdjustViewport(e, t, n) {
		let r = this.getNullCell(V), i = n;
		for (; i-- > 0;) this.ybase === 0 ? (this.y > 0 && this.y--, this.lines.length < t && this.lines.push(new Ra(e, r))) : (this.ydisp === this.ybase && this.ydisp--, this.ybase--);
		this.savedY = Math.max(this.savedY - n, 0);
	}
	_reflowSmaller(e, t) {
		let n = this._optionsService.rawOptions.reflowCursorLine, r = this.getNullCell(V), i = [], a = 0;
		for (let o = this.lines.length - 1; o >= 0; o--) {
			let s = this.lines.get(o);
			if (!s || !s.isWrapped && s.getTrimmedLength() <= e) continue;
			let c = [s];
			for (; s.isWrapped && o > 0;) s = this.lines.get(--o), c.unshift(s);
			if (!n) {
				let e = this.ybase + this.y;
				if (e >= o && e < o + c.length) continue;
			}
			let l = c[c.length - 1].getTrimmedLength(), u = Ha(c, this._cols, e), d = u.length - c.length, f;
			f = this.ybase === 0 && this.y !== this.lines.length - 1 ? Math.max(0, this.y - this.lines.maxLength + d) : Math.max(0, this.lines.length - this.lines.maxLength + d);
			let p = [];
			for (let e = 0; e < d; e++) {
				let e = this.getBlankLine(V, !0);
				p.push(e);
			}
			p.length > 0 && (i.push({
				start: o + c.length + a,
				newLines: p
			}), a += p.length), c.push(...p);
			let m = u.length - 1, h = u[m];
			h === 0 && (m--, h = u[m]);
			let g = c.length - d - 1, _ = l;
			for (; g >= 0;) {
				let e = Math.min(_, h);
				if (c[m] === void 0) break;
				c[m].copyCellsFrom(c[g], _ - e, h - e, e, !0), h -= e, h === 0 && (m--, h = u[m]), _ -= e, _ === 0 && (g--, _ = Ua(c, Math.max(g, 0), this._cols));
			}
			for (let t = 0; t < c.length; t++) u[t] < e && c[t].setCell(u[t], r);
			let v = d - f;
			for (; v-- > 0;) this.ybase === 0 ? this.y < t - 1 ? (this.y++, this.lines.pop()) : (this.ybase++, this.ydisp++) : this.ybase < Math.min(this.lines.maxLength, this.lines.length + a) - t && (this.ybase === this.ydisp && this.ydisp++, this.ybase++);
			this.savedY = Math.min(this.savedY + d, this.ybase + t - 1);
		}
		if (i.length > 0) {
			let e = [], t = [];
			for (let e = 0; e < this.lines.length; e++) t.push(this.lines.get(e));
			let n = this.lines.length, r = n - 1, o = 0, s = i[o];
			this.lines.length = Math.min(this.lines.maxLength, this.lines.length + a);
			let c = 0;
			for (let l = Math.min(this.lines.maxLength - 1, n + a - 1); l >= 0; l--) if (s && s.start > r + c) {
				for (let e = s.newLines.length - 1; e >= 0; e--) this.lines.set(l--, s.newLines[e]);
				l++, e.push({
					index: r + 1,
					amount: s.newLines.length
				}), c += s.newLines.length, s = i[++o];
			} else this.lines.set(l, t[r--]);
			let l = 0;
			for (let t = e.length - 1; t >= 0; t--) e[t].index += l, this.lines.onInsertEmitter.fire(e[t]), l += e[t].amount;
			let u = Math.max(0, n + a - this.lines.maxLength);
			u > 0 && this.lines.onTrimEmitter.fire(u);
		}
	}
	translateBufferLineToString(e, t, n = 0, r) {
		let i = this.lines.get(e);
		return i ? i.translateToString(t, n, r) : "";
	}
	getWrappedRangeForLine(e) {
		let t = e, n = e;
		for (; t > 0 && this.lines.get(t).isWrapped;) t--;
		for (; n + 1 < this.lines.length && this.lines.get(n + 1).isWrapped;) n++;
		return {
			first: t,
			last: n
		};
	}
	setupTabStops(e) {
		for (e == null ? (this.tabs = {}, e = 0) : this.tabs[e] || (e = this.prevStop(e)); e < this._cols; e += this._optionsService.rawOptions.tabStopWidth) this.tabs[e] = !0;
	}
	prevStop(e) {
		for (e ??= this.x; !this.tabs[--e] && e > 0;);
		return e >= this._cols ? this._cols - 1 : e < 0 ? 0 : e;
	}
	nextStop(e) {
		for (e ??= this.x; !this.tabs[++e] && e < this._cols;);
		return e >= this._cols ? this._cols - 1 : e < 0 ? 0 : e;
	}
	clearMarkers(e) {
		this._isClearing = !0;
		for (let t = 0; t < this.markers.length; t++) this.markers[t].line === e && (this.markers[t].dispose(), this.markers.splice(t--, 1));
		this._isClearing = !1;
	}
	clearAllMarkers() {
		this._isClearing = !0;
		for (let e = 0; e < this.markers.length; e++) this.markers[e].dispose();
		this.markers.length = 0, this._isClearing = !1;
	}
	addMarker(e) {
		let t = new Ga(e);
		return this.markers.push(t), t.register(this.lines.onTrim((e) => {
			t.line -= e, t.line < 0 && t.dispose();
		})), t.register(this.lines.onInsert((e) => {
			t.line >= e.index && (t.line += e.amount);
		})), t.register(this.lines.onDelete((e) => {
			t.line >= e.index && t.line < e.index + e.amount && t.dispose(), t.line > e.index && (t.line -= e.amount);
		})), t.register(t.onDispose(() => this._removeMarker(t))), t;
	}
	_removeMarker(e) {
		this._isClearing || this.markers.splice(this.markers.indexOf(e), 1);
	}
}, Ya = class extends O {
	constructor(e, t) {
		super(), this._optionsService = e, this._bufferService = t, this._onBufferActivate = this._register(new A()), this.onBufferActivate = this._onBufferActivate.event, this.reset(), this._register(this._optionsService.onSpecificOptionChange("scrollback", () => this.resize(this._bufferService.cols, this._bufferService.rows))), this._register(this._optionsService.onSpecificOptionChange("tabStopWidth", () => this.setupTabStops()));
	}
	reset() {
		this._normal = new Ja(!0, this._optionsService, this._bufferService), this._normal.fillViewportRows(), this._alt = new Ja(!1, this._optionsService, this._bufferService), this._activeBuffer = this._normal, this._onBufferActivate.fire({
			activeBuffer: this._normal,
			inactiveBuffer: this._alt
		}), this.setupTabStops();
	}
	get alt() {
		return this._alt;
	}
	get active() {
		return this._activeBuffer;
	}
	get normal() {
		return this._normal;
	}
	activateNormalBuffer() {
		this._activeBuffer !== this._normal && (this._normal.x = this._alt.x, this._normal.y = this._alt.y, this._alt.clearAllMarkers(), this._alt.clear(), this._activeBuffer = this._normal, this._onBufferActivate.fire({
			activeBuffer: this._normal,
			inactiveBuffer: this._alt
		}));
	}
	activateAltBuffer(e) {
		this._activeBuffer !== this._alt && (this._alt.fillViewportRows(e), this._alt.x = this._normal.x, this._alt.y = this._normal.y, this._activeBuffer = this._alt, this._onBufferActivate.fire({
			activeBuffer: this._alt,
			inactiveBuffer: this._normal
		}));
	}
	resize(e, t) {
		this._normal.resize(e, t), this._alt.resize(e, t), this.setupTabStops(e);
	}
	setupTabStops(e) {
		this._normal.setupTabStops(e), this._alt.setupTabStops(e);
	}
}, Xa = 2, Za = 1, Qa = class extends O {
	constructor(e) {
		super(), this.isUserScrolling = !1, this._onResize = this._register(new A()), this.onResize = this._onResize.event, this._onScroll = this._register(new A()), this.onScroll = this._onScroll.event, this.cols = Math.max(e.rawOptions.cols || 0, Xa), this.rows = Math.max(e.rawOptions.rows || 0, Za), this.buffers = this._register(new Ya(e, this)), this._register(this.buffers.onBufferActivate((e) => {
			this._onScroll.fire(e.activeBuffer.ydisp);
		}));
	}
	get buffer() {
		return this.buffers.active;
	}
	resize(e, t) {
		let n = this.cols !== e, r = this.rows !== t;
		this.cols = e, this.rows = t, this.buffers.resize(e, t), this._onResize.fire({
			cols: e,
			rows: t,
			colsChanged: n,
			rowsChanged: r
		});
	}
	reset() {
		this.buffers.reset(), this.isUserScrolling = !1;
	}
	scroll(e, t = !1) {
		let n = this.buffer, r;
		r = this._cachedBlankLine, (!r || r.length !== this.cols || r.getFg(0) !== e.fg || r.getBg(0) !== e.bg) && (r = n.getBlankLine(e, t), this._cachedBlankLine = r), r.isWrapped = t;
		let i = n.ybase + n.scrollTop, a = n.ybase + n.scrollBottom;
		if (n.scrollTop === 0) {
			let e = n.lines.isFull;
			a === n.lines.length - 1 ? e ? n.lines.recycle().copyFrom(r) : n.lines.push(r.clone()) : n.lines.splice(a + 1, 0, r.clone()), e ? this.isUserScrolling && (n.ydisp = Math.max(n.ydisp - 1, 0)) : (n.ybase++, this.isUserScrolling || n.ydisp++);
		} else {
			let e = a - i + 1;
			n.lines.shiftElements(i + 1, e - 1, -1), n.lines.set(a, r.clone());
		}
		this.isUserScrolling || (n.ydisp = n.ybase), this._onScroll.fire(n.ydisp);
	}
	scrollLines(e, t) {
		let n = this.buffer;
		if (e < 0) {
			if (n.ydisp === 0) return;
			this.isUserScrolling = !0;
		} else e + n.ydisp >= n.ybase && (this.isUserScrolling = !1);
		let r = n.ydisp;
		n.ydisp = Math.max(Math.min(n.ydisp + e, n.ybase), 0), r !== n.ydisp && (t || this._onScroll.fire(n.ydisp));
	}
};
Qa = _([v(0, we)], Qa);
var $a = {
	cols: 80,
	rows: 24,
	cursorBlink: !1,
	cursorStyle: "block",
	cursorWidth: 1,
	cursorInactiveStyle: "outline",
	customGlyphs: !0,
	drawBoldTextInBrightColors: !0,
	documentOverride: null,
	fastScrollModifier: "alt",
	fastScrollSensitivity: 5,
	fontFamily: "monospace",
	fontSize: 15,
	fontWeight: "normal",
	fontWeightBold: "bold",
	ignoreBracketedPasteMode: !1,
	lineHeight: 1,
	letterSpacing: 0,
	linkHandler: null,
	logLevel: "info",
	logger: null,
	scrollback: 1e3,
	scrollOnEraseInDisplay: !1,
	scrollOnUserInput: !0,
	scrollSensitivity: 1,
	screenReaderMode: !1,
	smoothScrollDuration: 0,
	macOptionIsMeta: !1,
	macOptionClickForcesSelection: !1,
	minimumContrastRatio: 1,
	disableStdin: !1,
	allowProposedApi: !1,
	allowTransparency: !1,
	tabStopWidth: 8,
	theme: {},
	reflowCursorLine: !1,
	rescaleOverlappingGlyphs: !1,
	rightClickSelectsWord: Bi,
	windowOptions: {},
	windowsMode: !1,
	windowsPty: {},
	wordSeparator: " ()[]{}',\"`",
	altClickMovesCursor: !0,
	convertEol: !1,
	termName: "xterm",
	cancelEvents: !1,
	overviewRuler: {}
}, eo = [
	"normal",
	"bold",
	"100",
	"200",
	"300",
	"400",
	"500",
	"600",
	"700",
	"800",
	"900"
], to = class extends O {
	constructor(e) {
		super(), this._onOptionChange = this._register(new A()), this.onOptionChange = this._onOptionChange.event;
		let t = { ...$a };
		for (let n in e) if (n in t) try {
			let r = e[n];
			t[n] = this._sanitizeAndValidateOption(n, r);
		} catch (e) {
			console.error(e);
		}
		this.rawOptions = t, this.options = { ...t }, this._setupOptions(), this._register(D(() => {
			this.rawOptions.linkHandler = null, this.rawOptions.documentOverride = null;
		}));
	}
	onSpecificOptionChange(e, t) {
		return this.onOptionChange((n) => {
			n === e && t(this.rawOptions[e]);
		});
	}
	onMultipleOptionChange(e, t) {
		return this.onOptionChange((n) => {
			e.indexOf(n) !== -1 && t();
		});
	}
	_setupOptions() {
		let e = (e) => {
			if (!(e in $a)) throw Error(`No option with key "${e}"`);
			return this.rawOptions[e];
		}, t = (e, t) => {
			if (!(e in $a)) throw Error(`No option with key "${e}"`);
			t = this._sanitizeAndValidateOption(e, t), this.rawOptions[e] !== t && (this.rawOptions[e] = t, this._onOptionChange.fire(e));
		};
		for (let n in this.rawOptions) {
			let r = {
				get: e.bind(this, n),
				set: t.bind(this, n)
			};
			Object.defineProperty(this.options, n, r);
		}
	}
	_sanitizeAndValidateOption(e, t) {
		switch (e) {
			case "cursorStyle":
				if (t ||= $a[e], !no(t)) throw Error(`"${t}" is not a valid value for ${e}`);
				break;
			case "wordSeparator":
				t ||= $a[e];
				break;
			case "fontWeight":
			case "fontWeightBold":
				if (typeof t == "number" && 1 <= t && t <= 1e3) break;
				t = eo.includes(t) ? t : $a[e];
				break;
			case "cursorWidth": t = Math.floor(t);
			case "lineHeight":
			case "tabStopWidth":
				if (t < 1) throw Error(`${e} cannot be less than 1, value: ${t}`);
				break;
			case "minimumContrastRatio":
				t = Math.max(1, Math.min(21, Math.round(t * 10) / 10));
				break;
			case "scrollback":
				if (t = Math.min(t, 4294967295), t < 0) throw Error(`${e} cannot be less than 0, value: ${t}`);
				break;
			case "fastScrollSensitivity":
			case "scrollSensitivity":
				if (t <= 0) throw Error(`${e} cannot be less than or equal to 0, value: ${t}`);
				break;
			case "rows":
			case "cols":
				if (!t && t !== 0) throw Error(`${e} must be numeric, value: ${t}`);
				break;
			case "windowsPty": t ??= {};
		}
		return t;
	}
};
function no(e) {
	return e === "block" || e === "underline" || e === "bar";
}
function ro(e, t = 5) {
	if (typeof e != "object") return e;
	let n = Array.isArray(e) ? [] : {};
	for (let r in e) n[r] = t <= 1 ? e[r] : e[r] && ro(e[r], t - 1);
	return n;
}
var io = Object.freeze({ insertMode: !1 }), ao = Object.freeze({
	applicationCursorKeys: !1,
	applicationKeypad: !1,
	bracketedPasteMode: !1,
	cursorBlink: void 0,
	cursorStyle: void 0,
	origin: !1,
	reverseWraparound: !1,
	sendFocus: !1,
	synchronizedOutput: !1,
	wraparound: !0
}), oo = class extends O {
	constructor(e, t, n) {
		super(), this._bufferService = e, this._logService = t, this._optionsService = n, this.isCursorInitialized = !1, this.isCursorHidden = !1, this._onData = this._register(new A()), this.onData = this._onData.event, this._onUserInput = this._register(new A()), this.onUserInput = this._onUserInput.event, this._onBinary = this._register(new A()), this.onBinary = this._onBinary.event, this._onRequestScrollToBottom = this._register(new A()), this.onRequestScrollToBottom = this._onRequestScrollToBottom.event, this.modes = ro(io), this.decPrivateModes = ro(ao);
	}
	reset() {
		this.modes = ro(io), this.decPrivateModes = ro(ao);
	}
	triggerDataEvent(e, t = !1) {
		if (this._optionsService.rawOptions.disableStdin) return;
		let n = this._bufferService.buffer;
		t && this._optionsService.rawOptions.scrollOnUserInput && n.ybase !== n.ydisp && this._onRequestScrollToBottom.fire(), t && this._onUserInput.fire(), this._logService.debug(`sending data "${e}"`), this._logService.trace("sending data (codes)", () => e.split("").map((e) => e.charCodeAt(0))), this._onData.fire(e);
	}
	triggerBinaryEvent(e) {
		this._optionsService.rawOptions.disableStdin || (this._logService.debug(`sending binary "${e}"`), this._logService.trace("sending binary (codes)", () => e.split("").map((e) => e.charCodeAt(0))), this._onBinary.fire(e));
	}
};
oo = _([
	v(0, E),
	v(1, Ce),
	v(2, we)
], oo);
var so = {
	NONE: {
		events: 0,
		restrict: () => !1
	},
	X10: {
		events: 1,
		restrict: (e) => e.button === 4 || e.action !== 1 ? !1 : (e.ctrl = !1, e.alt = !1, e.shift = !1, !0)
	},
	VT200: {
		events: 19,
		restrict: (e) => e.action !== 32
	},
	DRAG: {
		events: 23,
		restrict: (e) => e.action !== 32 || e.button !== 3
	},
	ANY: {
		events: 31,
		restrict: (e) => !0
	}
};
function co(e, t) {
	let n = (e.ctrl ? 16 : 0) | (e.shift ? 4 : 0) | (e.alt ? 8 : 0);
	return e.button === 4 ? (n |= 64, n |= e.action) : (n |= e.button & 3, e.button & 4 && (n |= 64), e.button & 8 && (n |= 128), e.action === 32 ? n |= 32 : e.action === 0 && !t && (n |= 3)), n;
}
var lo = String.fromCharCode, uo = {
	DEFAULT: (e) => {
		let t = [
			co(e, !1) + 32,
			e.col + 32,
			e.row + 32
		];
		return t[0] > 255 || t[1] > 255 || t[2] > 255 ? "" : `\x1B[M${lo(t[0])}${lo(t[1])}${lo(t[2])}`;
	},
	SGR: (e) => {
		let t = e.action === 0 && e.button !== 4 ? "m" : "M";
		return `\x1B[<${co(e, !0)};${e.col};${e.row}${t}`;
	},
	SGR_PIXELS: (e) => {
		let t = e.action === 0 && e.button !== 4 ? "m" : "M";
		return `\x1B[<${co(e, !0)};${e.x};${e.y}${t}`;
	}
}, fo = class extends O {
	constructor(e, t, n) {
		super(), this._bufferService = e, this._coreService = t, this._optionsService = n, this._protocols = {}, this._encodings = {}, this._activeProtocol = "", this._activeEncoding = "", this._lastEvent = null, this._wheelPartialScroll = 0, this._onProtocolChange = this._register(new A()), this.onProtocolChange = this._onProtocolChange.event;
		for (let e of Object.keys(so)) this.addProtocol(e, so[e]);
		for (let e of Object.keys(uo)) this.addEncoding(e, uo[e]);
		this.reset();
	}
	addProtocol(e, t) {
		this._protocols[e] = t;
	}
	addEncoding(e, t) {
		this._encodings[e] = t;
	}
	get activeProtocol() {
		return this._activeProtocol;
	}
	get areMouseEventsActive() {
		return this._protocols[this._activeProtocol].events !== 0;
	}
	set activeProtocol(e) {
		if (!this._protocols[e]) throw Error(`unknown protocol "${e}"`);
		this._activeProtocol = e, this._onProtocolChange.fire(this._protocols[e].events);
	}
	get activeEncoding() {
		return this._activeEncoding;
	}
	set activeEncoding(e) {
		if (!this._encodings[e]) throw Error(`unknown encoding "${e}"`);
		this._activeEncoding = e;
	}
	reset() {
		this.activeProtocol = "NONE", this.activeEncoding = "DEFAULT", this._lastEvent = null, this._wheelPartialScroll = 0;
	}
	consumeWheelEvent(e, t, n) {
		if (e.deltaY === 0 || e.shiftKey || t === void 0 || n === void 0) return 0;
		let r = t / n, i = this._applyScrollModifier(e.deltaY, e);
		return e.deltaMode === WheelEvent.DOM_DELTA_PIXEL ? (i /= r + 0, Math.abs(e.deltaY) < 50 && (i *= .3), this._wheelPartialScroll += i, i = Math.floor(Math.abs(this._wheelPartialScroll)) * (this._wheelPartialScroll > 0 ? 1 : -1), this._wheelPartialScroll %= 1) : e.deltaMode === WheelEvent.DOM_DELTA_PAGE && (i *= this._bufferService.rows), i;
	}
	_applyScrollModifier(e, t) {
		return t.altKey || t.ctrlKey || t.shiftKey ? e * this._optionsService.rawOptions.fastScrollSensitivity * this._optionsService.rawOptions.scrollSensitivity : e * this._optionsService.rawOptions.scrollSensitivity;
	}
	triggerMouseEvent(e) {
		if (e.col < 0 || e.col >= this._bufferService.cols || e.row < 0 || e.row >= this._bufferService.rows || e.button === 4 && e.action === 32 || e.button === 3 && e.action !== 32 || e.button !== 4 && (e.action === 2 || e.action === 3) || (e.col++, e.row++, e.action === 32 && this._lastEvent && this._equalEvents(this._lastEvent, e, this._activeEncoding === "SGR_PIXELS")) || !this._protocols[this._activeProtocol].restrict(e)) return !1;
		let t = this._encodings[this._activeEncoding](e);
		return t && (this._activeEncoding === "DEFAULT" ? this._coreService.triggerBinaryEvent(t) : this._coreService.triggerDataEvent(t, !0)), this._lastEvent = e, !0;
	}
	explainEvents(e) {
		return {
			down: !!(e & 1),
			up: !!(e & 2),
			drag: !!(e & 4),
			move: !!(e & 8),
			wheel: !!(e & 16)
		};
	}
	_equalEvents(e, t, n) {
		if (n) {
			if (e.x !== t.x || e.y !== t.y) return !1;
		} else if (e.col !== t.col || e.row !== t.row) return !1;
		return e.button === t.button && e.action === t.action && e.ctrl === t.ctrl && e.alt === t.alt && e.shift === t.shift;
	}
};
fo = _([
	v(0, E),
	v(1, be),
	v(2, we)
], fo);
var po = [
	[768, 879],
	[1155, 1158],
	[1160, 1161],
	[1425, 1469],
	[1471, 1471],
	[1473, 1474],
	[1476, 1477],
	[1479, 1479],
	[1536, 1539],
	[1552, 1557],
	[1611, 1630],
	[1648, 1648],
	[1750, 1764],
	[1767, 1768],
	[1770, 1773],
	[1807, 1807],
	[1809, 1809],
	[1840, 1866],
	[1958, 1968],
	[2027, 2035],
	[2305, 2306],
	[2364, 2364],
	[2369, 2376],
	[2381, 2381],
	[2385, 2388],
	[2402, 2403],
	[2433, 2433],
	[2492, 2492],
	[2497, 2500],
	[2509, 2509],
	[2530, 2531],
	[2561, 2562],
	[2620, 2620],
	[2625, 2626],
	[2631, 2632],
	[2635, 2637],
	[2672, 2673],
	[2689, 2690],
	[2748, 2748],
	[2753, 2757],
	[2759, 2760],
	[2765, 2765],
	[2786, 2787],
	[2817, 2817],
	[2876, 2876],
	[2879, 2879],
	[2881, 2883],
	[2893, 2893],
	[2902, 2902],
	[2946, 2946],
	[3008, 3008],
	[3021, 3021],
	[3134, 3136],
	[3142, 3144],
	[3146, 3149],
	[3157, 3158],
	[3260, 3260],
	[3263, 3263],
	[3270, 3270],
	[3276, 3277],
	[3298, 3299],
	[3393, 3395],
	[3405, 3405],
	[3530, 3530],
	[3538, 3540],
	[3542, 3542],
	[3633, 3633],
	[3636, 3642],
	[3655, 3662],
	[3761, 3761],
	[3764, 3769],
	[3771, 3772],
	[3784, 3789],
	[3864, 3865],
	[3893, 3893],
	[3895, 3895],
	[3897, 3897],
	[3953, 3966],
	[3968, 3972],
	[3974, 3975],
	[3984, 3991],
	[3993, 4028],
	[4038, 4038],
	[4141, 4144],
	[4146, 4146],
	[4150, 4151],
	[4153, 4153],
	[4184, 4185],
	[4448, 4607],
	[4959, 4959],
	[5906, 5908],
	[5938, 5940],
	[5970, 5971],
	[6002, 6003],
	[6068, 6069],
	[6071, 6077],
	[6086, 6086],
	[6089, 6099],
	[6109, 6109],
	[6155, 6157],
	[6313, 6313],
	[6432, 6434],
	[6439, 6440],
	[6450, 6450],
	[6457, 6459],
	[6679, 6680],
	[6912, 6915],
	[6964, 6964],
	[6966, 6970],
	[6972, 6972],
	[6978, 6978],
	[7019, 7027],
	[7616, 7626],
	[7678, 7679],
	[8203, 8207],
	[8234, 8238],
	[8288, 8291],
	[8298, 8303],
	[8400, 8431],
	[12330, 12335],
	[12441, 12442],
	[43014, 43014],
	[43019, 43019],
	[43045, 43046],
	[64286, 64286],
	[65024, 65039],
	[65056, 65059],
	[65279, 65279],
	[65529, 65531]
], mo = [
	[68097, 68099],
	[68101, 68102],
	[68108, 68111],
	[68152, 68154],
	[68159, 68159],
	[119143, 119145],
	[119155, 119170],
	[119173, 119179],
	[119210, 119213],
	[119362, 119364],
	[917505, 917505],
	[917536, 917631],
	[917760, 917999]
], U;
function ho(e, t) {
	let n = 0, r = t.length - 1, i;
	if (e < t[0][0] || e > t[r][1]) return !1;
	for (; r >= n;) if (i = n + r >> 1, e > t[i][1]) n = i + 1;
	else if (e < t[i][0]) r = i - 1;
	else return !0;
	return !1;
}
var go = class {
	constructor() {
		if (this.version = "6", !U) {
			U = /* @__PURE__ */ new Uint8Array(65536), U.fill(1), U[0] = 0, U.fill(0, 1, 32), U.fill(0, 127, 160), U.fill(2, 4352, 4448), U[9001] = 2, U[9002] = 2, U.fill(2, 11904, 42192), U[12351] = 1, U.fill(2, 44032, 55204), U.fill(2, 63744, 64256), U.fill(2, 65040, 65050), U.fill(2, 65072, 65136), U.fill(2, 65280, 65377), U.fill(2, 65504, 65511);
			for (let e = 0; e < po.length; ++e) U.fill(0, po[e][0], po[e][1] + 1);
		}
	}
	wcwidth(e) {
		return e < 32 ? 0 : e < 127 ? 1 : e < 65536 ? U[e] : ho(e, mo) ? 0 : e >= 131072 && e <= 196605 || e >= 196608 && e <= 262141 ? 2 : 1;
	}
	charProperties(e, t) {
		let n = this.wcwidth(e), r = n === 0 && t !== 0;
		if (r) {
			let e = _o.extractWidth(t);
			e === 0 ? r = !1 : e > n && (n = e);
		}
		return _o.createPropertyValue(0, n, r);
	}
}, _o = class e {
	constructor() {
		this._providers = Object.create(null), this._active = "", this._onChange = new A(), this.onChange = this._onChange.event;
		let e = new go();
		this.register(e), this._active = e.version, this._activeProvider = e;
	}
	static extractShouldJoin(e) {
		return !!(e & 1);
	}
	static extractWidth(e) {
		return e >> 1 & 3;
	}
	static extractCharKind(e) {
		return e >> 3;
	}
	static createPropertyValue(e, t, n = !1) {
		return (e & 16777215) << 3 | (t & 3) << 1 | !!n;
	}
	dispose() {
		this._onChange.dispose();
	}
	get versions() {
		return Object.keys(this._providers);
	}
	get activeVersion() {
		return this._active;
	}
	set activeVersion(e) {
		if (!this._providers[e]) throw Error(`unknown Unicode version "${e}"`);
		this._active = e, this._activeProvider = this._providers[e], this._onChange.fire(e);
	}
	register(e) {
		this._providers[e.version] = e;
	}
	wcwidth(e) {
		return this._activeProvider.wcwidth(e);
	}
	getStringCellWidth(t) {
		let n = 0, r = 0, i = t.length;
		for (let a = 0; a < i; ++a) {
			let o = t.charCodeAt(a);
			if (55296 <= o && o <= 56319) {
				if (++a >= i) return n + this.wcwidth(o);
				let e = t.charCodeAt(a);
				56320 <= e && e <= 57343 ? o = (o - 55296) * 1024 + e - 56320 + 65536 : n += this.wcwidth(e);
			}
			let s = this.charProperties(o, r), c = e.extractWidth(s);
			e.extractShouldJoin(s) && (c -= e.extractWidth(r)), n += c, r = s;
		}
		return n;
	}
	charProperties(e, t) {
		return this._activeProvider.charProperties(e, t);
	}
}, vo = class {
	constructor() {
		this.glevel = 0, this._charsets = [];
	}
	reset() {
		this.charset = void 0, this._charsets = [], this.glevel = 0;
	}
	setgLevel(e) {
		this.glevel = e, this.charset = this._charsets[e];
	}
	setgCharset(e, t) {
		this._charsets[e] = t, this.glevel === e && (this.charset = t);
	}
};
function yo(e) {
	let t = e.buffer.lines.get(e.buffer.ybase + e.buffer.y - 1)?.get(e.cols - 1), n = e.buffer.lines.get(e.buffer.ybase + e.buffer.y);
	n && t && (n.isWrapped = t[3] !== 0 && t[3] !== 32);
}
var bo = 2147483647, xo = 256, So = class e {
	constructor(e = 32, t = 32) {
		if (this.maxLength = e, this.maxSubParamsLength = t, t > xo) throw Error("maxSubParamsLength must not be greater than 256");
		this.params = new Int32Array(e), this.length = 0, this._subParams = new Int32Array(t), this._subParamsLength = 0, this._subParamsIdx = new Uint16Array(e), this._rejectDigits = !1, this._rejectSubDigits = !1, this._digitIsSub = !1;
	}
	static fromArray(t) {
		let n = new e();
		if (!t.length) return n;
		for (let e = +!!Array.isArray(t[0]); e < t.length; ++e) {
			let r = t[e];
			if (Array.isArray(r)) for (let e = 0; e < r.length; ++e) n.addSubParam(r[e]);
			else n.addParam(r);
		}
		return n;
	}
	clone() {
		let t = new e(this.maxLength, this.maxSubParamsLength);
		return t.params.set(this.params), t.length = this.length, t._subParams.set(this._subParams), t._subParamsLength = this._subParamsLength, t._subParamsIdx.set(this._subParamsIdx), t._rejectDigits = this._rejectDigits, t._rejectSubDigits = this._rejectSubDigits, t._digitIsSub = this._digitIsSub, t;
	}
	toArray() {
		let e = [];
		for (let t = 0; t < this.length; ++t) {
			e.push(this.params[t]);
			let n = this._subParamsIdx[t] >> 8, r = this._subParamsIdx[t] & 255;
			r - n > 0 && e.push(Array.prototype.slice.call(this._subParams, n, r));
		}
		return e;
	}
	reset() {
		this.length = 0, this._subParamsLength = 0, this._rejectDigits = !1, this._rejectSubDigits = !1, this._digitIsSub = !1;
	}
	addParam(e) {
		if (this._digitIsSub = !1, this.length >= this.maxLength) this._rejectDigits = !0;
		else {
			if (e < -1) throw Error("values lesser than -1 are not allowed");
			this._subParamsIdx[this.length] = this._subParamsLength << 8 | this._subParamsLength, this.params[this.length++] = e > bo ? bo : e;
		}
	}
	addSubParam(e) {
		if (this._digitIsSub = !0, this.length) {
			if (this._rejectDigits || this._subParamsLength >= this.maxSubParamsLength) {
				this._rejectSubDigits = !0;
				return;
			}
			if (e < -1) throw Error("values lesser than -1 are not allowed");
			this._subParams[this._subParamsLength++] = e > bo ? bo : e, this._subParamsIdx[this.length - 1]++;
		}
	}
	hasSubParams(e) {
		return (this._subParamsIdx[e] & 255) - (this._subParamsIdx[e] >> 8) > 0;
	}
	getSubParams(e) {
		let t = this._subParamsIdx[e] >> 8, n = this._subParamsIdx[e] & 255;
		return n - t > 0 ? this._subParams.subarray(t, n) : null;
	}
	getSubParamsAll() {
		let e = {};
		for (let t = 0; t < this.length; ++t) {
			let n = this._subParamsIdx[t] >> 8, r = this._subParamsIdx[t] & 255;
			r - n > 0 && (e[t] = this._subParams.slice(n, r));
		}
		return e;
	}
	addDigit(e) {
		let t;
		if (this._rejectDigits || !(t = this._digitIsSub ? this._subParamsLength : this.length) || this._digitIsSub && this._rejectSubDigits) return;
		let n = this._digitIsSub ? this._subParams : this.params, r = n[t - 1];
		n[t - 1] = ~r ? Math.min(r * 10 + e, bo) : e;
	}
}, Co = [], wo = class {
	constructor() {
		this._state = 0, this._active = Co, this._id = -1, this._handlers = Object.create(null), this._handlerFb = () => {}, this._stack = {
			paused: !1,
			loopPosition: 0,
			fallThrough: !1
		};
	}
	registerHandler(e, t) {
		this._handlers[e] === void 0 && (this._handlers[e] = []);
		let n = this._handlers[e];
		return n.push(t), { dispose: () => {
			let e = n.indexOf(t);
			e !== -1 && n.splice(e, 1);
		} };
	}
	clearHandler(e) {
		this._handlers[e] && delete this._handlers[e];
	}
	setHandlerFallback(e) {
		this._handlerFb = e;
	}
	dispose() {
		this._handlers = Object.create(null), this._handlerFb = () => {}, this._active = Co;
	}
	reset() {
		if (this._state === 2) for (let e = this._stack.paused ? this._stack.loopPosition - 1 : this._active.length - 1; e >= 0; --e) this._active[e].end(!1);
		this._stack.paused = !1, this._active = Co, this._id = -1, this._state = 0;
	}
	_start() {
		if (this._active = this._handlers[this._id] || Co, !this._active.length) this._handlerFb(this._id, "START");
		else for (let e = this._active.length - 1; e >= 0; e--) this._active[e].start();
	}
	_put(e, t, n) {
		if (!this._active.length) this._handlerFb(this._id, "PUT", le(e, t, n));
		else for (let r = this._active.length - 1; r >= 0; r--) this._active[r].put(e, t, n);
	}
	start() {
		this.reset(), this._state = 1;
	}
	put(e, t, n) {
		if (this._state !== 3) {
			if (this._state === 1) for (; t < n;) {
				let n = e[t++];
				if (n === 59) {
					this._state = 2, this._start();
					break;
				}
				if (n < 48 || 57 < n) {
					this._state = 3;
					return;
				}
				this._id === -1 && (this._id = 0), this._id = this._id * 10 + n - 48;
			}
			this._state === 2 && n - t > 0 && this._put(e, t, n);
		}
	}
	end(e, t = !0) {
		if (this._state !== 0) {
			if (this._state !== 3) {
				if (this._state === 1 && this._start(), !this._active.length) this._handlerFb(this._id, "END", e);
				else {
					let n = !1, r = this._active.length - 1, i = !1;
					if (this._stack.paused && (r = this._stack.loopPosition - 1, n = t, i = this._stack.fallThrough, this._stack.paused = !1), !i && n === !1) {
						for (; r >= 0 && (n = this._active[r].end(e), n !== !0); r--) if (n instanceof Promise) return this._stack.paused = !0, this._stack.loopPosition = r, this._stack.fallThrough = !1, n;
						r--;
					}
					for (; r >= 0; r--) if (n = this._active[r].end(!1), n instanceof Promise) return this._stack.paused = !0, this._stack.loopPosition = r, this._stack.fallThrough = !0, n;
				}
			}
			this._active = Co, this._id = -1, this._state = 0;
		}
	}
}, To = class {
	constructor(e) {
		this._handler = e, this._data = "", this._hitLimit = !1;
	}
	start() {
		this._data = "", this._hitLimit = !1;
	}
	put(e, t, n) {
		this._hitLimit || (this._data += le(e, t, n), this._data.length > 1e7 && (this._data = "", this._hitLimit = !0));
	}
	end(e) {
		let t = !1;
		if (this._hitLimit) t = !1;
		else if (e && (t = this._handler(this._data), t instanceof Promise)) return t.then((e) => (this._data = "", this._hitLimit = !1, e));
		return this._data = "", this._hitLimit = !1, t;
	}
}, Eo = [], Do = class {
	constructor() {
		this._handlers = Object.create(null), this._active = Eo, this._ident = 0, this._handlerFb = () => {}, this._stack = {
			paused: !1,
			loopPosition: 0,
			fallThrough: !1
		};
	}
	dispose() {
		this._handlers = Object.create(null), this._handlerFb = () => {}, this._active = Eo;
	}
	registerHandler(e, t) {
		this._handlers[e] === void 0 && (this._handlers[e] = []);
		let n = this._handlers[e];
		return n.push(t), { dispose: () => {
			let e = n.indexOf(t);
			e !== -1 && n.splice(e, 1);
		} };
	}
	clearHandler(e) {
		this._handlers[e] && delete this._handlers[e];
	}
	setHandlerFallback(e) {
		this._handlerFb = e;
	}
	reset() {
		if (this._active.length) for (let e = this._stack.paused ? this._stack.loopPosition - 1 : this._active.length - 1; e >= 0; --e) this._active[e].unhook(!1);
		this._stack.paused = !1, this._active = Eo, this._ident = 0;
	}
	hook(e, t) {
		if (this.reset(), this._ident = e, this._active = this._handlers[e] || Eo, !this._active.length) this._handlerFb(this._ident, "HOOK", t);
		else for (let e = this._active.length - 1; e >= 0; e--) this._active[e].hook(t);
	}
	put(e, t, n) {
		if (!this._active.length) this._handlerFb(this._ident, "PUT", le(e, t, n));
		else for (let r = this._active.length - 1; r >= 0; r--) this._active[r].put(e, t, n);
	}
	unhook(e, t = !0) {
		if (!this._active.length) this._handlerFb(this._ident, "UNHOOK", e);
		else {
			let n = !1, r = this._active.length - 1, i = !1;
			if (this._stack.paused && (r = this._stack.loopPosition - 1, n = t, i = this._stack.fallThrough, this._stack.paused = !1), !i && n === !1) {
				for (; r >= 0 && (n = this._active[r].unhook(e), n !== !0); r--) if (n instanceof Promise) return this._stack.paused = !0, this._stack.loopPosition = r, this._stack.fallThrough = !1, n;
				r--;
			}
			for (; r >= 0; r--) if (n = this._active[r].unhook(!1), n instanceof Promise) return this._stack.paused = !0, this._stack.loopPosition = r, this._stack.fallThrough = !0, n;
		}
		this._active = Eo, this._ident = 0;
	}
}, Oo = new So();
Oo.addParam(0);
var ko = class {
	constructor(e) {
		this._handler = e, this._data = "", this._params = Oo, this._hitLimit = !1;
	}
	hook(e) {
		this._params = e.length > 1 || e.params[0] ? e.clone() : Oo, this._data = "", this._hitLimit = !1;
	}
	put(e, t, n) {
		this._hitLimit || (this._data += le(e, t, n), this._data.length > 1e7 && (this._data = "", this._hitLimit = !0));
	}
	unhook(e) {
		let t = !1;
		if (this._hitLimit) t = !1;
		else if (e && (t = this._handler(this._data, this._params), t instanceof Promise)) return t.then((e) => (this._params = Oo, this._data = "", this._hitLimit = !1, e));
		return this._params = Oo, this._data = "", this._hitLimit = !1, t;
	}
}, Ao = class {
	constructor(e) {
		this.table = new Uint8Array(e);
	}
	setDefault(e, t) {
		this.table.fill(e << 4 | t);
	}
	add(e, t, n, r) {
		this.table[t << 8 | e] = n << 4 | r;
	}
	addMany(e, t, n, r) {
		for (let i = 0; i < e.length; i++) this.table[t << 8 | e[i]] = n << 4 | r;
	}
}, jo = 160, Mo = function() {
	let e = new Ao(4095), t = Array.apply(null, Array(256)).map((e, t) => t), n = (e, n) => t.slice(e, n), r = n(32, 127), i = n(0, 24);
	i.push(25), i.push.apply(i, n(28, 32));
	let a = n(0, 14), o;
	for (o in e.setDefault(1, 0), e.addMany(r, 0, 2, 0), a) e.addMany([
		24,
		26,
		153,
		154
	], o, 3, 0), e.addMany(n(128, 144), o, 3, 0), e.addMany(n(144, 152), o, 3, 0), e.add(156, o, 0, 0), e.add(27, o, 11, 1), e.add(157, o, 4, 8), e.addMany([
		152,
		158,
		159
	], o, 0, 7), e.add(155, o, 11, 3), e.add(144, o, 11, 9);
	return e.addMany(i, 0, 3, 0), e.addMany(i, 1, 3, 1), e.add(127, 1, 0, 1), e.addMany(i, 8, 0, 8), e.addMany(i, 3, 3, 3), e.add(127, 3, 0, 3), e.addMany(i, 4, 3, 4), e.add(127, 4, 0, 4), e.addMany(i, 6, 3, 6), e.addMany(i, 5, 3, 5), e.add(127, 5, 0, 5), e.addMany(i, 2, 3, 2), e.add(127, 2, 0, 2), e.add(93, 1, 4, 8), e.addMany(r, 8, 5, 8), e.add(127, 8, 5, 8), e.addMany([
		156,
		27,
		24,
		26,
		7
	], 8, 6, 0), e.addMany(n(28, 32), 8, 0, 8), e.addMany([
		88,
		94,
		95
	], 1, 0, 7), e.addMany(r, 7, 0, 7), e.addMany(i, 7, 0, 7), e.add(156, 7, 0, 0), e.add(127, 7, 0, 7), e.add(91, 1, 11, 3), e.addMany(n(64, 127), 3, 7, 0), e.addMany(n(48, 60), 3, 8, 4), e.addMany([
		60,
		61,
		62,
		63
	], 3, 9, 4), e.addMany(n(48, 60), 4, 8, 4), e.addMany(n(64, 127), 4, 7, 0), e.addMany([
		60,
		61,
		62,
		63
	], 4, 0, 6), e.addMany(n(32, 64), 6, 0, 6), e.add(127, 6, 0, 6), e.addMany(n(64, 127), 6, 0, 0), e.addMany(n(32, 48), 3, 9, 5), e.addMany(n(32, 48), 5, 9, 5), e.addMany(n(48, 64), 5, 0, 6), e.addMany(n(64, 127), 5, 7, 0), e.addMany(n(32, 48), 4, 9, 5), e.addMany(n(32, 48), 1, 9, 2), e.addMany(n(32, 48), 2, 9, 2), e.addMany(n(48, 127), 2, 10, 0), e.addMany(n(48, 80), 1, 10, 0), e.addMany(n(81, 88), 1, 10, 0), e.addMany([
		89,
		90,
		92
	], 1, 10, 0), e.addMany(n(96, 127), 1, 10, 0), e.add(80, 1, 11, 9), e.addMany(i, 9, 0, 9), e.add(127, 9, 0, 9), e.addMany(n(28, 32), 9, 0, 9), e.addMany(n(32, 48), 9, 9, 12), e.addMany(n(48, 60), 9, 8, 10), e.addMany([
		60,
		61,
		62,
		63
	], 9, 9, 10), e.addMany(i, 11, 0, 11), e.addMany(n(32, 128), 11, 0, 11), e.addMany(n(28, 32), 11, 0, 11), e.addMany(i, 10, 0, 10), e.add(127, 10, 0, 10), e.addMany(n(28, 32), 10, 0, 10), e.addMany(n(48, 60), 10, 8, 10), e.addMany([
		60,
		61,
		62,
		63
	], 10, 0, 11), e.addMany(n(32, 48), 10, 9, 12), e.addMany(i, 12, 0, 12), e.add(127, 12, 0, 12), e.addMany(n(28, 32), 12, 0, 12), e.addMany(n(32, 48), 12, 9, 12), e.addMany(n(48, 64), 12, 0, 11), e.addMany(n(64, 127), 12, 12, 13), e.addMany(n(64, 127), 10, 12, 13), e.addMany(n(64, 127), 9, 12, 13), e.addMany(i, 13, 13, 13), e.addMany(r, 13, 13, 13), e.add(127, 13, 0, 13), e.addMany([
		27,
		156,
		24,
		26
	], 13, 14, 0), e.add(jo, 0, 2, 0), e.add(jo, 8, 5, 8), e.add(jo, 6, 0, 6), e.add(jo, 11, 0, 11), e.add(jo, 13, 13, 13), e;
}(), No = class extends O {
	constructor(e = Mo) {
		super(), this._transitions = e, this._parseStack = {
			state: 0,
			handlers: [],
			handlerPos: 0,
			transition: 0,
			chunkPos: 0
		}, this.initialState = 0, this.currentState = this.initialState, this._params = new So(), this._params.addParam(0), this._collect = 0, this.precedingJoinState = 0, this._printHandlerFb = (e, t, n) => {}, this._executeHandlerFb = (e) => {}, this._csiHandlerFb = (e, t) => {}, this._escHandlerFb = (e) => {}, this._errorHandlerFb = (e) => e, this._printHandler = this._printHandlerFb, this._executeHandlers = Object.create(null), this._csiHandlers = Object.create(null), this._escHandlers = Object.create(null), this._register(D(() => {
			this._csiHandlers = Object.create(null), this._executeHandlers = Object.create(null), this._escHandlers = Object.create(null);
		})), this._oscParser = this._register(new wo()), this._dcsParser = this._register(new Do()), this._errorHandler = this._errorHandlerFb, this.registerEscHandler({ final: "\\" }, () => !0);
	}
	_identifier(e, t = [64, 126]) {
		let n = 0;
		if (e.prefix) {
			if (e.prefix.length > 1) throw Error("only one byte as prefix supported");
			if (n = e.prefix.charCodeAt(0), n && 60 > n || n > 63) throw Error("prefix must be in range 0x3c .. 0x3f");
		}
		if (e.intermediates) {
			if (e.intermediates.length > 2) throw Error("only two bytes as intermediates are supported");
			for (let t = 0; t < e.intermediates.length; ++t) {
				let r = e.intermediates.charCodeAt(t);
				if (32 > r || r > 47) throw Error("intermediate must be in range 0x20 .. 0x2f");
				n <<= 8, n |= r;
			}
		}
		if (e.final.length !== 1) throw Error("final must be a single byte");
		let r = e.final.charCodeAt(0);
		if (t[0] > r || r > t[1]) throw Error(`final must be in range ${t[0]} .. ${t[1]}`);
		return n <<= 8, n |= r, n;
	}
	identToString(e) {
		let t = [];
		for (; e;) t.push(String.fromCharCode(e & 255)), e >>= 8;
		return t.reverse().join("");
	}
	setPrintHandler(e) {
		this._printHandler = e;
	}
	clearPrintHandler() {
		this._printHandler = this._printHandlerFb;
	}
	registerEscHandler(e, t) {
		let n = this._identifier(e, [48, 126]);
		this._escHandlers[n] === void 0 && (this._escHandlers[n] = []);
		let r = this._escHandlers[n];
		return r.push(t), { dispose: () => {
			let e = r.indexOf(t);
			e !== -1 && r.splice(e, 1);
		} };
	}
	clearEscHandler(e) {
		this._escHandlers[this._identifier(e, [48, 126])] && delete this._escHandlers[this._identifier(e, [48, 126])];
	}
	setEscHandlerFallback(e) {
		this._escHandlerFb = e;
	}
	setExecuteHandler(e, t) {
		this._executeHandlers[e.charCodeAt(0)] = t;
	}
	clearExecuteHandler(e) {
		this._executeHandlers[e.charCodeAt(0)] && delete this._executeHandlers[e.charCodeAt(0)];
	}
	setExecuteHandlerFallback(e) {
		this._executeHandlerFb = e;
	}
	registerCsiHandler(e, t) {
		let n = this._identifier(e);
		this._csiHandlers[n] === void 0 && (this._csiHandlers[n] = []);
		let r = this._csiHandlers[n];
		return r.push(t), { dispose: () => {
			let e = r.indexOf(t);
			e !== -1 && r.splice(e, 1);
		} };
	}
	clearCsiHandler(e) {
		this._csiHandlers[this._identifier(e)] && delete this._csiHandlers[this._identifier(e)];
	}
	setCsiHandlerFallback(e) {
		this._csiHandlerFb = e;
	}
	registerDcsHandler(e, t) {
		return this._dcsParser.registerHandler(this._identifier(e), t);
	}
	clearDcsHandler(e) {
		this._dcsParser.clearHandler(this._identifier(e));
	}
	setDcsHandlerFallback(e) {
		this._dcsParser.setHandlerFallback(e);
	}
	registerOscHandler(e, t) {
		return this._oscParser.registerHandler(e, t);
	}
	clearOscHandler(e) {
		this._oscParser.clearHandler(e);
	}
	setOscHandlerFallback(e) {
		this._oscParser.setHandlerFallback(e);
	}
	setErrorHandler(e) {
		this._errorHandler = e;
	}
	clearErrorHandler() {
		this._errorHandler = this._errorHandlerFb;
	}
	reset() {
		this.currentState = this.initialState, this._oscParser.reset(), this._dcsParser.reset(), this._params.reset(), this._params.addParam(0), this._collect = 0, this.precedingJoinState = 0, this._parseStack.state !== 0 && (this._parseStack.state = 2, this._parseStack.handlers = []);
	}
	_preserveStack(e, t, n, r, i) {
		this._parseStack.state = e, this._parseStack.handlers = t, this._parseStack.handlerPos = n, this._parseStack.transition = r, this._parseStack.chunkPos = i;
	}
	parse(e, t, n) {
		let r = 0, i = 0, a = 0, o;
		if (this._parseStack.state) {
			if (this._parseStack.state === 2) this._parseStack.state = 0, a = this._parseStack.chunkPos + 1;
			else {
				if (n === void 0 || this._parseStack.state === 1) throw this._parseStack.state = 1, /* @__PURE__ */ Error("improper continuation due to previous async handler, giving up parsing");
				let t = this._parseStack.handlers, i = this._parseStack.handlerPos - 1;
				switch (this._parseStack.state) {
					case 3:
						if (n === !1 && i > -1) {
							for (; i >= 0 && (o = t[i](this._params), o !== !0); i--) if (o instanceof Promise) return this._parseStack.handlerPos = i, o;
						}
						this._parseStack.handlers = [];
						break;
					case 4:
						if (n === !1 && i > -1) {
							for (; i >= 0 && (o = t[i](), o !== !0); i--) if (o instanceof Promise) return this._parseStack.handlerPos = i, o;
						}
						this._parseStack.handlers = [];
						break;
					case 6:
						if (r = e[this._parseStack.chunkPos], o = this._dcsParser.unhook(r !== 24 && r !== 26, n), o) return o;
						r === 27 && (this._parseStack.transition |= 1), this._params.reset(), this._params.addParam(0), this._collect = 0;
						break;
					case 5:
						if (r = e[this._parseStack.chunkPos], o = this._oscParser.end(r !== 24 && r !== 26, n), o) return o;
						r === 27 && (this._parseStack.transition |= 1), this._params.reset(), this._params.addParam(0), this._collect = 0;
				}
				this._parseStack.state = 0, a = this._parseStack.chunkPos + 1, this.precedingJoinState = 0, this.currentState = this._parseStack.transition & 15;
			}
		}
		for (let n = a; n < t; ++n) {
			switch (r = e[n], i = this._transitions.table[this.currentState << 8 | (r < 160 ? r : jo)], i >> 4) {
				case 2:
					for (let i = n + 1;; ++i) if (i >= t || (r = e[i]) < 32 || r > 126 && r < jo || ++i >= t || (r = e[i]) < 32 || r > 126 && r < jo || ++i >= t || (r = e[i]) < 32 || r > 126 && r < jo || ++i >= t || (r = e[i]) < 32 || r > 126 && r < jo) {
						this._printHandler(e, n, i), n = i - 1;
						break;
					}
					break;
				case 3:
					this._executeHandlers[r] ? this._executeHandlers[r]() : this._executeHandlerFb(r), this.precedingJoinState = 0;
					break;
				case 0: break;
				case 1:
					if (this._errorHandler({
						position: n,
						code: r,
						currentState: this.currentState,
						collect: this._collect,
						params: this._params,
						abort: !1
					}).abort) return;
					break;
				case 7:
					let a = this._csiHandlers[this._collect << 8 | r], s = a ? a.length - 1 : -1;
					for (; s >= 0 && (o = a[s](this._params), o !== !0); s--) if (o instanceof Promise) return this._preserveStack(3, a, s, i, n), o;
					s < 0 && this._csiHandlerFb(this._collect << 8 | r, this._params), this.precedingJoinState = 0;
					break;
				case 8:
					do
						switch (r) {
							case 59:
								this._params.addParam(0);
								break;
							case 58:
								this._params.addSubParam(-1);
								break;
							default: this._params.addDigit(r - 48);
						}
					while (++n < t && (r = e[n]) > 47 && r < 60);
					n--;
					break;
				case 9:
					this._collect <<= 8, this._collect |= r;
					break;
				case 10:
					let c = this._escHandlers[this._collect << 8 | r], l = c ? c.length - 1 : -1;
					for (; l >= 0 && (o = c[l](), o !== !0); l--) if (o instanceof Promise) return this._preserveStack(4, c, l, i, n), o;
					l < 0 && this._escHandlerFb(this._collect << 8 | r), this.precedingJoinState = 0;
					break;
				case 11:
					this._params.reset(), this._params.addParam(0), this._collect = 0;
					break;
				case 12:
					this._dcsParser.hook(this._collect << 8 | r, this._params);
					break;
				case 13:
					for (let i = n + 1;; ++i) if (i >= t || (r = e[i]) === 24 || r === 26 || r === 27 || r > 127 && r < jo) {
						this._dcsParser.put(e, n, i), n = i - 1;
						break;
					}
					break;
				case 14:
					if (o = this._dcsParser.unhook(r !== 24 && r !== 26), o) return this._preserveStack(6, [], 0, i, n), o;
					r === 27 && (i |= 1), this._params.reset(), this._params.addParam(0), this._collect = 0, this.precedingJoinState = 0;
					break;
				case 4:
					this._oscParser.start();
					break;
				case 5:
					for (let i = n + 1;; i++) if (i >= t || (r = e[i]) < 32 || r > 127 && r < jo) {
						this._oscParser.put(e, n, i), n = i - 1;
						break;
					}
					break;
				case 6:
					if (o = this._oscParser.end(r !== 24 && r !== 26), o) return this._preserveStack(5, [], 0, i, n), o;
					r === 27 && (i |= 1), this._params.reset(), this._params.addParam(0), this._collect = 0, this.precedingJoinState = 0;
			}
			this.currentState = i & 15;
		}
	}
}, Po = /^([\da-f])\/([\da-f])\/([\da-f])$|^([\da-f]{2})\/([\da-f]{2})\/([\da-f]{2})$|^([\da-f]{3})\/([\da-f]{3})\/([\da-f]{3})$|^([\da-f]{4})\/([\da-f]{4})\/([\da-f]{4})$/, Fo = /^[\da-f]+$/;
function Io(e) {
	if (!e) return;
	let t = e.toLowerCase();
	if (t.indexOf("rgb:") === 0) {
		t = t.slice(4);
		let e = Po.exec(t);
		if (e) {
			let t = e[1] ? 15 : e[4] ? 255 : e[7] ? 4095 : 65535;
			return [
				Math.round(parseInt(e[1] || e[4] || e[7] || e[10], 16) / t * 255),
				Math.round(parseInt(e[2] || e[5] || e[8] || e[11], 16) / t * 255),
				Math.round(parseInt(e[3] || e[6] || e[9] || e[12], 16) / t * 255)
			];
		}
	} else if (t.indexOf("#") === 0 && (t = t.slice(1), Fo.exec(t) && [
		3,
		6,
		9,
		12
	].includes(t.length))) {
		let e = t.length / 3, n = [
			0,
			0,
			0
		];
		for (let r = 0; r < 3; ++r) {
			let i = parseInt(t.slice(e * r, e * r + e), 16);
			n[r] = e === 1 ? i << 4 : e === 2 ? i : e === 3 ? i >> 4 : i >> 8;
		}
		return n;
	}
}
function Lo(e, t) {
	let n = e.toString(16), r = n.length < 2 ? "0" + n : n;
	switch (t) {
		case 4: return n[0];
		case 8: return r;
		case 12: return (r + r).slice(0, 3);
		default: return r + r;
	}
}
function Ro(e, t = 16) {
	let [n, r, i] = e;
	return `rgb:${Lo(n, t)}/${Lo(r, t)}/${Lo(i, t)}`;
}
var zo = {
	"(": 0,
	")": 1,
	"*": 2,
	"+": 3,
	"-": 1,
	".": 2
}, Bo = 131072, Vo = 10;
function Ho(e, t) {
	if (e > 24) return t.setWinLines || !1;
	switch (e) {
		case 1: return !!t.restoreWin;
		case 2: return !!t.minimizeWin;
		case 3: return !!t.setWinPosition;
		case 4: return !!t.setWinSizePixels;
		case 5: return !!t.raiseWin;
		case 6: return !!t.lowerWin;
		case 7: return !!t.refreshWin;
		case 8: return !!t.setWinSizeChars;
		case 9: return !!t.maximizeWin;
		case 10: return !!t.fullscreenWin;
		case 11: return !!t.getWinState;
		case 13: return !!t.getWinPosition;
		case 14: return !!t.getWinSizePixels;
		case 15: return !!t.getScreenSizePixels;
		case 16: return !!t.getCellSizePixels;
		case 18: return !!t.getWinSizeChars;
		case 19: return !!t.getScreenSizeChars;
		case 20: return !!t.getIconTitle;
		case 21: return !!t.getWinTitle;
		case 22: return !!t.pushTitle;
		case 23: return !!t.popTitle;
		case 24: return !!t.setWinLines;
	}
	return !1;
}
var Uo = 5e3, Wo = 0, Go = class extends O {
	constructor(e, t, n, r, i, a, o, s, c = new No()) {
		super(), this._bufferService = e, this._charsetService = t, this._coreService = n, this._logService = r, this._optionsService = i, this._oscLinkService = a, this._coreMouseService = o, this._unicodeService = s, this._parser = c, this._parseBuffer = /* @__PURE__ */ new Uint32Array(4096), this._stringDecoder = new ue(), this._utf8Decoder = new S(), this._windowTitle = "", this._iconName = "", this._windowTitleStack = [], this._iconNameStack = [], this._curAttrData = V.clone(), this._eraseAttrDataInternal = V.clone(), this._onRequestBell = this._register(new A()), this.onRequestBell = this._onRequestBell.event, this._onRequestRefreshRows = this._register(new A()), this.onRequestRefreshRows = this._onRequestRefreshRows.event, this._onRequestReset = this._register(new A()), this.onRequestReset = this._onRequestReset.event, this._onRequestSendFocus = this._register(new A()), this.onRequestSendFocus = this._onRequestSendFocus.event, this._onRequestSyncScrollBar = this._register(new A()), this.onRequestSyncScrollBar = this._onRequestSyncScrollBar.event, this._onRequestWindowsOptionsReport = this._register(new A()), this.onRequestWindowsOptionsReport = this._onRequestWindowsOptionsReport.event, this._onA11yChar = this._register(new A()), this.onA11yChar = this._onA11yChar.event, this._onA11yTab = this._register(new A()), this.onA11yTab = this._onA11yTab.event, this._onCursorMove = this._register(new A()), this.onCursorMove = this._onCursorMove.event, this._onLineFeed = this._register(new A()), this.onLineFeed = this._onLineFeed.event, this._onScroll = this._register(new A()), this.onScroll = this._onScroll.event, this._onTitleChange = this._register(new A()), this.onTitleChange = this._onTitleChange.event, this._onColor = this._register(new A()), this.onColor = this._onColor.event, this._parseStack = {
			paused: !1,
			cursorStartX: 0,
			cursorStartY: 0,
			decodedLength: 0,
			position: 0
		}, this._specialColors = [
			256,
			257,
			258
		], this._register(this._parser), this._dirtyRowTracker = new Ko(this._bufferService), this._activeBuffer = this._bufferService.buffer, this._register(this._bufferService.buffers.onBufferActivate((e) => this._activeBuffer = e.activeBuffer)), this._parser.setCsiHandlerFallback((e, t) => {
			this._logService.debug("Unknown CSI code: ", {
				identifier: this._parser.identToString(e),
				params: t.toArray()
			});
		}), this._parser.setEscHandlerFallback((e) => {
			this._logService.debug("Unknown ESC code: ", { identifier: this._parser.identToString(e) });
		}), this._parser.setExecuteHandlerFallback((e) => {
			this._logService.debug("Unknown EXECUTE code: ", { code: e });
		}), this._parser.setOscHandlerFallback((e, t, n) => {
			this._logService.debug("Unknown OSC code: ", {
				identifier: e,
				action: t,
				data: n
			});
		}), this._parser.setDcsHandlerFallback((e, t, n) => {
			t === "HOOK" && (n = n.toArray()), this._logService.debug("Unknown DCS code: ", {
				identifier: this._parser.identToString(e),
				action: t,
				payload: n
			});
		}), this._parser.setPrintHandler((e, t, n) => this.print(e, t, n)), this._parser.registerCsiHandler({ final: "@" }, (e) => this.insertChars(e)), this._parser.registerCsiHandler({
			intermediates: " ",
			final: "@"
		}, (e) => this.scrollLeft(e)), this._parser.registerCsiHandler({ final: "A" }, (e) => this.cursorUp(e)), this._parser.registerCsiHandler({
			intermediates: " ",
			final: "A"
		}, (e) => this.scrollRight(e)), this._parser.registerCsiHandler({ final: "B" }, (e) => this.cursorDown(e)), this._parser.registerCsiHandler({ final: "C" }, (e) => this.cursorForward(e)), this._parser.registerCsiHandler({ final: "D" }, (e) => this.cursorBackward(e)), this._parser.registerCsiHandler({ final: "E" }, (e) => this.cursorNextLine(e)), this._parser.registerCsiHandler({ final: "F" }, (e) => this.cursorPrecedingLine(e)), this._parser.registerCsiHandler({ final: "G" }, (e) => this.cursorCharAbsolute(e)), this._parser.registerCsiHandler({ final: "H" }, (e) => this.cursorPosition(e)), this._parser.registerCsiHandler({ final: "I" }, (e) => this.cursorForwardTab(e)), this._parser.registerCsiHandler({ final: "J" }, (e) => this.eraseInDisplay(e, !1)), this._parser.registerCsiHandler({
			prefix: "?",
			final: "J"
		}, (e) => this.eraseInDisplay(e, !0)), this._parser.registerCsiHandler({ final: "K" }, (e) => this.eraseInLine(e, !1)), this._parser.registerCsiHandler({
			prefix: "?",
			final: "K"
		}, (e) => this.eraseInLine(e, !0)), this._parser.registerCsiHandler({ final: "L" }, (e) => this.insertLines(e)), this._parser.registerCsiHandler({ final: "M" }, (e) => this.deleteLines(e)), this._parser.registerCsiHandler({ final: "P" }, (e) => this.deleteChars(e)), this._parser.registerCsiHandler({ final: "S" }, (e) => this.scrollUp(e)), this._parser.registerCsiHandler({ final: "T" }, (e) => this.scrollDown(e)), this._parser.registerCsiHandler({ final: "X" }, (e) => this.eraseChars(e)), this._parser.registerCsiHandler({ final: "Z" }, (e) => this.cursorBackwardTab(e)), this._parser.registerCsiHandler({ final: "`" }, (e) => this.charPosAbsolute(e)), this._parser.registerCsiHandler({ final: "a" }, (e) => this.hPositionRelative(e)), this._parser.registerCsiHandler({ final: "b" }, (e) => this.repeatPrecedingCharacter(e)), this._parser.registerCsiHandler({ final: "c" }, (e) => this.sendDeviceAttributesPrimary(e)), this._parser.registerCsiHandler({
			prefix: ">",
			final: "c"
		}, (e) => this.sendDeviceAttributesSecondary(e)), this._parser.registerCsiHandler({ final: "d" }, (e) => this.linePosAbsolute(e)), this._parser.registerCsiHandler({ final: "e" }, (e) => this.vPositionRelative(e)), this._parser.registerCsiHandler({ final: "f" }, (e) => this.hVPosition(e)), this._parser.registerCsiHandler({ final: "g" }, (e) => this.tabClear(e)), this._parser.registerCsiHandler({ final: "h" }, (e) => this.setMode(e)), this._parser.registerCsiHandler({
			prefix: "?",
			final: "h"
		}, (e) => this.setModePrivate(e)), this._parser.registerCsiHandler({ final: "l" }, (e) => this.resetMode(e)), this._parser.registerCsiHandler({
			prefix: "?",
			final: "l"
		}, (e) => this.resetModePrivate(e)), this._parser.registerCsiHandler({ final: "m" }, (e) => this.charAttributes(e)), this._parser.registerCsiHandler({ final: "n" }, (e) => this.deviceStatus(e)), this._parser.registerCsiHandler({
			prefix: "?",
			final: "n"
		}, (e) => this.deviceStatusPrivate(e)), this._parser.registerCsiHandler({
			intermediates: "!",
			final: "p"
		}, (e) => this.softReset(e)), this._parser.registerCsiHandler({
			intermediates: " ",
			final: "q"
		}, (e) => this.setCursorStyle(e)), this._parser.registerCsiHandler({ final: "r" }, (e) => this.setScrollRegion(e)), this._parser.registerCsiHandler({ final: "s" }, (e) => this.saveCursor(e)), this._parser.registerCsiHandler({ final: "t" }, (e) => this.windowOptions(e)), this._parser.registerCsiHandler({ final: "u" }, (e) => this.restoreCursor(e)), this._parser.registerCsiHandler({
			intermediates: "'",
			final: "}"
		}, (e) => this.insertColumns(e)), this._parser.registerCsiHandler({
			intermediates: "'",
			final: "~"
		}, (e) => this.deleteColumns(e)), this._parser.registerCsiHandler({
			intermediates: "\"",
			final: "q"
		}, (e) => this.selectProtected(e)), this._parser.registerCsiHandler({
			intermediates: "$",
			final: "p"
		}, (e) => this.requestMode(e, !0)), this._parser.registerCsiHandler({
			prefix: "?",
			intermediates: "$",
			final: "p"
		}, (e) => this.requestMode(e, !1)), this._parser.setExecuteHandler(M.BEL, () => this.bell()), this._parser.setExecuteHandler(M.LF, () => this.lineFeed()), this._parser.setExecuteHandler(M.VT, () => this.lineFeed()), this._parser.setExecuteHandler(M.FF, () => this.lineFeed()), this._parser.setExecuteHandler(M.CR, () => this.carriageReturn()), this._parser.setExecuteHandler(M.BS, () => this.backspace()), this._parser.setExecuteHandler(M.HT, () => this.tab()), this._parser.setExecuteHandler(M.SO, () => this.shiftOut()), this._parser.setExecuteHandler(M.SI, () => this.shiftIn()), this._parser.setExecuteHandler(Gr.IND, () => this.index()), this._parser.setExecuteHandler(Gr.NEL, () => this.nextLine()), this._parser.setExecuteHandler(Gr.HTS, () => this.tabSet()), this._parser.registerOscHandler(0, new To((e) => (this.setTitle(e), this.setIconName(e), !0))), this._parser.registerOscHandler(1, new To((e) => this.setIconName(e))), this._parser.registerOscHandler(2, new To((e) => this.setTitle(e))), this._parser.registerOscHandler(4, new To((e) => this.setOrReportIndexedColor(e))), this._parser.registerOscHandler(8, new To((e) => this.setHyperlink(e))), this._parser.registerOscHandler(10, new To((e) => this.setOrReportFgColor(e))), this._parser.registerOscHandler(11, new To((e) => this.setOrReportBgColor(e))), this._parser.registerOscHandler(12, new To((e) => this.setOrReportCursorColor(e))), this._parser.registerOscHandler(104, new To((e) => this.restoreIndexedColor(e))), this._parser.registerOscHandler(110, new To((e) => this.restoreFgColor(e))), this._parser.registerOscHandler(111, new To((e) => this.restoreBgColor(e))), this._parser.registerOscHandler(112, new To((e) => this.restoreCursorColor(e))), this._parser.registerEscHandler({ final: "7" }, () => this.saveCursor()), this._parser.registerEscHandler({ final: "8" }, () => this.restoreCursor()), this._parser.registerEscHandler({ final: "D" }, () => this.index()), this._parser.registerEscHandler({ final: "E" }, () => this.nextLine()), this._parser.registerEscHandler({ final: "H" }, () => this.tabSet()), this._parser.registerEscHandler({ final: "M" }, () => this.reverseIndex()), this._parser.registerEscHandler({ final: "=" }, () => this.keypadApplicationMode()), this._parser.registerEscHandler({ final: ">" }, () => this.keypadNumericMode()), this._parser.registerEscHandler({ final: "c" }, () => this.fullReset()), this._parser.registerEscHandler({ final: "n" }, () => this.setgLevel(2)), this._parser.registerEscHandler({ final: "o" }, () => this.setgLevel(3)), this._parser.registerEscHandler({ final: "|" }, () => this.setgLevel(3)), this._parser.registerEscHandler({ final: "}" }, () => this.setgLevel(2)), this._parser.registerEscHandler({ final: "~" }, () => this.setgLevel(1)), this._parser.registerEscHandler({
			intermediates: "%",
			final: "@"
		}, () => this.selectDefaultCharset()), this._parser.registerEscHandler({
			intermediates: "%",
			final: "G"
		}, () => this.selectDefaultCharset());
		for (let e in H) this._parser.registerEscHandler({
			intermediates: "(",
			final: e
		}, () => this.selectCharset("(" + e)), this._parser.registerEscHandler({
			intermediates: ")",
			final: e
		}, () => this.selectCharset(")" + e)), this._parser.registerEscHandler({
			intermediates: "*",
			final: e
		}, () => this.selectCharset("*" + e)), this._parser.registerEscHandler({
			intermediates: "+",
			final: e
		}, () => this.selectCharset("+" + e)), this._parser.registerEscHandler({
			intermediates: "-",
			final: e
		}, () => this.selectCharset("-" + e)), this._parser.registerEscHandler({
			intermediates: ".",
			final: e
		}, () => this.selectCharset("." + e)), this._parser.registerEscHandler({
			intermediates: "/",
			final: e
		}, () => this.selectCharset("/" + e));
		this._parser.registerEscHandler({
			intermediates: "#",
			final: "8"
		}, () => this.screenAlignmentPattern()), this._parser.setErrorHandler((e) => (this._logService.error("Parsing error: ", e), e)), this._parser.registerDcsHandler({
			intermediates: "$",
			final: "q"
		}, new ko((e, t) => this.requestStatusString(e, t)));
	}
	getAttrData() {
		return this._curAttrData;
	}
	_preserveStack(e, t, n, r) {
		this._parseStack.paused = !0, this._parseStack.cursorStartX = e, this._parseStack.cursorStartY = t, this._parseStack.decodedLength = n, this._parseStack.position = r;
	}
	_logSlowResolvingAsync(e) {
		this._logService.logLevel <= 3 && Promise.race([e, new Promise((e, t) => setTimeout(() => t("#SLOW_TIMEOUT"), Uo))]).catch((e) => {
			if (e !== "#SLOW_TIMEOUT") throw e;
			console.warn(`async parser handler taking longer than ${Uo} ms`);
		});
	}
	_getCurrentLinkId() {
		return this._curAttrData.extended.urlId;
	}
	parse(e, t) {
		let n, r = this._activeBuffer.x, i = this._activeBuffer.y, a = 0, o = this._parseStack.paused;
		if (o) {
			if (n = this._parser.parse(this._parseBuffer, this._parseStack.decodedLength, t)) return this._logSlowResolvingAsync(n), n;
			r = this._parseStack.cursorStartX, i = this._parseStack.cursorStartY, this._parseStack.paused = !1, e.length > Bo && (a = this._parseStack.position + Bo);
		}
		if (this._logService.logLevel <= 1 && this._logService.debug(`parsing data ${typeof e == "string" ? ` "${e}"` : ` "${Array.prototype.map.call(e, (e) => String.fromCharCode(e)).join("")}"`}`), this._logService.logLevel === 0 && this._logService.trace("parsing data (codes)", typeof e == "string" ? e.split("").map((e) => e.charCodeAt(0)) : e), this._parseBuffer.length < e.length && this._parseBuffer.length < Bo && (this._parseBuffer = new Uint32Array(Math.min(e.length, Bo))), o || this._dirtyRowTracker.clearRange(), e.length > Bo) for (let t = a; t < e.length; t += Bo) {
			let a = t + Bo < e.length ? t + Bo : e.length, o = typeof e == "string" ? this._stringDecoder.decode(e.substring(t, a), this._parseBuffer) : this._utf8Decoder.decode(e.subarray(t, a), this._parseBuffer);
			if (n = this._parser.parse(this._parseBuffer, o)) return this._preserveStack(r, i, o, t), this._logSlowResolvingAsync(n), n;
		}
		else if (!o) {
			let t = typeof e == "string" ? this._stringDecoder.decode(e, this._parseBuffer) : this._utf8Decoder.decode(e, this._parseBuffer);
			if (n = this._parser.parse(this._parseBuffer, t)) return this._preserveStack(r, i, t, 0), this._logSlowResolvingAsync(n), n;
		}
		(this._activeBuffer.x !== r || this._activeBuffer.y !== i) && this._onCursorMove.fire();
		let s = this._dirtyRowTracker.end + (this._bufferService.buffer.ybase - this._bufferService.buffer.ydisp), c = this._dirtyRowTracker.start + (this._bufferService.buffer.ybase - this._bufferService.buffer.ydisp);
		c < this._bufferService.rows && this._onRequestRefreshRows.fire({
			start: Math.min(c, this._bufferService.rows - 1),
			end: Math.min(s, this._bufferService.rows - 1)
		});
	}
	print(e, t, n) {
		let r, i, a = this._charsetService.charset, o = this._optionsService.rawOptions.screenReaderMode, s = this._bufferService.cols, c = this._coreService.decPrivateModes.wraparound, l = this._coreService.modes.insertMode, u = this._curAttrData, d = this._activeBuffer.lines.get(this._activeBuffer.ybase + this._activeBuffer.y);
		this._dirtyRowTracker.markDirty(this._activeBuffer.y), this._activeBuffer.x && n - t > 0 && d.getWidth(this._activeBuffer.x - 1) === 2 && d.setCellFromCodepoint(this._activeBuffer.x - 1, 0, 1, u);
		let f = this._parser.precedingJoinState;
		for (let p = t; p < n; ++p) {
			if (r = e[p], r < 127 && a) {
				let e = a[String.fromCharCode(r)];
				e && (r = e.charCodeAt(0));
			}
			let t = this._unicodeService.charProperties(r, f);
			i = _o.extractWidth(t);
			let n = _o.extractShouldJoin(t), m = n ? _o.extractWidth(f) : 0;
			if (f = t, o && this._onA11yChar.fire(ce(r)), this._getCurrentLinkId() && this._oscLinkService.addLineToLink(this._getCurrentLinkId(), this._activeBuffer.ybase + this._activeBuffer.y), this._activeBuffer.x + i - m > s) {
				if (c) {
					let e = d, t = this._activeBuffer.x - m;
					for (this._activeBuffer.x = m, this._activeBuffer.y++, this._activeBuffer.y === this._activeBuffer.scrollBottom + 1 ? (this._activeBuffer.y--, this._bufferService.scroll(this._eraseAttrData(), !0)) : (this._activeBuffer.y >= this._bufferService.rows && (this._activeBuffer.y = this._bufferService.rows - 1), this._activeBuffer.lines.get(this._activeBuffer.ybase + this._activeBuffer.y).isWrapped = !0), d = this._activeBuffer.lines.get(this._activeBuffer.ybase + this._activeBuffer.y), m > 0 && d instanceof Ra && d.copyCellsFrom(e, t, 0, m, !1); t < s;) e.setCellFromCodepoint(t++, 0, 1, u);
				} else if (this._activeBuffer.x = s - 1, i === 2) continue;
			}
			if (n && this._activeBuffer.x) {
				let e = d.getWidth(this._activeBuffer.x - 1) ? 1 : 2;
				d.addCodepointToCell(this._activeBuffer.x - e, r, i);
				for (let e = i - m; --e >= 0;) d.setCellFromCodepoint(this._activeBuffer.x++, 0, 0, u);
			} else if (l && (d.insertCells(this._activeBuffer.x, i - m, this._activeBuffer.getNullCell(u)), d.getWidth(s - 1) === 2 && d.setCellFromCodepoint(s - 1, 0, 1, u)), d.setCellFromCodepoint(this._activeBuffer.x++, r, i, u), i > 0) for (; --i;) d.setCellFromCodepoint(this._activeBuffer.x++, 0, 0, u);
		}
		this._parser.precedingJoinState = f, this._activeBuffer.x < s && n - t > 0 && d.getWidth(this._activeBuffer.x) === 0 && !d.hasContent(this._activeBuffer.x) && d.setCellFromCodepoint(this._activeBuffer.x, 0, 1, u), this._dirtyRowTracker.markDirty(this._activeBuffer.y);
	}
	registerCsiHandler(e, t) {
		return e.final === "t" && !e.prefix && !e.intermediates ? this._parser.registerCsiHandler(e, (e) => !Ho(e.params[0], this._optionsService.rawOptions.windowOptions) || t(e)) : this._parser.registerCsiHandler(e, t);
	}
	registerDcsHandler(e, t) {
		return this._parser.registerDcsHandler(e, new ko(t));
	}
	registerEscHandler(e, t) {
		return this._parser.registerEscHandler(e, t);
	}
	registerOscHandler(e, t) {
		return this._parser.registerOscHandler(e, new To(t));
	}
	bell() {
		return this._onRequestBell.fire(), !0;
	}
	lineFeed() {
		return this._dirtyRowTracker.markDirty(this._activeBuffer.y), this._optionsService.rawOptions.convertEol && (this._activeBuffer.x = 0), this._activeBuffer.y++, this._activeBuffer.y === this._activeBuffer.scrollBottom + 1 ? (this._activeBuffer.y--, this._bufferService.scroll(this._eraseAttrData())) : this._activeBuffer.y >= this._bufferService.rows ? this._activeBuffer.y = this._bufferService.rows - 1 : this._activeBuffer.lines.get(this._activeBuffer.ybase + this._activeBuffer.y).isWrapped = !1, this._activeBuffer.x >= this._bufferService.cols && this._activeBuffer.x--, this._dirtyRowTracker.markDirty(this._activeBuffer.y), this._onLineFeed.fire(), !0;
	}
	carriageReturn() {
		return this._activeBuffer.x = 0, !0;
	}
	backspace() {
		if (!this._coreService.decPrivateModes.reverseWraparound) return this._restrictCursor(), this._activeBuffer.x > 0 && this._activeBuffer.x--, !0;
		if (this._restrictCursor(this._bufferService.cols), this._activeBuffer.x > 0) this._activeBuffer.x--;
		else if (this._activeBuffer.x === 0 && this._activeBuffer.y > this._activeBuffer.scrollTop && this._activeBuffer.y <= this._activeBuffer.scrollBottom && this._activeBuffer.lines.get(this._activeBuffer.ybase + this._activeBuffer.y)?.isWrapped) {
			this._activeBuffer.lines.get(this._activeBuffer.ybase + this._activeBuffer.y).isWrapped = !1, this._activeBuffer.y--, this._activeBuffer.x = this._bufferService.cols - 1;
			let e = this._activeBuffer.lines.get(this._activeBuffer.ybase + this._activeBuffer.y);
			e.hasWidth(this._activeBuffer.x) && !e.hasContent(this._activeBuffer.x) && this._activeBuffer.x--;
		}
		return this._restrictCursor(), !0;
	}
	tab() {
		if (this._activeBuffer.x >= this._bufferService.cols) return !0;
		let e = this._activeBuffer.x;
		return this._activeBuffer.x = this._activeBuffer.nextStop(), this._optionsService.rawOptions.screenReaderMode && this._onA11yTab.fire(this._activeBuffer.x - e), !0;
	}
	shiftOut() {
		return this._charsetService.setgLevel(1), !0;
	}
	shiftIn() {
		return this._charsetService.setgLevel(0), !0;
	}
	_restrictCursor(e = this._bufferService.cols - 1) {
		this._activeBuffer.x = Math.min(e, Math.max(0, this._activeBuffer.x)), this._activeBuffer.y = this._coreService.decPrivateModes.origin ? Math.min(this._activeBuffer.scrollBottom, Math.max(this._activeBuffer.scrollTop, this._activeBuffer.y)) : Math.min(this._bufferService.rows - 1, Math.max(0, this._activeBuffer.y)), this._dirtyRowTracker.markDirty(this._activeBuffer.y);
	}
	_setCursor(e, t) {
		this._dirtyRowTracker.markDirty(this._activeBuffer.y), this._coreService.decPrivateModes.origin ? (this._activeBuffer.x = e, this._activeBuffer.y = this._activeBuffer.scrollTop + t) : (this._activeBuffer.x = e, this._activeBuffer.y = t), this._restrictCursor(), this._dirtyRowTracker.markDirty(this._activeBuffer.y);
	}
	_moveCursor(e, t) {
		this._restrictCursor(), this._setCursor(this._activeBuffer.x + e, this._activeBuffer.y + t);
	}
	cursorUp(e) {
		let t = this._activeBuffer.y - this._activeBuffer.scrollTop;
		return t >= 0 ? this._moveCursor(0, -Math.min(t, e.params[0] || 1)) : this._moveCursor(0, -(e.params[0] || 1)), !0;
	}
	cursorDown(e) {
		let t = this._activeBuffer.scrollBottom - this._activeBuffer.y;
		return t >= 0 ? this._moveCursor(0, Math.min(t, e.params[0] || 1)) : this._moveCursor(0, e.params[0] || 1), !0;
	}
	cursorForward(e) {
		return this._moveCursor(e.params[0] || 1, 0), !0;
	}
	cursorBackward(e) {
		return this._moveCursor(-(e.params[0] || 1), 0), !0;
	}
	cursorNextLine(e) {
		return this.cursorDown(e), this._activeBuffer.x = 0, !0;
	}
	cursorPrecedingLine(e) {
		return this.cursorUp(e), this._activeBuffer.x = 0, !0;
	}
	cursorCharAbsolute(e) {
		return this._setCursor((e.params[0] || 1) - 1, this._activeBuffer.y), !0;
	}
	cursorPosition(e) {
		return this._setCursor(e.length >= 2 ? (e.params[1] || 1) - 1 : 0, (e.params[0] || 1) - 1), !0;
	}
	charPosAbsolute(e) {
		return this._setCursor((e.params[0] || 1) - 1, this._activeBuffer.y), !0;
	}
	hPositionRelative(e) {
		return this._moveCursor(e.params[0] || 1, 0), !0;
	}
	linePosAbsolute(e) {
		return this._setCursor(this._activeBuffer.x, (e.params[0] || 1) - 1), !0;
	}
	vPositionRelative(e) {
		return this._moveCursor(0, e.params[0] || 1), !0;
	}
	hVPosition(e) {
		return this.cursorPosition(e), !0;
	}
	tabClear(e) {
		let t = e.params[0];
		return t === 0 ? delete this._activeBuffer.tabs[this._activeBuffer.x] : t === 3 && (this._activeBuffer.tabs = {}), !0;
	}
	cursorForwardTab(e) {
		if (this._activeBuffer.x >= this._bufferService.cols) return !0;
		let t = e.params[0] || 1;
		for (; t--;) this._activeBuffer.x = this._activeBuffer.nextStop();
		return !0;
	}
	cursorBackwardTab(e) {
		if (this._activeBuffer.x >= this._bufferService.cols) return !0;
		let t = e.params[0] || 1;
		for (; t--;) this._activeBuffer.x = this._activeBuffer.prevStop();
		return !0;
	}
	selectProtected(e) {
		let t = e.params[0];
		return t === 1 && (this._curAttrData.bg |= 536870912), (t === 2 || t === 0) && (this._curAttrData.bg &= -536870913), !0;
	}
	_eraseInBufferLine(e, t, n, r = !1, i = !1) {
		let a = this._activeBuffer.lines.get(this._activeBuffer.ybase + e);
		a.replaceCells(t, n, this._activeBuffer.getNullCell(this._eraseAttrData()), i), r && (a.isWrapped = !1);
	}
	_resetBufferLine(e, t = !1) {
		let n = this._activeBuffer.lines.get(this._activeBuffer.ybase + e);
		n && (n.fill(this._activeBuffer.getNullCell(this._eraseAttrData()), t), this._bufferService.buffer.clearMarkers(this._activeBuffer.ybase + e), n.isWrapped = !1);
	}
	eraseInDisplay(e, t = !1) {
		this._restrictCursor(this._bufferService.cols);
		let n;
		switch (e.params[0]) {
			case 0:
				for (n = this._activeBuffer.y, this._dirtyRowTracker.markDirty(n), this._eraseInBufferLine(n++, this._activeBuffer.x, this._bufferService.cols, this._activeBuffer.x === 0, t); n < this._bufferService.rows; n++) this._resetBufferLine(n, t);
				this._dirtyRowTracker.markDirty(n);
				break;
			case 1:
				for (n = this._activeBuffer.y, this._dirtyRowTracker.markDirty(n), this._eraseInBufferLine(n, 0, this._activeBuffer.x + 1, !0, t), this._activeBuffer.x + 1 >= this._bufferService.cols && (this._activeBuffer.lines.get(n + 1).isWrapped = !1); n--;) this._resetBufferLine(n, t);
				this._dirtyRowTracker.markDirty(0);
				break;
			case 2:
				if (this._optionsService.rawOptions.scrollOnEraseInDisplay) {
					for (n = this._bufferService.rows, this._dirtyRowTracker.markRangeDirty(0, n - 1); n-- && !this._activeBuffer.lines.get(this._activeBuffer.ybase + n)?.getTrimmedLength(););
					for (; n >= 0; n--) this._bufferService.scroll(this._eraseAttrData());
				} else {
					for (n = this._bufferService.rows, this._dirtyRowTracker.markDirty(n - 1); n--;) this._resetBufferLine(n, t);
					this._dirtyRowTracker.markDirty(0);
				}
				break;
			case 3:
				let e = this._activeBuffer.lines.length - this._bufferService.rows;
				e > 0 && (this._activeBuffer.lines.trimStart(e), this._activeBuffer.ybase = Math.max(this._activeBuffer.ybase - e, 0), this._activeBuffer.ydisp = Math.max(this._activeBuffer.ydisp - e, 0), this._onScroll.fire(0));
		}
		return !0;
	}
	eraseInLine(e, t = !1) {
		switch (this._restrictCursor(this._bufferService.cols), e.params[0]) {
			case 0:
				this._eraseInBufferLine(this._activeBuffer.y, this._activeBuffer.x, this._bufferService.cols, this._activeBuffer.x === 0, t);
				break;
			case 1:
				this._eraseInBufferLine(this._activeBuffer.y, 0, this._activeBuffer.x + 1, !1, t);
				break;
			case 2: this._eraseInBufferLine(this._activeBuffer.y, 0, this._bufferService.cols, !0, t);
		}
		return this._dirtyRowTracker.markDirty(this._activeBuffer.y), !0;
	}
	insertLines(e) {
		this._restrictCursor();
		let t = e.params[0] || 1;
		if (this._activeBuffer.y > this._activeBuffer.scrollBottom || this._activeBuffer.y < this._activeBuffer.scrollTop) return !0;
		let n = this._activeBuffer.ybase + this._activeBuffer.y, r = this._bufferService.rows - 1 - this._activeBuffer.scrollBottom, i = this._bufferService.rows - 1 + this._activeBuffer.ybase - r + 1;
		for (; t--;) this._activeBuffer.lines.splice(i - 1, 1), this._activeBuffer.lines.splice(n, 0, this._activeBuffer.getBlankLine(this._eraseAttrData()));
		return this._dirtyRowTracker.markRangeDirty(this._activeBuffer.y, this._activeBuffer.scrollBottom), this._activeBuffer.x = 0, !0;
	}
	deleteLines(e) {
		this._restrictCursor();
		let t = e.params[0] || 1;
		if (this._activeBuffer.y > this._activeBuffer.scrollBottom || this._activeBuffer.y < this._activeBuffer.scrollTop) return !0;
		let n = this._activeBuffer.ybase + this._activeBuffer.y, r;
		for (r = this._bufferService.rows - 1 - this._activeBuffer.scrollBottom, r = this._bufferService.rows - 1 + this._activeBuffer.ybase - r; t--;) this._activeBuffer.lines.splice(n, 1), this._activeBuffer.lines.splice(r, 0, this._activeBuffer.getBlankLine(this._eraseAttrData()));
		return this._dirtyRowTracker.markRangeDirty(this._activeBuffer.y, this._activeBuffer.scrollBottom), this._activeBuffer.x = 0, !0;
	}
	insertChars(e) {
		this._restrictCursor();
		let t = this._activeBuffer.lines.get(this._activeBuffer.ybase + this._activeBuffer.y);
		return t && (t.insertCells(this._activeBuffer.x, e.params[0] || 1, this._activeBuffer.getNullCell(this._eraseAttrData())), this._dirtyRowTracker.markDirty(this._activeBuffer.y)), !0;
	}
	deleteChars(e) {
		this._restrictCursor();
		let t = this._activeBuffer.lines.get(this._activeBuffer.ybase + this._activeBuffer.y);
		return t && (t.deleteCells(this._activeBuffer.x, e.params[0] || 1, this._activeBuffer.getNullCell(this._eraseAttrData())), this._dirtyRowTracker.markDirty(this._activeBuffer.y)), !0;
	}
	scrollUp(e) {
		let t = e.params[0] || 1;
		for (; t--;) this._activeBuffer.lines.splice(this._activeBuffer.ybase + this._activeBuffer.scrollTop, 1), this._activeBuffer.lines.splice(this._activeBuffer.ybase + this._activeBuffer.scrollBottom, 0, this._activeBuffer.getBlankLine(this._eraseAttrData()));
		return this._dirtyRowTracker.markRangeDirty(this._activeBuffer.scrollTop, this._activeBuffer.scrollBottom), !0;
	}
	scrollDown(e) {
		let t = e.params[0] || 1;
		for (; t--;) this._activeBuffer.lines.splice(this._activeBuffer.ybase + this._activeBuffer.scrollBottom, 1), this._activeBuffer.lines.splice(this._activeBuffer.ybase + this._activeBuffer.scrollTop, 0, this._activeBuffer.getBlankLine(V));
		return this._dirtyRowTracker.markRangeDirty(this._activeBuffer.scrollTop, this._activeBuffer.scrollBottom), !0;
	}
	scrollLeft(e) {
		if (this._activeBuffer.y > this._activeBuffer.scrollBottom || this._activeBuffer.y < this._activeBuffer.scrollTop) return !0;
		let t = e.params[0] || 1;
		for (let e = this._activeBuffer.scrollTop; e <= this._activeBuffer.scrollBottom; ++e) {
			let n = this._activeBuffer.lines.get(this._activeBuffer.ybase + e);
			n.deleteCells(0, t, this._activeBuffer.getNullCell(this._eraseAttrData())), n.isWrapped = !1;
		}
		return this._dirtyRowTracker.markRangeDirty(this._activeBuffer.scrollTop, this._activeBuffer.scrollBottom), !0;
	}
	scrollRight(e) {
		if (this._activeBuffer.y > this._activeBuffer.scrollBottom || this._activeBuffer.y < this._activeBuffer.scrollTop) return !0;
		let t = e.params[0] || 1;
		for (let e = this._activeBuffer.scrollTop; e <= this._activeBuffer.scrollBottom; ++e) {
			let n = this._activeBuffer.lines.get(this._activeBuffer.ybase + e);
			n.insertCells(0, t, this._activeBuffer.getNullCell(this._eraseAttrData())), n.isWrapped = !1;
		}
		return this._dirtyRowTracker.markRangeDirty(this._activeBuffer.scrollTop, this._activeBuffer.scrollBottom), !0;
	}
	insertColumns(e) {
		if (this._activeBuffer.y > this._activeBuffer.scrollBottom || this._activeBuffer.y < this._activeBuffer.scrollTop) return !0;
		let t = e.params[0] || 1;
		for (let e = this._activeBuffer.scrollTop; e <= this._activeBuffer.scrollBottom; ++e) {
			let n = this._activeBuffer.lines.get(this._activeBuffer.ybase + e);
			n.insertCells(this._activeBuffer.x, t, this._activeBuffer.getNullCell(this._eraseAttrData())), n.isWrapped = !1;
		}
		return this._dirtyRowTracker.markRangeDirty(this._activeBuffer.scrollTop, this._activeBuffer.scrollBottom), !0;
	}
	deleteColumns(e) {
		if (this._activeBuffer.y > this._activeBuffer.scrollBottom || this._activeBuffer.y < this._activeBuffer.scrollTop) return !0;
		let t = e.params[0] || 1;
		for (let e = this._activeBuffer.scrollTop; e <= this._activeBuffer.scrollBottom; ++e) {
			let n = this._activeBuffer.lines.get(this._activeBuffer.ybase + e);
			n.deleteCells(this._activeBuffer.x, t, this._activeBuffer.getNullCell(this._eraseAttrData())), n.isWrapped = !1;
		}
		return this._dirtyRowTracker.markRangeDirty(this._activeBuffer.scrollTop, this._activeBuffer.scrollBottom), !0;
	}
	eraseChars(e) {
		this._restrictCursor();
		let t = this._activeBuffer.lines.get(this._activeBuffer.ybase + this._activeBuffer.y);
		return t && (t.replaceCells(this._activeBuffer.x, this._activeBuffer.x + (e.params[0] || 1), this._activeBuffer.getNullCell(this._eraseAttrData())), this._dirtyRowTracker.markDirty(this._activeBuffer.y)), !0;
	}
	repeatPrecedingCharacter(e) {
		let t = this._parser.precedingJoinState;
		if (!t) return !0;
		let n = e.params[0] || 1, r = _o.extractWidth(t), i = this._activeBuffer.x - r, a = this._activeBuffer.lines.get(this._activeBuffer.ybase + this._activeBuffer.y).getString(i), o = new Uint32Array(a.length * n), s = 0;
		for (let e = 0; e < a.length;) {
			let t = a.codePointAt(e) || 0;
			o[s++] = t, e += t > 65535 ? 2 : 1;
		}
		let c = s;
		for (let e = 1; e < n; ++e) o.copyWithin(c, 0, s), c += s;
		return this.print(o, 0, c), !0;
	}
	sendDeviceAttributesPrimary(e) {
		return e.params[0] > 0 || (this._is("xterm") || this._is("rxvt-unicode") || this._is("screen") ? this._coreService.triggerDataEvent(M.ESC + "[?1;2c") : this._is("linux") && this._coreService.triggerDataEvent(M.ESC + "[?6c")), !0;
	}
	sendDeviceAttributesSecondary(e) {
		return e.params[0] > 0 || (this._is("xterm") ? this._coreService.triggerDataEvent(M.ESC + "[>0;276;0c") : this._is("rxvt-unicode") ? this._coreService.triggerDataEvent(M.ESC + "[>85;95;0c") : this._is("linux") ? this._coreService.triggerDataEvent(e.params[0] + "c") : this._is("screen") && this._coreService.triggerDataEvent(M.ESC + "[>83;40003;0c")), !0;
	}
	_is(e) {
		return (this._optionsService.rawOptions.termName + "").indexOf(e) === 0;
	}
	setMode(e) {
		for (let t = 0; t < e.length; t++) switch (e.params[t]) {
			case 4:
				this._coreService.modes.insertMode = !0;
				break;
			case 20: this._optionsService.options.convertEol = !0;
		}
		return !0;
	}
	setModePrivate(e) {
		for (let t = 0; t < e.length; t++) switch (e.params[t]) {
			case 1:
				this._coreService.decPrivateModes.applicationCursorKeys = !0;
				break;
			case 2:
				this._charsetService.setgCharset(0, Ka), this._charsetService.setgCharset(1, Ka), this._charsetService.setgCharset(2, Ka), this._charsetService.setgCharset(3, Ka);
				break;
			case 3:
				this._optionsService.rawOptions.windowOptions.setWinLines && (this._bufferService.resize(132, this._bufferService.rows), this._onRequestReset.fire());
				break;
			case 6:
				this._coreService.decPrivateModes.origin = !0, this._setCursor(0, 0);
				break;
			case 7:
				this._coreService.decPrivateModes.wraparound = !0;
				break;
			case 12:
				this._optionsService.options.cursorBlink = !0;
				break;
			case 45:
				this._coreService.decPrivateModes.reverseWraparound = !0;
				break;
			case 66:
				this._logService.debug("Serial port requested application keypad."), this._coreService.decPrivateModes.applicationKeypad = !0, this._onRequestSyncScrollBar.fire();
				break;
			case 9:
				this._coreMouseService.activeProtocol = "X10";
				break;
			case 1e3:
				this._coreMouseService.activeProtocol = "VT200";
				break;
			case 1002:
				this._coreMouseService.activeProtocol = "DRAG";
				break;
			case 1003:
				this._coreMouseService.activeProtocol = "ANY";
				break;
			case 1004:
				this._coreService.decPrivateModes.sendFocus = !0, this._onRequestSendFocus.fire();
				break;
			case 1005:
				this._logService.debug("DECSET 1005 not supported (see #2507)");
				break;
			case 1006:
				this._coreMouseService.activeEncoding = "SGR";
				break;
			case 1015:
				this._logService.debug("DECSET 1015 not supported (see #2507)");
				break;
			case 1016:
				this._coreMouseService.activeEncoding = "SGR_PIXELS";
				break;
			case 25:
				this._coreService.isCursorHidden = !1;
				break;
			case 1048:
				this.saveCursor();
				break;
			case 1049: this.saveCursor();
			case 47:
			case 1047:
				this._bufferService.buffers.activateAltBuffer(this._eraseAttrData()), this._coreService.isCursorInitialized = !0, this._onRequestRefreshRows.fire(void 0), this._onRequestSyncScrollBar.fire();
				break;
			case 2004:
				this._coreService.decPrivateModes.bracketedPasteMode = !0;
				break;
			case 2026: this._coreService.decPrivateModes.synchronizedOutput = !0;
		}
		return !0;
	}
	resetMode(e) {
		for (let t = 0; t < e.length; t++) switch (e.params[t]) {
			case 4:
				this._coreService.modes.insertMode = !1;
				break;
			case 20: this._optionsService.options.convertEol = !1;
		}
		return !0;
	}
	resetModePrivate(e) {
		for (let t = 0; t < e.length; t++) switch (e.params[t]) {
			case 1:
				this._coreService.decPrivateModes.applicationCursorKeys = !1;
				break;
			case 3:
				this._optionsService.rawOptions.windowOptions.setWinLines && (this._bufferService.resize(80, this._bufferService.rows), this._onRequestReset.fire());
				break;
			case 6:
				this._coreService.decPrivateModes.origin = !1, this._setCursor(0, 0);
				break;
			case 7:
				this._coreService.decPrivateModes.wraparound = !1;
				break;
			case 12:
				this._optionsService.options.cursorBlink = !1;
				break;
			case 45:
				this._coreService.decPrivateModes.reverseWraparound = !1;
				break;
			case 66:
				this._logService.debug("Switching back to normal keypad."), this._coreService.decPrivateModes.applicationKeypad = !1, this._onRequestSyncScrollBar.fire();
				break;
			case 9:
			case 1e3:
			case 1002:
			case 1003:
				this._coreMouseService.activeProtocol = "NONE";
				break;
			case 1004:
				this._coreService.decPrivateModes.sendFocus = !1;
				break;
			case 1005:
				this._logService.debug("DECRST 1005 not supported (see #2507)");
				break;
			case 1006:
				this._coreMouseService.activeEncoding = "DEFAULT";
				break;
			case 1015:
				this._logService.debug("DECRST 1015 not supported (see #2507)");
				break;
			case 1016:
				this._coreMouseService.activeEncoding = "DEFAULT";
				break;
			case 25:
				this._coreService.isCursorHidden = !0;
				break;
			case 1048:
				this.restoreCursor();
				break;
			case 1049:
			case 47:
			case 1047:
				this._bufferService.buffers.activateNormalBuffer(), e.params[t] === 1049 && this.restoreCursor(), this._coreService.isCursorInitialized = !0, this._onRequestRefreshRows.fire(void 0), this._onRequestSyncScrollBar.fire();
				break;
			case 2004:
				this._coreService.decPrivateModes.bracketedPasteMode = !1;
				break;
			case 2026: this._coreService.decPrivateModes.synchronizedOutput = !1, this._onRequestRefreshRows.fire(void 0);
		}
		return !0;
	}
	requestMode(e, t) {
		let n;
		((e) => (e[e.NOT_RECOGNIZED = 0] = "NOT_RECOGNIZED", e[e.SET = 1] = "SET", e[e.RESET = 2] = "RESET", e[e.PERMANENTLY_SET = 3] = "PERMANENTLY_SET", e[e.PERMANENTLY_RESET = 4] = "PERMANENTLY_RESET"))(n ||= {});
		let r = this._coreService.decPrivateModes, { activeProtocol: i, activeEncoding: a } = this._coreMouseService, o = this._coreService, { buffers: s, cols: c } = this._bufferService, { active: l, alt: u } = s, d = this._optionsService.rawOptions, f = (e, n) => (o.triggerDataEvent(`${M.ESC}[${t ? "" : "?"}${e};${n}$y`), !0), p = (e) => e ? 1 : 2, m = e.params[0];
		return t ? m === 2 ? f(m, 4) : m === 4 ? f(m, p(o.modes.insertMode)) : m === 12 ? f(m, 3) : m === 20 ? f(m, p(d.convertEol)) : f(m, 0) : m === 1 ? f(m, p(r.applicationCursorKeys)) : m === 3 ? f(m, d.windowOptions.setWinLines ? c === 80 ? 2 : +(c === 132) : 0) : m === 6 ? f(m, p(r.origin)) : m === 7 ? f(m, p(r.wraparound)) : m === 8 ? f(m, 3) : m === 9 ? f(m, p(i === "X10")) : m === 12 ? f(m, p(d.cursorBlink)) : m === 25 ? f(m, p(!o.isCursorHidden)) : m === 45 ? f(m, p(r.reverseWraparound)) : m === 66 ? f(m, p(r.applicationKeypad)) : m === 67 ? f(m, 4) : m === 1e3 ? f(m, p(i === "VT200")) : m === 1002 ? f(m, p(i === "DRAG")) : m === 1003 ? f(m, p(i === "ANY")) : m === 1004 ? f(m, p(r.sendFocus)) : m === 1005 ? f(m, 4) : m === 1006 ? f(m, p(a === "SGR")) : m === 1015 ? f(m, 4) : m === 1016 ? f(m, p(a === "SGR_PIXELS")) : m === 1048 ? f(m, 1) : m === 47 || m === 1047 || m === 1049 ? f(m, p(l === u)) : m === 2004 ? f(m, p(r.bracketedPasteMode)) : m === 2026 ? f(m, p(r.synchronizedOutput)) : f(m, 0);
	}
	_updateAttrColor(e, t, n, r, i) {
		return t === 2 ? (e |= 50331648, e &= -16777216, e |= de.fromColorRGB([
			n,
			r,
			i
		])) : t === 5 && (e &= -50331904, e |= 33554432 | n & 255), e;
	}
	_extractColor(e, t, n) {
		let r = [
			0,
			0,
			-1,
			0,
			0,
			0
		], i = 0, a = 0;
		do {
			if (r[a + i] = e.params[t + a], e.hasSubParams(t + a)) {
				let n = e.getSubParams(t + a), o = 0;
				do
					r[1] === 5 && (i = 1), r[a + o + 1 + i] = n[o];
				while (++o < n.length && o + a + 1 + i < r.length);
				break;
			}
			if (r[1] === 5 && a + i >= 2 || r[1] === 2 && a + i >= 5) break;
			r[1] && (i = 1);
		} while (++a + t < e.length && a + i < r.length);
		for (let e = 2; e < r.length; ++e) r[e] === -1 && (r[e] = 0);
		switch (r[0]) {
			case 38:
				n.fg = this._updateAttrColor(n.fg, r[1], r[3], r[4], r[5]);
				break;
			case 48:
				n.bg = this._updateAttrColor(n.bg, r[1], r[3], r[4], r[5]);
				break;
			case 58: n.extended = n.extended.clone(), n.extended.underlineColor = this._updateAttrColor(n.extended.underlineColor, r[1], r[3], r[4], r[5]);
		}
		return a;
	}
	_processUnderline(e, t) {
		t.extended = t.extended.clone(), (!~e || e > 5) && (e = 1), t.extended.underlineStyle = e, t.fg |= 268435456, e === 0 && (t.fg &= -268435457), t.updateExtended();
	}
	_processSGR0(e) {
		e.fg = V.fg, e.bg = V.bg, e.extended = e.extended.clone(), e.extended.underlineStyle = 0, e.extended.underlineColor &= -67108864, e.updateExtended();
	}
	charAttributes(e) {
		if (e.length === 1 && e.params[0] === 0) return this._processSGR0(this._curAttrData), !0;
		let t = e.length, n, r = this._curAttrData;
		for (let i = 0; i < t; i++) n = e.params[i], n >= 30 && n <= 37 ? (r.fg &= -50331904, r.fg |= 16777216 | n - 30) : n >= 40 && n <= 47 ? (r.bg &= -50331904, r.bg |= 16777216 | n - 40) : n >= 90 && n <= 97 ? (r.fg &= -50331904, r.fg |= n - 90 | 16777224) : n >= 100 && n <= 107 ? (r.bg &= -50331904, r.bg |= n - 100 | 16777224) : n === 0 ? this._processSGR0(r) : n === 1 ? r.fg |= 134217728 : n === 3 ? r.bg |= 67108864 : n === 4 ? (r.fg |= 268435456, this._processUnderline(e.hasSubParams(i) ? e.getSubParams(i)[0] : 1, r)) : n === 5 ? r.fg |= 536870912 : n === 7 ? r.fg |= 67108864 : n === 8 ? r.fg |= 1073741824 : n === 9 ? r.fg |= 2147483648 : n === 2 ? r.bg |= 134217728 : n === 21 ? this._processUnderline(2, r) : n === 22 ? (r.fg &= -134217729, r.bg &= -134217729) : n === 23 ? r.bg &= -67108865 : n === 24 ? (r.fg &= -268435457, this._processUnderline(0, r)) : n === 25 ? r.fg &= -536870913 : n === 27 ? r.fg &= -67108865 : n === 28 ? r.fg &= -1073741825 : n === 29 ? r.fg &= 2147483647 : n === 39 ? (r.fg &= -67108864, r.fg |= V.fg & 16777215) : n === 49 ? (r.bg &= -67108864, r.bg |= V.bg & 16777215) : n === 38 || n === 48 || n === 58 ? i += this._extractColor(e, i, r) : n === 53 ? r.bg |= 1073741824 : n === 55 ? r.bg &= -1073741825 : n === 59 ? (r.extended = r.extended.clone(), r.extended.underlineColor = -1, r.updateExtended()) : n === 100 ? (r.fg &= -67108864, r.fg |= V.fg & 16777215, r.bg &= -67108864, r.bg |= V.bg & 16777215) : this._logService.debug("Unknown SGR attribute: %d.", n);
		return !0;
	}
	deviceStatus(e) {
		switch (e.params[0]) {
			case 5:
				this._coreService.triggerDataEvent(`${M.ESC}[0n`);
				break;
			case 6:
				let e = this._activeBuffer.y + 1, t = this._activeBuffer.x + 1;
				this._coreService.triggerDataEvent(`${M.ESC}[${e};${t}R`);
		}
		return !0;
	}
	deviceStatusPrivate(e) {
		if (e.params[0] === 6) {
			let e = this._activeBuffer.y + 1, t = this._activeBuffer.x + 1;
			this._coreService.triggerDataEvent(`${M.ESC}[?${e};${t}R`);
		}
		return !0;
	}
	softReset(e) {
		return this._coreService.isCursorHidden = !1, this._onRequestSyncScrollBar.fire(), this._activeBuffer.scrollTop = 0, this._activeBuffer.scrollBottom = this._bufferService.rows - 1, this._curAttrData = V.clone(), this._coreService.reset(), this._charsetService.reset(), this._activeBuffer.savedX = 0, this._activeBuffer.savedY = this._activeBuffer.ybase, this._activeBuffer.savedCurAttrData.fg = this._curAttrData.fg, this._activeBuffer.savedCurAttrData.bg = this._curAttrData.bg, this._activeBuffer.savedCharset = this._charsetService.charset, this._coreService.decPrivateModes.origin = !1, !0;
	}
	setCursorStyle(e) {
		let t = e.length === 0 ? 1 : e.params[0];
		if (t === 0) this._coreService.decPrivateModes.cursorStyle = void 0, this._coreService.decPrivateModes.cursorBlink = void 0;
		else {
			switch (t) {
				case 1:
				case 2:
					this._coreService.decPrivateModes.cursorStyle = "block";
					break;
				case 3:
				case 4:
					this._coreService.decPrivateModes.cursorStyle = "underline";
					break;
				case 5:
				case 6: this._coreService.decPrivateModes.cursorStyle = "bar";
			}
			let e = t % 2 == 1;
			this._coreService.decPrivateModes.cursorBlink = e;
		}
		return !0;
	}
	setScrollRegion(e) {
		let t = e.params[0] || 1, n;
		return (e.length < 2 || (n = e.params[1]) > this._bufferService.rows || n === 0) && (n = this._bufferService.rows), n > t && (this._activeBuffer.scrollTop = t - 1, this._activeBuffer.scrollBottom = n - 1, this._setCursor(0, 0)), !0;
	}
	windowOptions(e) {
		if (!Ho(e.params[0], this._optionsService.rawOptions.windowOptions)) return !0;
		let t = e.length > 1 ? e.params[1] : 0;
		switch (e.params[0]) {
			case 14:
				t !== 2 && this._onRequestWindowsOptionsReport.fire(0);
				break;
			case 16:
				this._onRequestWindowsOptionsReport.fire(1);
				break;
			case 18:
				this._bufferService && this._coreService.triggerDataEvent(`${M.ESC}[8;${this._bufferService.rows};${this._bufferService.cols}t`);
				break;
			case 22:
				(t === 0 || t === 2) && (this._windowTitleStack.push(this._windowTitle), this._windowTitleStack.length > Vo && this._windowTitleStack.shift()), (t === 0 || t === 1) && (this._iconNameStack.push(this._iconName), this._iconNameStack.length > Vo && this._iconNameStack.shift());
				break;
			case 23: (t === 0 || t === 2) && this._windowTitleStack.length && this.setTitle(this._windowTitleStack.pop()), (t === 0 || t === 1) && this._iconNameStack.length && this.setIconName(this._iconNameStack.pop());
		}
		return !0;
	}
	saveCursor(e) {
		return this._activeBuffer.savedX = this._activeBuffer.x, this._activeBuffer.savedY = this._activeBuffer.ybase + this._activeBuffer.y, this._activeBuffer.savedCurAttrData.fg = this._curAttrData.fg, this._activeBuffer.savedCurAttrData.bg = this._curAttrData.bg, this._activeBuffer.savedCharset = this._charsetService.charset, !0;
	}
	restoreCursor(e) {
		return this._activeBuffer.x = this._activeBuffer.savedX || 0, this._activeBuffer.y = Math.max(this._activeBuffer.savedY - this._activeBuffer.ybase, 0), this._curAttrData.fg = this._activeBuffer.savedCurAttrData.fg, this._curAttrData.bg = this._activeBuffer.savedCurAttrData.bg, this._charsetService.charset = this._savedCharset, this._activeBuffer.savedCharset && (this._charsetService.charset = this._activeBuffer.savedCharset), this._restrictCursor(), !0;
	}
	setTitle(e) {
		return this._windowTitle = e, this._onTitleChange.fire(e), !0;
	}
	setIconName(e) {
		return this._iconName = e, !0;
	}
	setOrReportIndexedColor(e) {
		let t = [], n = e.split(";");
		for (; n.length > 1;) {
			let e = n.shift(), r = n.shift();
			if (/^\d+$/.exec(e)) {
				let n = parseInt(e);
				if (qo(n)) {
					if (r === "?") t.push({
						type: 0,
						index: n
					});
					else {
						let e = Io(r);
						e && t.push({
							type: 1,
							index: n,
							color: e
						});
					}
				}
			}
		}
		return t.length && this._onColor.fire(t), !0;
	}
	setHyperlink(e) {
		let t = e.indexOf(";");
		if (t === -1) return !0;
		let n = e.slice(0, t).trim(), r = e.slice(t + 1);
		return r ? this._createHyperlink(n, r) : !n.trim() && this._finishHyperlink();
	}
	_createHyperlink(e, t) {
		this._getCurrentLinkId() && this._finishHyperlink();
		let n = e.split(":"), r, i = n.findIndex((e) => e.startsWith("id="));
		return i !== -1 && (r = n[i].slice(3) || void 0), this._curAttrData.extended = this._curAttrData.extended.clone(), this._curAttrData.extended.urlId = this._oscLinkService.registerLink({
			id: r,
			uri: t
		}), this._curAttrData.updateExtended(), !0;
	}
	_finishHyperlink() {
		return this._curAttrData.extended = this._curAttrData.extended.clone(), this._curAttrData.extended.urlId = 0, this._curAttrData.updateExtended(), !0;
	}
	_setOrReportSpecialColor(e, t) {
		let n = e.split(";");
		for (let e = 0; e < n.length && !(t >= this._specialColors.length); ++e, ++t) if (n[e] === "?") this._onColor.fire([{
			type: 0,
			index: this._specialColors[t]
		}]);
		else {
			let r = Io(n[e]);
			r && this._onColor.fire([{
				type: 1,
				index: this._specialColors[t],
				color: r
			}]);
		}
		return !0;
	}
	setOrReportFgColor(e) {
		return this._setOrReportSpecialColor(e, 0);
	}
	setOrReportBgColor(e) {
		return this._setOrReportSpecialColor(e, 1);
	}
	setOrReportCursorColor(e) {
		return this._setOrReportSpecialColor(e, 2);
	}
	restoreIndexedColor(e) {
		if (!e) return this._onColor.fire([{ type: 2 }]), !0;
		let t = [], n = e.split(";");
		for (let e = 0; e < n.length; ++e) if (/^\d+$/.exec(n[e])) {
			let r = parseInt(n[e]);
			qo(r) && t.push({
				type: 2,
				index: r
			});
		}
		return t.length && this._onColor.fire(t), !0;
	}
	restoreFgColor(e) {
		return this._onColor.fire([{
			type: 2,
			index: 256
		}]), !0;
	}
	restoreBgColor(e) {
		return this._onColor.fire([{
			type: 2,
			index: 257
		}]), !0;
	}
	restoreCursorColor(e) {
		return this._onColor.fire([{
			type: 2,
			index: 258
		}]), !0;
	}
	nextLine() {
		return this._activeBuffer.x = 0, this.index(), !0;
	}
	keypadApplicationMode() {
		return this._logService.debug("Serial port requested application keypad."), this._coreService.decPrivateModes.applicationKeypad = !0, this._onRequestSyncScrollBar.fire(), !0;
	}
	keypadNumericMode() {
		return this._logService.debug("Switching back to normal keypad."), this._coreService.decPrivateModes.applicationKeypad = !1, this._onRequestSyncScrollBar.fire(), !0;
	}
	selectDefaultCharset() {
		return this._charsetService.setgLevel(0), this._charsetService.setgCharset(0, Ka), !0;
	}
	selectCharset(e) {
		return e.length === 2 ? (e[0] === "/" || this._charsetService.setgCharset(zo[e[0]], H[e[1]] || Ka), !0) : (this.selectDefaultCharset(), !0);
	}
	index() {
		return this._restrictCursor(), this._activeBuffer.y++, this._activeBuffer.y === this._activeBuffer.scrollBottom + 1 ? (this._activeBuffer.y--, this._bufferService.scroll(this._eraseAttrData())) : this._activeBuffer.y >= this._bufferService.rows && (this._activeBuffer.y = this._bufferService.rows - 1), this._restrictCursor(), !0;
	}
	tabSet() {
		return this._activeBuffer.tabs[this._activeBuffer.x] = !0, !0;
	}
	reverseIndex() {
		if (this._restrictCursor(), this._activeBuffer.y === this._activeBuffer.scrollTop) {
			let e = this._activeBuffer.scrollBottom - this._activeBuffer.scrollTop;
			this._activeBuffer.lines.shiftElements(this._activeBuffer.ybase + this._activeBuffer.y, e, 1), this._activeBuffer.lines.set(this._activeBuffer.ybase + this._activeBuffer.y, this._activeBuffer.getBlankLine(this._eraseAttrData())), this._dirtyRowTracker.markRangeDirty(this._activeBuffer.scrollTop, this._activeBuffer.scrollBottom);
		} else this._activeBuffer.y--, this._restrictCursor();
		return !0;
	}
	fullReset() {
		return this._parser.reset(), this._onRequestReset.fire(), !0;
	}
	reset() {
		this._curAttrData = V.clone(), this._eraseAttrDataInternal = V.clone();
	}
	_eraseAttrData() {
		return this._eraseAttrDataInternal.bg &= -67108864, this._eraseAttrDataInternal.bg |= this._curAttrData.bg & 67108863, this._eraseAttrDataInternal;
	}
	setgLevel(e) {
		return this._charsetService.setgLevel(e), !0;
	}
	screenAlignmentPattern() {
		let e = new pe();
		e.content = 4194373, e.fg = this._curAttrData.fg, e.bg = this._curAttrData.bg, this._setCursor(0, 0);
		for (let t = 0; t < this._bufferService.rows; ++t) {
			let n = this._activeBuffer.ybase + this._activeBuffer.y + t, r = this._activeBuffer.lines.get(n);
			r && (r.fill(e), r.isWrapped = !1);
		}
		return this._dirtyRowTracker.markAllDirty(), this._setCursor(0, 0), !0;
	}
	requestStatusString(e, t) {
		let n = (e) => (this._coreService.triggerDataEvent(`${M.ESC}${e}${M.ESC}\\`), !0), r = this._bufferService.buffer, i = this._optionsService.rawOptions;
		return n(e === "\"q" ? `P1$r${+!!this._curAttrData.isProtected()}"q` : e === "\"p" ? "P1$r61;1\"p" : e === "r" ? `P1$r${r.scrollTop + 1};${r.scrollBottom + 1}r` : e === "m" ? "P1$r0m" : e === " q" ? `P1$r${{
			block: 2,
			underline: 4,
			bar: 6
		}[i.cursorStyle] - +!!i.cursorBlink} q` : "P0$r");
	}
	markRangeDirty(e, t) {
		this._dirtyRowTracker.markRangeDirty(e, t);
	}
}, Ko = class {
	constructor(e) {
		this._bufferService = e, this.clearRange();
	}
	clearRange() {
		this.start = this._bufferService.buffer.y, this.end = this._bufferService.buffer.y;
	}
	markDirty(e) {
		e < this.start ? this.start = e : e > this.end && (this.end = e);
	}
	markRangeDirty(e, t) {
		e > t && (Wo = e, e = t, t = Wo), e < this.start && (this.start = e), t > this.end && (this.end = t);
	}
	markAllDirty() {
		this.markRangeDirty(0, this._bufferService.rows - 1);
	}
};
Ko = _([v(0, E)], Ko);
function qo(e) {
	return 0 <= e && e < 256;
}
var Jo = 5e7, Yo = 12, Xo = 50, Zo = class extends O {
	constructor(e) {
		super(), this._action = e, this._writeBuffer = [], this._callbacks = [], this._pendingData = 0, this._bufferOffset = 0, this._isSyncWriting = !1, this._syncCalls = 0, this._didUserInput = !1, this._onWriteParsed = this._register(new A()), this.onWriteParsed = this._onWriteParsed.event;
	}
	handleUserInput() {
		this._didUserInput = !0;
	}
	writeSync(e, t) {
		if (t !== void 0 && this._syncCalls > t) {
			this._syncCalls = 0;
			return;
		}
		if (this._pendingData += e.length, this._writeBuffer.push(e), this._callbacks.push(void 0), this._syncCalls++, this._isSyncWriting) return;
		this._isSyncWriting = !0;
		let n;
		for (; n = this._writeBuffer.shift();) {
			this._action(n);
			let e = this._callbacks.shift();
			e && e();
		}
		this._pendingData = 0, this._bufferOffset = 2147483647, this._isSyncWriting = !1, this._syncCalls = 0;
	}
	write(e, t) {
		if (this._pendingData > Jo) throw Error("write data discarded, use flow control to avoid losing data");
		if (!this._writeBuffer.length) {
			if (this._bufferOffset = 0, this._didUserInput) {
				this._didUserInput = !1, this._pendingData += e.length, this._writeBuffer.push(e), this._callbacks.push(t), this._innerWrite();
				return;
			}
			setTimeout(() => this._innerWrite());
		}
		this._pendingData += e.length, this._writeBuffer.push(e), this._callbacks.push(t);
	}
	_innerWrite(e = 0, t = !0) {
		let n = e || performance.now();
		for (; this._writeBuffer.length > this._bufferOffset;) {
			let e = this._writeBuffer[this._bufferOffset], r = this._action(e, t);
			if (r) {
				r.catch((e) => (queueMicrotask(() => {
					throw e;
				}), Promise.resolve(!1))).then((e) => performance.now() - n >= Yo ? setTimeout(() => this._innerWrite(0, e)) : this._innerWrite(n, e));
				return;
			}
			let i = this._callbacks[this._bufferOffset];
			if (i && i(), this._bufferOffset++, this._pendingData -= e.length, performance.now() - n >= Yo) break;
		}
		this._writeBuffer.length > this._bufferOffset ? (this._bufferOffset > Xo && (this._writeBuffer = this._writeBuffer.slice(this._bufferOffset), this._callbacks = this._callbacks.slice(this._bufferOffset), this._bufferOffset = 0), setTimeout(() => this._innerWrite())) : (this._writeBuffer.length = 0, this._callbacks.length = 0, this._pendingData = 0, this._bufferOffset = 0), this._onWriteParsed.fire();
	}
}, Qo = class {
	constructor(e) {
		this._bufferService = e, this._nextId = 1, this._entriesWithId = /* @__PURE__ */ new Map(), this._dataByLinkId = /* @__PURE__ */ new Map();
	}
	registerLink(e) {
		let t = this._bufferService.buffer;
		if (e.id === void 0) {
			let n = t.addMarker(t.ybase + t.y), r = {
				data: e,
				id: this._nextId++,
				lines: [n]
			};
			return n.onDispose(() => this._removeMarkerFromLink(r, n)), this._dataByLinkId.set(r.id, r), r.id;
		}
		let n = e, r = this._getEntryIdKey(n), i = this._entriesWithId.get(r);
		if (i) return this.addLineToLink(i.id, t.ybase + t.y), i.id;
		let a = t.addMarker(t.ybase + t.y), o = {
			id: this._nextId++,
			key: this._getEntryIdKey(n),
			data: n,
			lines: [a]
		};
		return a.onDispose(() => this._removeMarkerFromLink(o, a)), this._entriesWithId.set(o.key, o), this._dataByLinkId.set(o.id, o), o.id;
	}
	addLineToLink(e, t) {
		let n = this._dataByLinkId.get(e);
		if (n && n.lines.every((e) => e.line !== t)) {
			let e = this._bufferService.buffer.addMarker(t);
			n.lines.push(e), e.onDispose(() => this._removeMarkerFromLink(n, e));
		}
	}
	getLinkData(e) {
		return this._dataByLinkId.get(e)?.data;
	}
	_getEntryIdKey(e) {
		return `${e.id};;${e.uri}`;
	}
	_removeMarkerFromLink(e, t) {
		let n = e.lines.indexOf(t);
		n !== -1 && (e.lines.splice(n, 1), e.lines.length === 0 && (e.data.id !== void 0 && this._entriesWithId.delete(e.key), this._dataByLinkId.delete(e.id)));
	}
};
Qo = _([v(0, E)], Qo);
var $o = !1, es = class extends O {
	constructor(e) {
		super(), this._windowsWrappingHeuristics = this._register(new ot()), this._onBinary = this._register(new A()), this.onBinary = this._onBinary.event, this._onData = this._register(new A()), this.onData = this._onData.event, this._onLineFeed = this._register(new A()), this.onLineFeed = this._onLineFeed.event, this._onResize = this._register(new A()), this.onResize = this._onResize.event, this._onWriteParsed = this._register(new A()), this.onWriteParsed = this._onWriteParsed.event, this._onScroll = this._register(new A()), this._instantiationService = new Aa(), this.optionsService = this._register(new to(e)), this._instantiationService.setService(we, this.optionsService), this._bufferService = this._register(this._instantiationService.createInstance(Qa)), this._instantiationService.setService(E, this._bufferService), this._logService = this._register(this._instantiationService.createInstance(Na)), this._instantiationService.setService(Ce, this._logService), this.coreService = this._register(this._instantiationService.createInstance(oo)), this._instantiationService.setService(be, this.coreService), this.coreMouseService = this._register(this._instantiationService.createInstance(fo)), this._instantiationService.setService(ye, this.coreMouseService), this.unicodeService = this._register(this._instantiationService.createInstance(_o)), this._instantiationService.setService(Ee, this.unicodeService), this._charsetService = this._instantiationService.createInstance(vo), this._instantiationService.setService(xe, this._charsetService), this._oscLinkService = this._instantiationService.createInstance(Qo), this._instantiationService.setService(Te, this._oscLinkService), this._inputHandler = this._register(new Go(this._bufferService, this._charsetService, this.coreService, this._logService, this.optionsService, this._oscLinkService, this.coreMouseService, this.unicodeService)), this._register(ft.forward(this._inputHandler.onLineFeed, this._onLineFeed)), this._register(this._inputHandler), this._register(ft.forward(this._bufferService.onResize, this._onResize)), this._register(ft.forward(this.coreService.onData, this._onData)), this._register(ft.forward(this.coreService.onBinary, this._onBinary)), this._register(this.coreService.onRequestScrollToBottom(() => this.scrollToBottom(!0))), this._register(this.coreService.onUserInput(() => this._writeBuffer.handleUserInput())), this._register(this.optionsService.onMultipleOptionChange(["windowsMode", "windowsPty"], () => this._handleWindowsPtyOptionChange())), this._register(this._bufferService.onScroll(() => {
			this._onScroll.fire({ position: this._bufferService.buffer.ydisp }), this._inputHandler.markRangeDirty(this._bufferService.buffer.scrollTop, this._bufferService.buffer.scrollBottom);
		})), this._writeBuffer = this._register(new Zo((e, t) => this._inputHandler.parse(e, t))), this._register(ft.forward(this._writeBuffer.onWriteParsed, this._onWriteParsed));
	}
	get onScroll() {
		return this._onScrollApi || (this._onScrollApi = this._register(new A()), this._onScroll.event((e) => {
			this._onScrollApi?.fire(e.position);
		})), this._onScrollApi.event;
	}
	get cols() {
		return this._bufferService.cols;
	}
	get rows() {
		return this._bufferService.rows;
	}
	get buffers() {
		return this._bufferService.buffers;
	}
	get options() {
		return this.optionsService.options;
	}
	set options(e) {
		for (let t in e) this.optionsService.options[t] = e[t];
	}
	write(e, t) {
		this._writeBuffer.write(e, t);
	}
	writeSync(e, t) {
		this._logService.logLevel <= 3 && !$o && (this._logService.warn("writeSync is unreliable and will be removed soon."), $o = !0), this._writeBuffer.writeSync(e, t);
	}
	input(e, t = !0) {
		this.coreService.triggerDataEvent(e, t);
	}
	resize(e, t) {
		isNaN(e) || isNaN(t) || (e = Math.max(e, Xa), t = Math.max(t, Za), this._bufferService.resize(e, t));
	}
	scroll(e, t = !1) {
		this._bufferService.scroll(e, t);
	}
	scrollLines(e, t) {
		this._bufferService.scrollLines(e, t);
	}
	scrollPages(e) {
		this.scrollLines(e * (this.rows - 1));
	}
	scrollToTop() {
		this.scrollLines(-this._bufferService.buffer.ydisp);
	}
	scrollToBottom(e) {
		this.scrollLines(this._bufferService.buffer.ybase - this._bufferService.buffer.ydisp);
	}
	scrollToLine(e) {
		let t = e - this._bufferService.buffer.ydisp;
		t !== 0 && this.scrollLines(t);
	}
	registerEscHandler(e, t) {
		return this._inputHandler.registerEscHandler(e, t);
	}
	registerDcsHandler(e, t) {
		return this._inputHandler.registerDcsHandler(e, t);
	}
	registerCsiHandler(e, t) {
		return this._inputHandler.registerCsiHandler(e, t);
	}
	registerOscHandler(e, t) {
		return this._inputHandler.registerOscHandler(e, t);
	}
	_setup() {
		this._handleWindowsPtyOptionChange();
	}
	reset() {
		this._inputHandler.reset(), this._bufferService.reset(), this._charsetService.reset(), this.coreService.reset(), this.coreMouseService.reset();
	}
	_handleWindowsPtyOptionChange() {
		let e = !1, t = this.optionsService.rawOptions.windowsPty;
		t && t.buildNumber !== void 0 && t.buildNumber !== void 0 ? e = t.backend === "conpty" && t.buildNumber < 21376 : this.optionsService.rawOptions.windowsMode && (e = !0), e ? this._enableWindowsWrappingHeuristics() : this._windowsWrappingHeuristics.clear();
	}
	_enableWindowsWrappingHeuristics() {
		if (!this._windowsWrappingHeuristics.value) {
			let e = [];
			e.push(this.onLineFeed(yo.bind(null, this._bufferService))), e.push(this.registerCsiHandler({ final: "H" }, () => (yo(this._bufferService), !1))), this._windowsWrappingHeuristics.value = D(() => {
				for (let t of e) t.dispose();
			});
		}
	}
}, ts = {
	48: ["0", ")"],
	49: ["1", "!"],
	50: ["2", "@"],
	51: ["3", "#"],
	52: ["4", "$"],
	53: ["5", "%"],
	54: ["6", "^"],
	55: ["7", "&"],
	56: ["8", "*"],
	57: ["9", "("],
	186: [";", ":"],
	187: ["=", "+"],
	188: [",", "<"],
	189: ["-", "_"],
	190: [".", ">"],
	191: ["/", "?"],
	192: ["`", "~"],
	219: ["[", "{"],
	220: ["\\", "|"],
	221: ["]", "}"],
	222: ["'", "\""]
};
function ns(e, t, n, r) {
	let i = {
		type: 0,
		cancel: !1,
		key: void 0
	}, a = +!!e.shiftKey | (e.altKey ? 2 : 0) | (e.ctrlKey ? 4 : 0) | (e.metaKey ? 8 : 0);
	switch (e.keyCode) {
		case 0:
			e.key === "UIKeyInputUpArrow" ? i.key = t ? M.ESC + "OA" : M.ESC + "[A" : e.key === "UIKeyInputLeftArrow" ? i.key = t ? M.ESC + "OD" : M.ESC + "[D" : e.key === "UIKeyInputRightArrow" ? i.key = t ? M.ESC + "OC" : M.ESC + "[C" : e.key === "UIKeyInputDownArrow" && (i.key = t ? M.ESC + "OB" : M.ESC + "[B");
			break;
		case 8:
			i.key = e.ctrlKey ? "\b" : M.DEL, e.altKey && (i.key = M.ESC + i.key);
			break;
		case 9:
			if (e.shiftKey) {
				i.key = M.ESC + "[Z";
				break;
			}
			i.key = M.HT, i.cancel = !0;
			break;
		case 13:
			i.key = e.altKey ? M.ESC + M.CR : M.CR, i.cancel = !0;
			break;
		case 27:
			i.key = M.ESC, e.altKey && (i.key = M.ESC + M.ESC), i.cancel = !0;
			break;
		case 37:
			if (e.metaKey) break;
			i.key = a ? M.ESC + "[1;" + (a + 1) + "D" : t ? M.ESC + "OD" : M.ESC + "[D";
			break;
		case 39:
			if (e.metaKey) break;
			i.key = a ? M.ESC + "[1;" + (a + 1) + "C" : t ? M.ESC + "OC" : M.ESC + "[C";
			break;
		case 38:
			if (e.metaKey) break;
			i.key = a ? M.ESC + "[1;" + (a + 1) + "A" : t ? M.ESC + "OA" : M.ESC + "[A";
			break;
		case 40:
			if (e.metaKey) break;
			i.key = a ? M.ESC + "[1;" + (a + 1) + "B" : t ? M.ESC + "OB" : M.ESC + "[B";
			break;
		case 45:
			!e.shiftKey && !e.ctrlKey && (i.key = M.ESC + "[2~");
			break;
		case 46:
			i.key = a ? M.ESC + "[3;" + (a + 1) + "~" : M.ESC + "[3~";
			break;
		case 36:
			i.key = a ? M.ESC + "[1;" + (a + 1) + "H" : t ? M.ESC + "OH" : M.ESC + "[H";
			break;
		case 35:
			i.key = a ? M.ESC + "[1;" + (a + 1) + "F" : t ? M.ESC + "OF" : M.ESC + "[F";
			break;
		case 33:
			e.shiftKey ? i.type = 2 : i.key = e.ctrlKey ? M.ESC + "[5;" + (a + 1) + "~" : M.ESC + "[5~";
			break;
		case 34:
			e.shiftKey ? i.type = 3 : i.key = e.ctrlKey ? M.ESC + "[6;" + (a + 1) + "~" : M.ESC + "[6~";
			break;
		case 112:
			i.key = a ? M.ESC + "[1;" + (a + 1) + "P" : M.ESC + "OP";
			break;
		case 113:
			i.key = a ? M.ESC + "[1;" + (a + 1) + "Q" : M.ESC + "OQ";
			break;
		case 114:
			i.key = a ? M.ESC + "[1;" + (a + 1) + "R" : M.ESC + "OR";
			break;
		case 115:
			i.key = a ? M.ESC + "[1;" + (a + 1) + "S" : M.ESC + "OS";
			break;
		case 116:
			i.key = a ? M.ESC + "[15;" + (a + 1) + "~" : M.ESC + "[15~";
			break;
		case 117:
			i.key = a ? M.ESC + "[17;" + (a + 1) + "~" : M.ESC + "[17~";
			break;
		case 118:
			i.key = a ? M.ESC + "[18;" + (a + 1) + "~" : M.ESC + "[18~";
			break;
		case 119:
			i.key = a ? M.ESC + "[19;" + (a + 1) + "~" : M.ESC + "[19~";
			break;
		case 120:
			i.key = a ? M.ESC + "[20;" + (a + 1) + "~" : M.ESC + "[20~";
			break;
		case 121:
			i.key = a ? M.ESC + "[21;" + (a + 1) + "~" : M.ESC + "[21~";
			break;
		case 122:
			i.key = a ? M.ESC + "[23;" + (a + 1) + "~" : M.ESC + "[23~";
			break;
		case 123:
			i.key = a ? M.ESC + "[24;" + (a + 1) + "~" : M.ESC + "[24~";
			break;
		default: if (e.ctrlKey && !e.shiftKey && !e.altKey && !e.metaKey) e.keyCode >= 65 && e.keyCode <= 90 ? i.key = String.fromCharCode(e.keyCode - 64) : e.keyCode === 32 ? i.key = M.NUL : e.keyCode >= 51 && e.keyCode <= 55 ? i.key = String.fromCharCode(e.keyCode - 51 + 27) : e.keyCode === 56 ? i.key = M.DEL : e.keyCode === 219 ? i.key = M.ESC : e.keyCode === 220 ? i.key = M.FS : e.keyCode === 221 && (i.key = M.GS);
		else if ((!n || r) && e.altKey && !e.metaKey) {
			let t = ts[e.keyCode]?.[+!!e.shiftKey];
			if (t) i.key = M.ESC + t;
			else if (e.keyCode >= 65 && e.keyCode <= 90) {
				let t = e.ctrlKey ? e.keyCode - 64 : e.keyCode + 32, n = String.fromCharCode(t);
				e.shiftKey && (n = n.toUpperCase()), i.key = M.ESC + n;
			} else if (e.keyCode === 32) i.key = M.ESC + (e.ctrlKey ? M.NUL : " ");
			else if (e.key === "Dead" && e.code.startsWith("Key")) {
				let t = e.code.slice(3, 4);
				e.shiftKey || (t = t.toLowerCase()), i.key = M.ESC + t, i.cancel = !0;
			}
		} else n && !e.altKey && !e.ctrlKey && !e.shiftKey && e.metaKey ? e.keyCode === 65 && (i.type = 1) : e.key && !e.ctrlKey && !e.altKey && !e.metaKey && e.keyCode >= 48 && e.key.length === 1 ? i.key = e.key : e.key && e.ctrlKey && (e.key === "_" && (i.key = M.US), e.key === "@" && (i.key = M.NUL));
	}
	return i;
}
var W = 0, rs = class {
	constructor(e) {
		this._getKey = e, this._array = [], this._insertedValues = [], this._flushInsertedTask = new Yi(), this._isFlushingInserted = !1, this._deletedIndices = [], this._flushDeletedTask = new Yi(), this._isFlushingDeleted = !1;
	}
	clear() {
		this._array.length = 0, this._insertedValues.length = 0, this._flushInsertedTask.clear(), this._isFlushingInserted = !1, this._deletedIndices.length = 0, this._flushDeletedTask.clear(), this._isFlushingDeleted = !1;
	}
	insert(e) {
		this._flushCleanupDeleted(), this._insertedValues.length === 0 && this._flushInsertedTask.enqueue(() => this._flushInserted()), this._insertedValues.push(e);
	}
	_flushInserted() {
		let e = this._insertedValues.sort((e, t) => this._getKey(e) - this._getKey(t)), t = 0, n = 0, r = Array(this._array.length + this._insertedValues.length);
		for (let i = 0; i < r.length; i++) n >= this._array.length || this._getKey(e[t]) <= this._getKey(this._array[n]) ? (r[i] = e[t], t++) : r[i] = this._array[n++];
		this._array = r, this._insertedValues.length = 0;
	}
	_flushCleanupInserted() {
		!this._isFlushingInserted && this._insertedValues.length > 0 && this._flushInsertedTask.flush();
	}
	delete(e) {
		if (this._flushCleanupInserted(), this._array.length === 0) return !1;
		let t = this._getKey(e);
		if (t === void 0 || (W = this._search(t), W === -1) || this._getKey(this._array[W]) !== t) return !1;
		do
			if (this._array[W] === e) return this._deletedIndices.length === 0 && this._flushDeletedTask.enqueue(() => this._flushDeleted()), this._deletedIndices.push(W), !0;
		while (++W < this._array.length && this._getKey(this._array[W]) === t);
		return !1;
	}
	_flushDeleted() {
		this._isFlushingDeleted = !0;
		let e = this._deletedIndices.sort((e, t) => e - t), t = 0, n = Array(this._array.length - e.length), r = 0;
		for (let i = 0; i < this._array.length; i++) e[t] === i ? t++ : n[r++] = this._array[i];
		this._array = n, this._deletedIndices.length = 0, this._isFlushingDeleted = !1;
	}
	_flushCleanupDeleted() {
		!this._isFlushingDeleted && this._deletedIndices.length > 0 && this._flushDeletedTask.flush();
	}
	*getKeyIterator(e) {
		if (this._flushCleanupInserted(), this._flushCleanupDeleted(), this._array.length !== 0 && (W = this._search(e), !(W < 0 || W >= this._array.length) && this._getKey(this._array[W]) === e)) do
			yield this._array[W];
		while (++W < this._array.length && this._getKey(this._array[W]) === e);
	}
	forEachByKey(e, t) {
		if (this._flushCleanupInserted(), this._flushCleanupDeleted(), this._array.length !== 0 && (W = this._search(e), !(W < 0 || W >= this._array.length) && this._getKey(this._array[W]) === e)) do
			t(this._array[W]);
		while (++W < this._array.length && this._getKey(this._array[W]) === e);
	}
	values() {
		return this._flushCleanupInserted(), this._flushCleanupDeleted(), [...this._array].values();
	}
	_search(e) {
		let t = 0, n = this._array.length - 1;
		for (; n >= t;) {
			let r = t + n >> 1, i = this._getKey(this._array[r]);
			if (i > e) n = r - 1;
			else if (i < e) t = r + 1;
			else {
				for (; r > 0 && this._getKey(this._array[r - 1]) === e;) r--;
				return r;
			}
		}
		return t;
	}
}, is = 0, as = 0, os = class extends O {
	constructor() {
		super(), this._decorations = new rs((e) => e?.marker.line), this._onDecorationRegistered = this._register(new A()), this.onDecorationRegistered = this._onDecorationRegistered.event, this._onDecorationRemoved = this._register(new A()), this.onDecorationRemoved = this._onDecorationRemoved.event, this._register(D(() => this.reset()));
	}
	get decorations() {
		return this._decorations.values();
	}
	registerDecoration(e) {
		if (e.marker.isDisposed) return;
		let t = new ss(e);
		if (t) {
			let e = t.marker.onDispose(() => t.dispose()), n = t.onDispose(() => {
				n.dispose(), t && (this._decorations.delete(t) && this._onDecorationRemoved.fire(t), e.dispose());
			});
			this._decorations.insert(t), this._onDecorationRegistered.fire(t);
		}
		return t;
	}
	reset() {
		for (let e of this._decorations.values()) e.dispose();
		this._decorations.clear();
	}
	*getDecorationsAtCell(e, t, n) {
		let r = 0, i = 0;
		for (let a of this._decorations.getKeyIterator(t)) r = a.options.x ?? 0, i = r + (a.options.width ?? 1), e >= r && e < i && (!n || (a.options.layer ?? "bottom") === n) && (yield a);
	}
	forEachDecorationAtCell(e, t, n, r) {
		this._decorations.forEachByKey(t, (t) => {
			is = t.options.x ?? 0, as = is + (t.options.width ?? 1), e >= is && e < as && (!n || (t.options.layer ?? "bottom") === n) && r(t);
		});
	}
}, ss = class extends at {
	constructor(e) {
		super(), this.options = e, this.onRenderEmitter = this.add(new A()), this.onRender = this.onRenderEmitter.event, this._onDispose = this.add(new A()), this.onDispose = this._onDispose.event, this._cachedBg = null, this._cachedFg = null, this.marker = e.marker, this.options.overviewRulerOptions && !this.options.overviewRulerOptions.position && (this.options.overviewRulerOptions.position = "full");
	}
	get backgroundColorRGB() {
		return this._cachedBg === null && (this._cachedBg = this.options.backgroundColor ? L.toColor(this.options.backgroundColor) : void 0), this._cachedBg;
	}
	get foregroundColorRGB() {
		return this._cachedFg === null && (this._cachedFg = this.options.foregroundColor ? L.toColor(this.options.foregroundColor) : void 0), this._cachedFg;
	}
	dispose() {
		this._onDispose.fire(), super.dispose();
	}
}, cs = 1e3, ls = class {
	constructor(e, t = cs) {
		this._renderCallback = e, this._debounceThresholdMS = t, this._lastRefreshMs = 0, this._additionalRefreshRequested = !1;
	}
	dispose() {
		this._refreshTimeoutID && clearTimeout(this._refreshTimeoutID);
	}
	refresh(e, t, n) {
		this._rowCount = n, e = e === void 0 ? 0 : e, t = t === void 0 ? this._rowCount - 1 : t, this._rowStart = this._rowStart === void 0 ? e : Math.min(this._rowStart, e), this._rowEnd = this._rowEnd === void 0 ? t : Math.max(this._rowEnd, t);
		let r = performance.now();
		if (r - this._lastRefreshMs >= this._debounceThresholdMS) this._lastRefreshMs = r, this._innerRefresh();
		else if (!this._additionalRefreshRequested) {
			let e = r - this._lastRefreshMs, t = this._debounceThresholdMS - e;
			this._additionalRefreshRequested = !0, this._refreshTimeoutID = window.setTimeout(() => {
				this._lastRefreshMs = performance.now(), this._innerRefresh(), this._additionalRefreshRequested = !1, this._refreshTimeoutID = void 0;
			}, t);
		}
	}
	_innerRefresh() {
		if (this._rowStart === void 0 || this._rowEnd === void 0 || this._rowCount === void 0) return;
		let e = Math.max(this._rowStart, 0), t = Math.min(this._rowEnd, this._rowCount - 1);
		this._rowStart = void 0, this._rowEnd = void 0, this._renderCallback(e, t);
	}
}, us = 20, ds = class extends O {
	constructor(e, t, n, r) {
		super(), this._terminal = e, this._coreBrowserService = n, this._renderService = r, this._rowColumns = /* @__PURE__ */ new WeakMap(), this._liveRegionLineCount = 0, this._charsToConsume = [], this._charsToAnnounce = "";
		let i = this._coreBrowserService.mainDocument;
		this._accessibilityContainer = i.createElement("div"), this._accessibilityContainer.classList.add("xterm-accessibility"), this._rowContainer = i.createElement("div"), this._rowContainer.setAttribute("role", "list"), this._rowContainer.classList.add("xterm-accessibility-tree"), this._rowElements = [];
		for (let e = 0; e < this._terminal.rows; e++) this._rowElements[e] = this._createAccessibilityTreeNode(), this._rowContainer.appendChild(this._rowElements[e]);
		if (this._topBoundaryFocusListener = (e) => this._handleBoundaryFocus(e, 0), this._bottomBoundaryFocusListener = (e) => this._handleBoundaryFocus(e, 1), this._rowElements[0].addEventListener("focus", this._topBoundaryFocusListener), this._rowElements[this._rowElements.length - 1].addEventListener("focus", this._bottomBoundaryFocusListener), this._accessibilityContainer.appendChild(this._rowContainer), this._liveRegion = i.createElement("div"), this._liveRegion.classList.add("live-region"), this._liveRegion.setAttribute("aria-live", "assertive"), this._accessibilityContainer.appendChild(this._liveRegion), this._liveRegionDebouncer = this._register(new ls(this._renderRows.bind(this))), !this._terminal.element) throw Error("Cannot enable accessibility before Terminal.open");
		this._terminal.element.insertAdjacentElement("afterbegin", this._accessibilityContainer), this._register(this._terminal.onResize((e) => this._handleResize(e.rows))), this._register(this._terminal.onRender((e) => this._refreshRows(e.start, e.end))), this._register(this._terminal.onScroll(() => this._refreshRows())), this._register(this._terminal.onA11yChar((e) => this._handleChar(e))), this._register(this._terminal.onLineFeed(() => this._handleChar("\n"))), this._register(this._terminal.onA11yTab((e) => this._handleTab(e))), this._register(this._terminal.onKey((e) => this._handleKey(e.key))), this._register(this._terminal.onBlur(() => this._clearLiveRegion())), this._register(this._renderService.onDimensionsChange(() => this._refreshRowsDimensions())), this._register(j(i, "selectionchange", () => this._handleSelectionChange())), this._register(this._coreBrowserService.onDprChange(() => this._refreshRowsDimensions())), this._refreshRowsDimensions(), this._refreshRows(), this._register(D(() => {
			this._accessibilityContainer.remove(), this._rowElements.length = 0;
		}));
	}
	_handleTab(e) {
		for (let t = 0; t < e; t++) this._handleChar(" ");
	}
	_handleChar(e) {
		this._liveRegionLineCount < us + 1 && (this._charsToConsume.length > 0 ? this._charsToConsume.shift() !== e && (this._charsToAnnounce += e) : this._charsToAnnounce += e, e === "\n" && (this._liveRegionLineCount++, this._liveRegionLineCount === us + 1 && (this._liveRegion.textContent += ne.get())));
	}
	_clearLiveRegion() {
		this._liveRegion.textContent = "", this._liveRegionLineCount = 0;
	}
	_handleKey(e) {
		this._clearLiveRegion(), /\p{Control}/u.test(e) || this._charsToConsume.push(e);
	}
	_refreshRows(e, t) {
		this._liveRegionDebouncer.refresh(e, t, this._terminal.rows);
	}
	_renderRows(e, t) {
		let n = this._terminal.buffer, r = n.lines.length.toString();
		for (let i = e; i <= t; i++) {
			let e = n.lines.get(n.ydisp + i), t = [], a = e?.translateToString(!0, void 0, void 0, t) || "", o = (n.ydisp + i + 1).toString(), s = this._rowElements[i];
			s && (a.length === 0 ? (s.textContent = "\xA0", this._rowColumns.set(s, [0, 1])) : (s.textContent = a, this._rowColumns.set(s, t)), s.setAttribute("aria-posinset", o), s.setAttribute("aria-setsize", r), this._alignRowWidth(s));
		}
		this._announceCharacters();
	}
	_announceCharacters() {
		this._charsToAnnounce.length !== 0 && (this._liveRegion.textContent += this._charsToAnnounce, this._charsToAnnounce = "");
	}
	_handleBoundaryFocus(e, t) {
		let n = e.target, r = this._rowElements[t === 0 ? 1 : this._rowElements.length - 2];
		if (n.getAttribute("aria-posinset") === (t === 0 ? "1" : `${this._terminal.buffer.lines.length}`) || e.relatedTarget !== r) return;
		let i, a;
		if (t === 0 ? (i = n, a = this._rowElements.pop(), this._rowContainer.removeChild(a)) : (i = this._rowElements.shift(), a = n, this._rowContainer.removeChild(i)), i.removeEventListener("focus", this._topBoundaryFocusListener), a.removeEventListener("focus", this._bottomBoundaryFocusListener), t === 0) {
			let e = this._createAccessibilityTreeNode();
			this._rowElements.unshift(e), this._rowContainer.insertAdjacentElement("afterbegin", e);
		} else {
			let e = this._createAccessibilityTreeNode();
			this._rowElements.push(e), this._rowContainer.appendChild(e);
		}
		this._rowElements[0].addEventListener("focus", this._topBoundaryFocusListener), this._rowElements[this._rowElements.length - 1].addEventListener("focus", this._bottomBoundaryFocusListener), this._terminal.scrollLines(t === 0 ? -1 : 1), this._rowElements[t === 0 ? 1 : this._rowElements.length - 2].focus(), e.preventDefault(), e.stopImmediatePropagation();
	}
	_handleSelectionChange() {
		if (this._rowElements.length === 0) return;
		let e = this._coreBrowserService.mainDocument.getSelection();
		if (!e) return;
		if (e.isCollapsed) {
			this._rowContainer.contains(e.anchorNode) && this._terminal.clearSelection();
			return;
		}
		if (!e.anchorNode || !e.focusNode) {
			console.error("anchorNode and/or focusNode are null");
			return;
		}
		let t = {
			node: e.anchorNode,
			offset: e.anchorOffset
		}, n = {
			node: e.focusNode,
			offset: e.focusOffset
		};
		if ((t.node.compareDocumentPosition(n.node) & Node.DOCUMENT_POSITION_PRECEDING || t.node === n.node && t.offset > n.offset) && ([t, n] = [n, t]), t.node.compareDocumentPosition(this._rowElements[0]) & (Node.DOCUMENT_POSITION_CONTAINED_BY | Node.DOCUMENT_POSITION_FOLLOWING) && (t = {
			node: this._rowElements[0].childNodes[0],
			offset: 0
		}), !this._rowContainer.contains(t.node)) return;
		let r = this._rowElements.slice(-1)[0];
		if (n.node.compareDocumentPosition(r) & (Node.DOCUMENT_POSITION_CONTAINED_BY | Node.DOCUMENT_POSITION_PRECEDING) && (n = {
			node: r,
			offset: r.textContent?.length ?? 0
		}), !this._rowContainer.contains(n.node)) return;
		let i = ({ node: e, offset: t }) => {
			let n = e instanceof Text ? e.parentNode : e, r = parseInt(n?.getAttribute("aria-posinset"), 10) - 1;
			if (isNaN(r)) return console.warn("row is invalid. Race condition?"), null;
			let i = this._rowColumns.get(n);
			if (!i) return console.warn("columns is null. Race condition?"), null;
			let a = t < i.length ? i[t] : i.slice(-1)[0] + 1;
			return a >= this._terminal.cols && (++r, a = 0), {
				row: r,
				column: a
			};
		}, a = i(t), o = i(n);
		if (a && o) {
			if (a.row > o.row || a.row === o.row && a.column >= o.column) throw Error("invalid range");
			this._terminal.select(a.column, a.row, (o.row - a.row) * this._terminal.cols - a.column + o.column);
		}
	}
	_handleResize(e) {
		this._rowElements[this._rowElements.length - 1].removeEventListener("focus", this._bottomBoundaryFocusListener);
		for (let e = this._rowContainer.children.length; e < this._terminal.rows; e++) this._rowElements[e] = this._createAccessibilityTreeNode(), this._rowContainer.appendChild(this._rowElements[e]);
		for (; this._rowElements.length > e;) this._rowContainer.removeChild(this._rowElements.pop());
		this._rowElements[this._rowElements.length - 1].addEventListener("focus", this._bottomBoundaryFocusListener), this._refreshRowsDimensions();
	}
	_createAccessibilityTreeNode() {
		let e = this._coreBrowserService.mainDocument.createElement("div");
		return e.setAttribute("role", "listitem"), e.tabIndex = -1, this._refreshRowDimensions(e), e;
	}
	_refreshRowsDimensions() {
		if (this._renderService.dimensions.css.cell.height) {
			Object.assign(this._accessibilityContainer.style, {
				width: `${this._renderService.dimensions.css.canvas.width}px`,
				fontSize: `${this._terminal.options.fontSize}px`
			}), this._rowElements.length !== this._terminal.rows && this._handleResize(this._terminal.rows);
			for (let e = 0; e < this._terminal.rows; e++) this._refreshRowDimensions(this._rowElements[e]), this._alignRowWidth(this._rowElements[e]);
		}
	}
	_refreshRowDimensions(e) {
		e.style.height = `${this._renderService.dimensions.css.cell.height}px`;
	}
	_alignRowWidth(e) {
		e.style.transform = "";
		let t = e.getBoundingClientRect().width, n = this._rowColumns.get(e)?.slice(-1)?.[0];
		if (!n) return;
		let r = n * this._renderService.dimensions.css.cell.width;
		e.style.transform = `scaleX(${r / t})`;
	}
};
ds = _([
	v(1, Se),
	v(2, je),
	v(3, Ne)
], ds);
var fs = class extends O {
	constructor(e, t, n, r, i) {
		super(), this._element = e, this._mouseService = t, this._renderService = n, this._bufferService = r, this._linkProviderService = i, this._linkCacheDisposables = [], this._isMouseOut = !0, this._wasResized = !1, this._activeLine = -1, this._onShowLinkUnderline = this._register(new A()), this.onShowLinkUnderline = this._onShowLinkUnderline.event, this._onHideLinkUnderline = this._register(new A()), this.onHideLinkUnderline = this._onHideLinkUnderline.event, this._register(D(() => {
			nt(this._linkCacheDisposables), this._linkCacheDisposables.length = 0, this._lastMouseEvent = void 0, this._activeProviderReplies?.clear();
		})), this._register(this._bufferService.onResize(() => {
			this._clearCurrentLink(), this._wasResized = !0;
		})), this._register(j(this._element, "mouseleave", () => {
			this._isMouseOut = !0, this._clearCurrentLink();
		})), this._register(j(this._element, "mousemove", this._handleMouseMove.bind(this))), this._register(j(this._element, "mousedown", this._handleMouseDown.bind(this))), this._register(j(this._element, "mouseup", this._handleMouseUp.bind(this)));
	}
	get currentLink() {
		return this._currentLink;
	}
	_handleMouseMove(e) {
		this._lastMouseEvent = e;
		let t = this._positionFromMouseEvent(e, this._element, this._mouseService);
		if (!t) return;
		this._isMouseOut = !1;
		let n = e.composedPath();
		for (let e = 0; e < n.length; e++) {
			let t = n[e];
			if (t.classList.contains("xterm")) break;
			if (t.classList.contains("xterm-hover")) return;
		}
		(!this._lastBufferCell || t.x !== this._lastBufferCell.x || t.y !== this._lastBufferCell.y) && (this._handleHover(t), this._lastBufferCell = t);
	}
	_handleHover(e) {
		this._activeLine !== e.y || this._wasResized ? (this._clearCurrentLink(), this._askForLink(e, !1), this._wasResized = !1) : this._currentLink && this._linkAtPosition(this._currentLink.link, e) || (this._clearCurrentLink(), this._askForLink(e, !0));
	}
	_askForLink(e, t) {
		(!this._activeProviderReplies || !t) && (this._activeProviderReplies?.forEach((e) => {
			e?.forEach((e) => {
				e.link.dispose && e.link.dispose();
			});
		}), this._activeProviderReplies = /* @__PURE__ */ new Map(), this._activeLine = e.y);
		let n = !1;
		for (let [r, i] of this._linkProviderService.linkProviders.entries()) t ? this._activeProviderReplies?.get(r) && (n = this._checkLinkProviderResult(r, e, n)) : i.provideLinks(e.y, (t) => {
			if (this._isMouseOut) return;
			let i = t?.map((e) => ({ link: e }));
			this._activeProviderReplies?.set(r, i), n = this._checkLinkProviderResult(r, e, n), this._activeProviderReplies?.size === this._linkProviderService.linkProviders.length && this._removeIntersectingLinks(e.y, this._activeProviderReplies);
		});
	}
	_removeIntersectingLinks(e, t) {
		let n = /* @__PURE__ */ new Set();
		for (let r = 0; r < t.size; r++) {
			let i = t.get(r);
			if (i) for (let t = 0; t < i.length; t++) {
				let r = i[t], a = r.link.range.start.y < e ? 0 : r.link.range.start.x, o = r.link.range.end.y > e ? this._bufferService.cols : r.link.range.end.x;
				for (let e = a; e <= o; e++) {
					if (n.has(e)) {
						i.splice(t--, 1);
						break;
					}
					n.add(e);
				}
			}
		}
	}
	_checkLinkProviderResult(e, t, n) {
		if (!this._activeProviderReplies) return n;
		let r = this._activeProviderReplies.get(e), i = !1;
		for (let t = 0; t < e; t++) (!this._activeProviderReplies.has(t) || this._activeProviderReplies.get(t)) && (i = !0);
		if (!i && r) {
			let e = r.find((e) => this._linkAtPosition(e.link, t));
			e && (n = !0, this._handleNewLink(e));
		}
		if (this._activeProviderReplies.size === this._linkProviderService.linkProviders.length && !n) for (let e = 0; e < this._activeProviderReplies.size; e++) {
			let r = this._activeProviderReplies.get(e)?.find((e) => this._linkAtPosition(e.link, t));
			if (r) {
				n = !0, this._handleNewLink(r);
				break;
			}
		}
		return n;
	}
	_handleMouseDown() {
		this._mouseDownLink = this._currentLink;
	}
	_handleMouseUp(e) {
		if (!this._currentLink) return;
		let t = this._positionFromMouseEvent(e, this._element, this._mouseService);
		t && this._mouseDownLink && ps(this._mouseDownLink.link, this._currentLink.link) && this._linkAtPosition(this._currentLink.link, t) && this._currentLink.link.activate(e, this._currentLink.link.text);
	}
	_clearCurrentLink(e, t) {
		!this._currentLink || !this._lastMouseEvent || (!e || !t || this._currentLink.link.range.start.y >= e && this._currentLink.link.range.end.y <= t) && (this._linkLeave(this._element, this._currentLink.link, this._lastMouseEvent), this._currentLink = void 0, nt(this._linkCacheDisposables), this._linkCacheDisposables.length = 0);
	}
	_handleNewLink(e) {
		if (!this._lastMouseEvent) return;
		let t = this._positionFromMouseEvent(this._lastMouseEvent, this._element, this._mouseService);
		t && this._linkAtPosition(e.link, t) && (this._currentLink = e, this._currentLink.state = {
			decorations: {
				underline: e.link.decorations === void 0 || e.link.decorations.underline,
				pointerCursor: e.link.decorations === void 0 || e.link.decorations.pointerCursor
			},
			isHovered: !0
		}, this._linkHover(this._element, e.link, this._lastMouseEvent), e.link.decorations = {}, Object.defineProperties(e.link.decorations, {
			pointerCursor: {
				get: () => this._currentLink?.state?.decorations.pointerCursor,
				set: (e) => {
					this._currentLink?.state && this._currentLink.state.decorations.pointerCursor !== e && (this._currentLink.state.decorations.pointerCursor = e, this._currentLink.state.isHovered && this._element.classList.toggle("xterm-cursor-pointer", e));
				}
			},
			underline: {
				get: () => this._currentLink?.state?.decorations.underline,
				set: (t) => {
					this._currentLink?.state && this._currentLink?.state?.decorations.underline !== t && (this._currentLink.state.decorations.underline = t, this._currentLink.state.isHovered && this._fireUnderlineEvent(e.link, t));
				}
			}
		}), this._linkCacheDisposables.push(this._renderService.onRenderedViewportChange((e) => {
			if (!this._currentLink) return;
			let t = e.start === 0 ? 0 : e.start + 1 + this._bufferService.buffer.ydisp, n = this._bufferService.buffer.ydisp + 1 + e.end;
			if (this._currentLink.link.range.start.y >= t && this._currentLink.link.range.end.y <= n && (this._clearCurrentLink(t, n), this._lastMouseEvent)) {
				let e = this._positionFromMouseEvent(this._lastMouseEvent, this._element, this._mouseService);
				e && this._askForLink(e, !1);
			}
		})));
	}
	_linkHover(e, t, n) {
		this._currentLink?.state && (this._currentLink.state.isHovered = !0, this._currentLink.state.decorations.underline && this._fireUnderlineEvent(t, !0), this._currentLink.state.decorations.pointerCursor && e.classList.add("xterm-cursor-pointer")), t.hover && t.hover(n, t.text);
	}
	_fireUnderlineEvent(e, t) {
		let n = e.range, r = this._bufferService.buffer.ydisp, i = this._createLinkUnderlineEvent(n.start.x - 1, n.start.y - r - 1, n.end.x, n.end.y - r - 1, void 0);
		(t ? this._onShowLinkUnderline : this._onHideLinkUnderline).fire(i);
	}
	_linkLeave(e, t, n) {
		this._currentLink?.state && (this._currentLink.state.isHovered = !1, this._currentLink.state.decorations.underline && this._fireUnderlineEvent(t, !1), this._currentLink.state.decorations.pointerCursor && e.classList.remove("xterm-cursor-pointer")), t.leave && t.leave(n, t.text);
	}
	_linkAtPosition(e, t) {
		let n = e.range.start.y * this._bufferService.cols + e.range.start.x, r = e.range.end.y * this._bufferService.cols + e.range.end.x, i = t.y * this._bufferService.cols + t.x;
		return n <= i && i <= r;
	}
	_positionFromMouseEvent(e, t, n) {
		let r = n.getCoords(e, t, this._bufferService.cols, this._bufferService.rows);
		if (r) return {
			x: r[0],
			y: r[1] + this._bufferService.buffer.ydisp
		};
	}
	_createLinkUnderlineEvent(e, t, n, r, i) {
		return {
			x1: e,
			y1: t,
			x2: n,
			y2: r,
			cols: this._bufferService.cols,
			fg: i
		};
	}
};
fs = _([
	v(1, Me),
	v(2, Ne),
	v(3, E),
	v(4, Le)
], fs);
function ps(e, t) {
	return e.text === t.text && e.range.start.x === t.range.start.x && e.range.start.y === t.range.start.y && e.range.end.x === t.range.end.x && e.range.end.y === t.range.end.y;
}
var ms = class extends es {
	constructor(e = {}) {
		super(e), this._linkifier = this._register(new ot()), this.browser = Mi, this._keyDownHandled = !1, this._keyDownSeen = !1, this._keyPressHandled = !1, this._unprocessedDeadKey = !1, this._accessibilityManager = this._register(new ot()), this._onCursorMove = this._register(new A()), this.onCursorMove = this._onCursorMove.event, this._onKey = this._register(new A()), this.onKey = this._onKey.event, this._onRender = this._register(new A()), this.onRender = this._onRender.event, this._onSelectionChange = this._register(new A()), this.onSelectionChange = this._onSelectionChange.event, this._onTitleChange = this._register(new A()), this.onTitleChange = this._onTitleChange.event, this._onBell = this._register(new A()), this.onBell = this._onBell.event, this._onFocus = this._register(new A()), this._onBlur = this._register(new A()), this._onA11yCharEmitter = this._register(new A()), this._onA11yTabEmitter = this._register(new A()), this._onWillOpen = this._register(new A()), this._setup(), this._decorationService = this._instantiationService.createInstance(os), this._instantiationService.setService(De, this._decorationService), this._linkProviderService = this._instantiationService.createInstance(Di), this._instantiationService.setService(Le, this._linkProviderService), this._linkProviderService.registerLinkProvider(this._instantiationService.createInstance(Oe)), this._register(this._inputHandler.onRequestBell(() => this._onBell.fire())), this._register(this._inputHandler.onRequestRefreshRows((e) => this.refresh(e?.start ?? 0, e?.end ?? this.rows - 1))), this._register(this._inputHandler.onRequestSendFocus(() => this._reportFocus())), this._register(this._inputHandler.onRequestReset(() => this.reset())), this._register(this._inputHandler.onRequestWindowsOptionsReport((e) => this._reportWindowsOptions(e))), this._register(this._inputHandler.onColor((e) => this._handleColorEvent(e))), this._register(ft.forward(this._inputHandler.onCursorMove, this._onCursorMove)), this._register(ft.forward(this._inputHandler.onTitleChange, this._onTitleChange)), this._register(ft.forward(this._inputHandler.onA11yChar, this._onA11yCharEmitter)), this._register(ft.forward(this._inputHandler.onA11yTab, this._onA11yTabEmitter)), this._register(this._bufferService.onResize((e) => this._afterResize(e.cols, e.rows))), this._register(D(() => {
			this._customKeyEventHandler = void 0, this.element?.parentNode?.removeChild(this.element);
		}));
	}
	get linkifier() {
		return this._linkifier.value;
	}
	get onFocus() {
		return this._onFocus.event;
	}
	get onBlur() {
		return this._onBlur.event;
	}
	get onA11yChar() {
		return this._onA11yCharEmitter.event;
	}
	get onA11yTab() {
		return this._onA11yTabEmitter.event;
	}
	get onWillOpen() {
		return this._onWillOpen.event;
	}
	_handleColorEvent(e) {
		if (this._themeService) for (let t of e) {
			let e, n = "";
			switch (t.index) {
				case 256:
					e = "foreground", n = "10";
					break;
				case 257:
					e = "background", n = "11";
					break;
				case 258:
					e = "cursor", n = "12";
					break;
				default: e = "ansi", n = "4;" + t.index;
			}
			switch (t.type) {
				case 0:
					let r = I.toColorRGB(e === "ansi" ? this._themeService.colors.ansi[t.index] : this._themeService.colors[e]);
					this.coreService.triggerDataEvent(`${M.ESC}]${n};${Ro(r)}${Kr.ST}`);
					break;
				case 1:
					if (e === "ansi") this._themeService.modifyColors((e) => e.ansi[t.index] = F.toColor(...t.color));
					else {
						let n = e;
						this._themeService.modifyColors((e) => e[n] = F.toColor(...t.color));
					}
					break;
				case 2: this._themeService.restoreColor(t.index);
			}
		}
	}
	_setup() {
		super._setup(), this._customKeyEventHandler = void 0;
	}
	get buffer() {
		return this.buffers.active;
	}
	focus() {
		this.textarea && this.textarea.focus({ preventScroll: !0 });
	}
	_handleScreenReaderModeOptionChange(e) {
		e ? !this._accessibilityManager.value && this._renderService && (this._accessibilityManager.value = this._instantiationService.createInstance(ds, this)) : this._accessibilityManager.clear();
	}
	_handleTextAreaFocus(e) {
		this.coreService.decPrivateModes.sendFocus && this.coreService.triggerDataEvent(M.ESC + "[I"), this.element.classList.add("focus"), this._showCursor(), this._onFocus.fire();
	}
	blur() {
		return this.textarea?.blur();
	}
	_handleTextAreaBlur() {
		this.textarea.value = "", this.refresh(this.buffer.y, this.buffer.y), this.coreService.decPrivateModes.sendFocus && this.coreService.triggerDataEvent(M.ESC + "[O"), this.element.classList.remove("focus"), this._onBlur.fire();
	}
	_syncTextArea() {
		if (!this.textarea || !this.buffer.isCursorInViewport || this._compositionHelper.isComposing || !this._renderService) return;
		let e = this.buffer.ybase + this.buffer.y, t = this.buffer.lines.get(e);
		if (!t) return;
		let n = Math.min(this.buffer.x, this.cols - 1), r = this._renderService.dimensions.css.cell.height, i = t.getWidth(n), a = this._renderService.dimensions.css.cell.width * i, o = this.buffer.y * this._renderService.dimensions.css.cell.height, s = n * this._renderService.dimensions.css.cell.width;
		this.textarea.style.left = s + "px", this.textarea.style.top = o + "px", this.textarea.style.width = a + "px", this.textarea.style.height = r + "px", this.textarea.style.lineHeight = r + "px", this.textarea.style.zIndex = "-5";
	}
	_initGlobal() {
		this._bindKeys(), this._register(j(this.element, "copy", (e) => {
			this.hasSelection() && ae(e, this._selectionService);
		}));
		let e = (e) => oe(e, this.textarea, this.coreService, this.optionsService);
		this._register(j(this.textarea, "paste", e)), this._register(j(this.element, "paste", e)), Ii ? this._register(j(this.element, "mousedown", (e) => {
			e.button === 2 && x(e, this.textarea, this.screenElement, this._selectionService, this.options.rightClickSelectsWord);
		})) : this._register(j(this.element, "contextmenu", (e) => {
			x(e, this.textarea, this.screenElement, this._selectionService, this.options.rightClickSelectsWord);
		})), Wi && this._register(j(this.element, "auxclick", (e) => {
			e.button === 1 && se(e, this.textarea, this.screenElement);
		}));
	}
	_bindKeys() {
		this._register(j(this.textarea, "keyup", (e) => this._keyUp(e), !0)), this._register(j(this.textarea, "keydown", (e) => this._keyDown(e), !0)), this._register(j(this.textarea, "keypress", (e) => this._keyPress(e), !0)), this._register(j(this.textarea, "compositionstart", () => this._compositionHelper.compositionstart())), this._register(j(this.textarea, "compositionupdate", (e) => this._compositionHelper.compositionupdate(e))), this._register(j(this.textarea, "compositionend", () => this._compositionHelper.compositionend())), this._register(j(this.textarea, "input", (e) => this._inputEvent(e), !0)), this._register(this.onRender(() => this._compositionHelper.updateCompositionElements()));
	}
	open(e) {
		if (!e) throw Error("Terminal requires a parent element.");
		if (e.isConnected || this._logService.debug("Terminal.open was called on an element that was not attached to the DOM"), this.element?.ownerDocument.defaultView && this._coreBrowserService) {
			this.element.ownerDocument.defaultView !== this._coreBrowserService.window && (this._coreBrowserService.window = this.element.ownerDocument.defaultView);
			return;
		}
		this._document = e.ownerDocument, this.options.documentOverride && this.options.documentOverride instanceof Document && (this._document = this.optionsService.rawOptions.documentOverride), this.element = this._document.createElement("div"), this.element.dir = "ltr", this.element.classList.add("terminal"), this.element.classList.add("xterm"), e.appendChild(this.element);
		let t = this._document.createDocumentFragment();
		this._viewportElement = this._document.createElement("div"), this._viewportElement.classList.add("xterm-viewport"), t.appendChild(this._viewportElement), this.screenElement = this._document.createElement("div"), this.screenElement.classList.add("xterm-screen"), this._register(j(this.screenElement, "mousemove", (e) => this.updateCursorStyle(e))), this._helperContainer = this._document.createElement("div"), this._helperContainer.classList.add("xterm-helpers"), this.screenElement.appendChild(this._helperContainer), t.appendChild(this.screenElement);
		let n = this.textarea = this._document.createElement("textarea");
		this.textarea.classList.add("xterm-helper-textarea"), this.textarea.setAttribute("aria-label", ee.get()), Gi || this.textarea.setAttribute("aria-multiline", "false"), this.textarea.setAttribute("autocorrect", "off"), this.textarea.setAttribute("autocapitalize", "off"), this.textarea.setAttribute("spellcheck", "false"), this.textarea.tabIndex = 0, this._register(this.optionsService.onSpecificOptionChange("disableStdin", () => n.readOnly = this.optionsService.rawOptions.disableStdin)), this.textarea.readOnly = this.optionsService.rawOptions.disableStdin, this._coreBrowserService = this._register(this._instantiationService.createInstance(Ti, this.textarea, e.ownerDocument.defaultView ?? window, this._document ?? typeof window < "u" ? window.document : null)), this._instantiationService.setService(je, this._coreBrowserService), this._register(j(this.textarea, "focus", (e) => this._handleTextAreaFocus(e))), this._register(j(this.textarea, "blur", () => this._handleTextAreaBlur())), this._helperContainer.appendChild(this.textarea), this._charSizeService = this._instantiationService.createInstance(xi, this._document, this._helperContainer), this._instantiationService.setService(Ae, this._charSizeService), this._themeService = this._instantiationService.createInstance(Oa), this._instantiationService.setService(Ie, this._themeService), this._characterJoinerService = this._instantiationService.createInstance(ni), this._instantiationService.setService(Fe, this._characterJoinerService), this._renderService = this._register(this._instantiationService.createInstance(Zi, this.rows, this.screenElement)), this._instantiationService.setService(Ne, this._renderService), this._register(this._renderService.onRenderedViewportChange((e) => this._onRender.fire(e))), this.onResize((e) => this._renderService.resize(e.cols, e.rows)), this._compositionView = this._document.createElement("div"), this._compositionView.classList.add("composition-view"), this._compositionHelper = this._instantiationService.createInstance(qr, this.textarea, this._compositionView), this._helperContainer.appendChild(this._compositionView), this._mouseService = this._instantiationService.createInstance(Ai), this._instantiationService.setService(Me, this._mouseService);
		let r = this._linkifier.value = this._register(this._instantiationService.createInstance(fs, this.screenElement));
		this.element.appendChild(t);
		try {
			this._onWillOpen.fire(this.element);
		} catch {}
		this._renderService.hasRenderer() || this._renderService.setRenderer(this._createRenderer()), this._register(this.onCursorMove(() => {
			this._renderService.handleCursorMove(), this._syncTextArea();
		})), this._register(this.onResize(() => this._renderService.handleResize(this.cols, this.rows))), this._register(this.onBlur(() => this._renderService.handleBlur())), this._register(this.onFocus(() => this._renderService.handleFocus())), this._viewport = this._register(this._instantiationService.createInstance(Rr, this.element, this.screenElement)), this._register(this._viewport.onRequestScrollLines((e) => {
			super.scrollLines(e, !1), this.refresh(0, this.rows - 1);
		})), this._selectionService = this._register(this._instantiationService.createInstance(ya, this.element, this.screenElement, r)), this._instantiationService.setService(Pe, this._selectionService), this._register(this._selectionService.onRequestScrollLines((e) => this.scrollLines(e.amount, e.suppressScrollEvent))), this._register(this._selectionService.onSelectionChange(() => this._onSelectionChange.fire())), this._register(this._selectionService.onRequestRedraw((e) => this._renderService.handleSelectionChanged(e.start, e.end, e.columnSelectMode))), this._register(this._selectionService.onLinuxMouseSelection((e) => {
			this.textarea.value = e, this.textarea.focus(), this.textarea.select();
		})), this._register(ft.any(this._onScroll.event, this._inputHandler.onScroll)(() => {
			this._selectionService.refresh(), this._viewport?.queueSync();
		})), this._register(this._instantiationService.createInstance(zr, this.screenElement)), this._register(j(this.element, "mousedown", (e) => this._selectionService.handleMouseDown(e))), this.coreMouseService.areMouseEventsActive ? (this._selectionService.disable(), this.element.classList.add("enable-mouse-events")) : this._selectionService.enable(), this.options.screenReaderMode && (this._accessibilityManager.value = this._instantiationService.createInstance(ds, this)), this._register(this.optionsService.onSpecificOptionChange("screenReaderMode", (e) => this._handleScreenReaderModeOptionChange(e))), this.options.overviewRuler.width && (this._overviewRulerRenderer = this._register(this._instantiationService.createInstance(Wr, this._viewportElement, this.screenElement))), this.optionsService.onSpecificOptionChange("overviewRuler", (e) => {
			!this._overviewRulerRenderer && e && this._viewportElement && this.screenElement && (this._overviewRulerRenderer = this._register(this._instantiationService.createInstance(Wr, this._viewportElement, this.screenElement)));
		}), this._charSizeService.measure(), this.refresh(0, this.rows - 1), this._initGlobal(), this.bindMouse();
	}
	_createRenderer() {
		return this._instantiationService.createInstance(bi, this, this._document, this.element, this.screenElement, this._viewportElement, this._helperContainer, this.linkifier);
	}
	bindMouse() {
		let e = this, t = this.element;
		function n(t) {
			let n = e._mouseService.getMouseReportCoords(t, e.screenElement);
			if (!n) return !1;
			let r, i;
			switch (t.overrideType || t.type) {
				case "mousemove":
					i = 32, t.buttons === void 0 ? (r = 3, t.button !== void 0 && (r = t.button < 3 ? t.button : 3)) : r = t.buttons & 1 ? 0 : t.buttons & 4 ? 1 : t.buttons & 2 ? 2 : 3;
					break;
				case "mouseup":
					i = 0, r = t.button < 3 ? t.button : 3;
					break;
				case "mousedown":
					i = 1, r = t.button < 3 ? t.button : 3;
					break;
				case "wheel":
					if (e._customWheelEventHandler && e._customWheelEventHandler(t) === !1) return !1;
					let n = t.deltaY;
					if (n === 0 || e.coreMouseService.consumeWheelEvent(t, e._renderService?.dimensions?.device?.cell?.height, e._coreBrowserService?.dpr) === 0) return !1;
					i = n < 0 ? 0 : 1, r = 4;
					break;
				default: return !1;
			}
			return i === void 0 || r === void 0 || r > 4 ? !1 : e.coreMouseService.triggerMouseEvent({
				col: n.col,
				row: n.row,
				x: n.x,
				y: n.y,
				button: r,
				action: i,
				ctrl: t.ctrlKey,
				alt: t.altKey,
				shift: t.shiftKey
			});
		}
		let r = {
			mouseup: null,
			wheel: null,
			mousedrag: null,
			mousemove: null
		}, i = {
			mouseup: (e) => (n(e), e.buttons || (this._document.removeEventListener("mouseup", r.mouseup), r.mousedrag && this._document.removeEventListener("mousemove", r.mousedrag)), this.cancel(e)),
			wheel: (e) => (n(e), this.cancel(e, !0)),
			mousedrag: (e) => {
				e.buttons && n(e);
			},
			mousemove: (e) => {
				e.buttons || n(e);
			}
		};
		this._register(this.coreMouseService.onProtocolChange((e) => {
			e ? (this.optionsService.rawOptions.logLevel === "debug" && this._logService.debug("Binding to mouse events:", this.coreMouseService.explainEvents(e)), this.element.classList.add("enable-mouse-events"), this._selectionService.disable()) : (this._logService.debug("Unbinding from mouse events."), this.element.classList.remove("enable-mouse-events"), this._selectionService.enable()), e & 8 ? r.mousemove ||= (t.addEventListener("mousemove", i.mousemove), i.mousemove) : (t.removeEventListener("mousemove", r.mousemove), r.mousemove = null), e & 16 ? r.wheel ||= (t.addEventListener("wheel", i.wheel, { passive: !1 }), i.wheel) : (t.removeEventListener("wheel", r.wheel), r.wheel = null), e & 2 ? r.mouseup ||= i.mouseup : (this._document.removeEventListener("mouseup", r.mouseup), r.mouseup = null), e & 4 ? r.mousedrag ||= i.mousedrag : (this._document.removeEventListener("mousemove", r.mousedrag), r.mousedrag = null);
		})), this.coreMouseService.activeProtocol = this.coreMouseService.activeProtocol, this._register(j(t, "mousedown", (e) => {
			if (e.preventDefault(), this.focus(), this.coreMouseService.areMouseEventsActive && !this._selectionService.shouldForceSelection(e)) return n(e), r.mouseup && this._document.addEventListener("mouseup", r.mouseup), r.mousedrag && this._document.addEventListener("mousemove", r.mousedrag), this.cancel(e);
		})), this._register(j(t, "wheel", (t) => {
			if (!r.wheel) {
				if (this._customWheelEventHandler && this._customWheelEventHandler(t) === !1) return !1;
				if (!this.buffer.hasScrollback) {
					if (t.deltaY === 0) return !1;
					if (e.coreMouseService.consumeWheelEvent(t, e._renderService?.dimensions?.device?.cell?.height, e._coreBrowserService?.dpr) === 0) return this.cancel(t, !0);
					let n = M.ESC + (this.coreService.decPrivateModes.applicationCursorKeys ? "O" : "[") + (t.deltaY < 0 ? "A" : "B");
					return this.coreService.triggerDataEvent(n, !0), this.cancel(t, !0);
				}
			}
		}, { passive: !1 }));
	}
	refresh(e, t) {
		this._renderService?.refreshRows(e, t);
	}
	updateCursorStyle(e) {
		this._selectionService?.shouldColumnSelect(e) ? this.element.classList.add("column-select") : this.element.classList.remove("column-select");
	}
	_showCursor() {
		this.coreService.isCursorInitialized || (this.coreService.isCursorInitialized = !0, this.refresh(this.buffer.y, this.buffer.y));
	}
	scrollLines(e, t) {
		this._viewport ? this._viewport.scrollLines(e) : super.scrollLines(e, t), this.refresh(0, this.rows - 1);
	}
	scrollPages(e) {
		this.scrollLines(e * (this.rows - 1));
	}
	scrollToTop() {
		this.scrollLines(-this._bufferService.buffer.ydisp);
	}
	scrollToBottom(e) {
		e && this._viewport ? this._viewport.scrollToLine(this.buffer.ybase, !0) : this.scrollLines(this._bufferService.buffer.ybase - this._bufferService.buffer.ydisp);
	}
	scrollToLine(e) {
		let t = e - this._bufferService.buffer.ydisp;
		t !== 0 && this.scrollLines(t);
	}
	paste(e) {
		b(e, this.textarea, this.coreService, this.optionsService);
	}
	attachCustomKeyEventHandler(e) {
		this._customKeyEventHandler = e;
	}
	attachCustomWheelEventHandler(e) {
		this._customWheelEventHandler = e;
	}
	registerLinkProvider(e) {
		return this._linkProviderService.registerLinkProvider(e);
	}
	registerCharacterJoiner(e) {
		if (!this._characterJoinerService) throw Error("Terminal must be opened first");
		let t = this._characterJoinerService.register(e);
		return this.refresh(0, this.rows - 1), t;
	}
	deregisterCharacterJoiner(e) {
		if (!this._characterJoinerService) throw Error("Terminal must be opened first");
		this._characterJoinerService.deregister(e) && this.refresh(0, this.rows - 1);
	}
	get markers() {
		return this.buffer.markers;
	}
	registerMarker(e) {
		return this.buffer.addMarker(this.buffer.ybase + this.buffer.y + e);
	}
	registerDecoration(e) {
		return this._decorationService.registerDecoration(e);
	}
	hasSelection() {
		return this._selectionService ? this._selectionService.hasSelection : !1;
	}
	select(e, t, n) {
		this._selectionService.setSelection(e, t, n);
	}
	getSelection() {
		return this._selectionService ? this._selectionService.selectionText : "";
	}
	getSelectionPosition() {
		if (this._selectionService && this._selectionService.hasSelection) return {
			start: {
				x: this._selectionService.selectionStart[0],
				y: this._selectionService.selectionStart[1]
			},
			end: {
				x: this._selectionService.selectionEnd[0],
				y: this._selectionService.selectionEnd[1]
			}
		};
	}
	clearSelection() {
		this._selectionService?.clearSelection();
	}
	selectAll() {
		this._selectionService?.selectAll();
	}
	selectLines(e, t) {
		this._selectionService?.selectLines(e, t);
	}
	_keyDown(e) {
		if (this._keyDownHandled = !1, this._keyDownSeen = !0, this._customKeyEventHandler && this._customKeyEventHandler(e) === !1) return !1;
		let t = this.browser.isMac && this.options.macOptionIsMeta && e.altKey;
		if (!t && !this._compositionHelper.keydown(e)) return this.options.scrollOnUserInput && this.buffer.ybase !== this.buffer.ydisp && this.scrollToBottom(!0), !1;
		!t && (e.key === "Dead" || e.key === "AltGraph") && (this._unprocessedDeadKey = !0);
		let n = ns(e, this.coreService.decPrivateModes.applicationCursorKeys, this.browser.isMac, this.options.macOptionIsMeta);
		if (this.updateCursorStyle(e), n.type === 3 || n.type === 2) {
			let t = this.rows - 1;
			return this.scrollLines(n.type === 2 ? -t : t), this.cancel(e, !0);
		}
		if (n.type === 1 && this.selectAll(), this._isThirdLevelShift(this.browser, e) || (n.cancel && this.cancel(e, !0), !n.key) || e.key && !e.ctrlKey && !e.altKey && !e.metaKey && e.key.length === 1 && e.key.charCodeAt(0) >= 65 && e.key.charCodeAt(0) <= 90) return !0;
		if (this._unprocessedDeadKey) return this._unprocessedDeadKey = !1, !0;
		if ((n.key === M.ETX || n.key === M.CR) && (this.textarea.value = ""), this._onKey.fire({
			key: n.key,
			domEvent: e
		}), this._showCursor(), this.coreService.triggerDataEvent(n.key, !0), !this.optionsService.rawOptions.screenReaderMode || e.altKey || e.ctrlKey) return this.cancel(e, !0);
		this._keyDownHandled = !0;
	}
	_isThirdLevelShift(e, t) {
		let n = e.isMac && !this.options.macOptionIsMeta && t.altKey && !t.ctrlKey && !t.metaKey || e.isWindows && t.altKey && t.ctrlKey && !t.metaKey || e.isWindows && t.getModifierState("AltGraph");
		return t.type === "keypress" ? n : n && (!t.keyCode || t.keyCode > 47);
	}
	_keyUp(e) {
		this._keyDownSeen = !1, !(this._customKeyEventHandler && this._customKeyEventHandler(e) === !1) && (hs(e) || this.focus(), this.updateCursorStyle(e), this._keyPressHandled = !1);
	}
	_keyPress(e) {
		let t;
		if (this._keyPressHandled = !1, this._keyDownHandled || this._customKeyEventHandler && this._customKeyEventHandler(e) === !1) return !1;
		if (this.cancel(e), e.charCode) t = e.charCode;
		else if (e.which === null || e.which === void 0) t = e.keyCode;
		else if (e.which !== 0 && e.charCode !== 0) t = e.which;
		else return !1;
		return !t || (e.altKey || e.ctrlKey || e.metaKey) && !this._isThirdLevelShift(this.browser, e) ? !1 : (t = String.fromCharCode(t), this._onKey.fire({
			key: t,
			domEvent: e
		}), this._showCursor(), this.coreService.triggerDataEvent(t, !0), this._keyPressHandled = !0, this._unprocessedDeadKey = !1, !0);
	}
	_inputEvent(e) {
		if (e.data && e.inputType === "insertText" && (!e.composed || !this._keyDownSeen) && !this.optionsService.rawOptions.screenReaderMode) {
			if (this._keyPressHandled) return !1;
			this._unprocessedDeadKey = !1;
			let t = e.data;
			return this.coreService.triggerDataEvent(t, !0), this.cancel(e), !0;
		}
		return !1;
	}
	resize(e, t) {
		e === this.cols && t === this.rows ? this._charSizeService && !this._charSizeService.hasValidSize && this._charSizeService.measure() : super.resize(e, t);
	}
	_afterResize(e, t) {
		this._charSizeService?.measure();
	}
	clear() {
		if (this.buffer.ybase !== 0 || this.buffer.y !== 0) {
			this.buffer.clearAllMarkers(), this.buffer.lines.set(0, this.buffer.lines.get(this.buffer.ybase + this.buffer.y)), this.buffer.lines.length = 1, this.buffer.ydisp = 0, this.buffer.ybase = 0, this.buffer.y = 0;
			for (let e = 1; e < this.rows; e++) this.buffer.lines.push(this.buffer.getBlankLine(V));
			this._onScroll.fire({ position: this.buffer.ydisp }), this.refresh(0, this.rows - 1);
		}
	}
	reset() {
		this.options.rows = this.rows, this.options.cols = this.cols;
		let e = this._customKeyEventHandler;
		this._setup(), super.reset(), this._selectionService?.reset(), this._decorationService.reset(), this._customKeyEventHandler = e, this.refresh(0, this.rows - 1);
	}
	clearTextureAtlas() {
		this._renderService?.clearTextureAtlas();
	}
	_reportFocus() {
		this.element?.classList.contains("focus") ? this.coreService.triggerDataEvent(M.ESC + "[I") : this.coreService.triggerDataEvent(M.ESC + "[O");
	}
	_reportWindowsOptions(e) {
		if (this._renderService) switch (e) {
			case 0:
				let e = this._renderService.dimensions.css.canvas.width.toFixed(0), t = this._renderService.dimensions.css.canvas.height.toFixed(0);
				this.coreService.triggerDataEvent(`${M.ESC}[4;${t};${e}t`);
				break;
			case 1:
				let n = this._renderService.dimensions.css.cell.width.toFixed(0), r = this._renderService.dimensions.css.cell.height.toFixed(0);
				this.coreService.triggerDataEvent(`${M.ESC}[6;${r};${n}t`);
		}
	}
	cancel(e, t) {
		if (this.options.cancelEvents || t) return e.preventDefault(), e.stopPropagation(), !1;
	}
};
function hs(e) {
	return e.keyCode === 16 || e.keyCode === 17 || e.keyCode === 18;
}
var gs = class {
	constructor() {
		this._addons = [];
	}
	dispose() {
		for (let e = this._addons.length - 1; e >= 0; e--) this._addons[e].instance.dispose();
	}
	loadAddon(e, t) {
		let n = {
			instance: t,
			dispose: t.dispose,
			isDisposed: !1
		};
		this._addons.push(n), t.dispose = () => this._wrappedAddonDispose(n), t.activate(e);
	}
	_wrappedAddonDispose(e) {
		if (e.isDisposed) return;
		let t = -1;
		for (let n = 0; n < this._addons.length; n++) if (this._addons[n] === e) {
			t = n;
			break;
		}
		if (t === -1) throw Error("Could not dispose an addon that has not been loaded");
		e.isDisposed = !0, e.dispose.apply(e.instance), this._addons.splice(t, 1);
	}
}, _s = class {
	constructor(e) {
		this._line = e;
	}
	get isWrapped() {
		return this._line.isWrapped;
	}
	get length() {
		return this._line.length;
	}
	getCell(e, t) {
		if (!(e < 0 || e >= this._line.length)) return t ? (this._line.loadCell(e, t), t) : this._line.loadCell(e, new pe());
	}
	translateToString(e, t, n) {
		return this._line.translateToString(e, t, n);
	}
}, vs = class {
	constructor(e, t) {
		this._buffer = e, this.type = t;
	}
	init(e) {
		return this._buffer = e, this;
	}
	get cursorY() {
		return this._buffer.y;
	}
	get cursorX() {
		return this._buffer.x;
	}
	get viewportY() {
		return this._buffer.ydisp;
	}
	get baseY() {
		return this._buffer.ybase;
	}
	get length() {
		return this._buffer.lines.length;
	}
	getLine(e) {
		let t = this._buffer.lines.get(e);
		if (t) return new _s(t);
	}
	getNullCell() {
		return new pe();
	}
}, ys = class extends O {
	constructor(e) {
		super(), this._core = e, this._onBufferChange = this._register(new A()), this.onBufferChange = this._onBufferChange.event, this._normal = new vs(this._core.buffers.normal, "normal"), this._alternate = new vs(this._core.buffers.alt, "alternate"), this._core.buffers.onBufferActivate(() => this._onBufferChange.fire(this.active));
	}
	get active() {
		if (this._core.buffers.active === this._core.buffers.normal) return this.normal;
		if (this._core.buffers.active === this._core.buffers.alt) return this.alternate;
		throw Error("Active buffer is neither normal nor alternate");
	}
	get normal() {
		return this._normal.init(this._core.buffers.normal);
	}
	get alternate() {
		return this._alternate.init(this._core.buffers.alt);
	}
}, bs = class {
	constructor(e) {
		this._core = e;
	}
	registerCsiHandler(e, t) {
		return this._core.registerCsiHandler(e, (e) => t(e.toArray()));
	}
	addCsiHandler(e, t) {
		return this.registerCsiHandler(e, t);
	}
	registerDcsHandler(e, t) {
		return this._core.registerDcsHandler(e, (e, n) => t(e, n.toArray()));
	}
	addDcsHandler(e, t) {
		return this.registerDcsHandler(e, t);
	}
	registerEscHandler(e, t) {
		return this._core.registerEscHandler(e, t);
	}
	addEscHandler(e, t) {
		return this.registerEscHandler(e, t);
	}
	registerOscHandler(e, t) {
		return this._core.registerOscHandler(e, t);
	}
	addOscHandler(e, t) {
		return this.registerOscHandler(e, t);
	}
}, xs = class {
	constructor(e) {
		this._core = e;
	}
	register(e) {
		this._core.unicodeService.register(e);
	}
	get versions() {
		return this._core.unicodeService.versions;
	}
	get activeVersion() {
		return this._core.unicodeService.activeVersion;
	}
	set activeVersion(e) {
		this._core.unicodeService.activeVersion = e;
	}
}, Ss = ["cols", "rows"], Cs = 0, ws = class extends O {
	constructor(e) {
		super(), this._core = this._register(new ms(e)), this._addonManager = this._register(new gs()), this._publicOptions = { ...this._core.options };
		let t = (e) => this._core.options[e], n = (e, t) => {
			this._checkReadonlyOptions(e), this._core.options[e] = t;
		};
		for (let e in this._core.options) {
			let r = {
				get: t.bind(this, e),
				set: n.bind(this, e)
			};
			Object.defineProperty(this._publicOptions, e, r);
		}
	}
	_checkReadonlyOptions(e) {
		if (Ss.includes(e)) throw Error(`Option "${e}" can only be set in the constructor`);
	}
	_checkProposedApi() {
		if (!this._core.optionsService.rawOptions.allowProposedApi) throw Error("You must set the allowProposedApi option to true to use proposed API");
	}
	get onBell() {
		return this._core.onBell;
	}
	get onBinary() {
		return this._core.onBinary;
	}
	get onCursorMove() {
		return this._core.onCursorMove;
	}
	get onData() {
		return this._core.onData;
	}
	get onKey() {
		return this._core.onKey;
	}
	get onLineFeed() {
		return this._core.onLineFeed;
	}
	get onRender() {
		return this._core.onRender;
	}
	get onResize() {
		return this._core.onResize;
	}
	get onScroll() {
		return this._core.onScroll;
	}
	get onSelectionChange() {
		return this._core.onSelectionChange;
	}
	get onTitleChange() {
		return this._core.onTitleChange;
	}
	get onWriteParsed() {
		return this._core.onWriteParsed;
	}
	get element() {
		return this._core.element;
	}
	get parser() {
		return this._parser ||= new bs(this._core), this._parser;
	}
	get unicode() {
		return this._checkProposedApi(), new xs(this._core);
	}
	get textarea() {
		return this._core.textarea;
	}
	get rows() {
		return this._core.rows;
	}
	get cols() {
		return this._core.cols;
	}
	get buffer() {
		return this._buffer ||= this._register(new ys(this._core)), this._buffer;
	}
	get markers() {
		return this._checkProposedApi(), this._core.markers;
	}
	get modes() {
		let e = this._core.coreService.decPrivateModes, t = "none";
		switch (this._core.coreMouseService.activeProtocol) {
			case "X10":
				t = "x10";
				break;
			case "VT200":
				t = "vt200";
				break;
			case "DRAG":
				t = "drag";
				break;
			case "ANY": t = "any";
		}
		return {
			applicationCursorKeysMode: e.applicationCursorKeys,
			applicationKeypadMode: e.applicationKeypad,
			bracketedPasteMode: e.bracketedPasteMode,
			insertMode: this._core.coreService.modes.insertMode,
			mouseTrackingMode: t,
			originMode: e.origin,
			reverseWraparoundMode: e.reverseWraparound,
			sendFocusMode: e.sendFocus,
			synchronizedOutputMode: e.synchronizedOutput,
			wraparoundMode: e.wraparound
		};
	}
	get options() {
		return this._publicOptions;
	}
	set options(e) {
		for (let t in e) this._publicOptions[t] = e[t];
	}
	blur() {
		this._core.blur();
	}
	focus() {
		this._core.focus();
	}
	input(e, t = !0) {
		this._core.input(e, t);
	}
	resize(e, t) {
		this._verifyIntegers(e, t), this._core.resize(e, t);
	}
	open(e) {
		this._core.open(e);
	}
	attachCustomKeyEventHandler(e) {
		this._core.attachCustomKeyEventHandler(e);
	}
	attachCustomWheelEventHandler(e) {
		this._core.attachCustomWheelEventHandler(e);
	}
	registerLinkProvider(e) {
		return this._core.registerLinkProvider(e);
	}
	registerCharacterJoiner(e) {
		return this._checkProposedApi(), this._core.registerCharacterJoiner(e);
	}
	deregisterCharacterJoiner(e) {
		this._checkProposedApi(), this._core.deregisterCharacterJoiner(e);
	}
	registerMarker(e = 0) {
		return this._verifyIntegers(e), this._core.registerMarker(e);
	}
	registerDecoration(e) {
		return this._checkProposedApi(), this._verifyPositiveIntegers(e.x ?? 0, e.width ?? 0, e.height ?? 0), this._core.registerDecoration(e);
	}
	hasSelection() {
		return this._core.hasSelection();
	}
	select(e, t, n) {
		this._verifyIntegers(e, t, n), this._core.select(e, t, n);
	}
	getSelection() {
		return this._core.getSelection();
	}
	getSelectionPosition() {
		return this._core.getSelectionPosition();
	}
	clearSelection() {
		this._core.clearSelection();
	}
	selectAll() {
		this._core.selectAll();
	}
	selectLines(e, t) {
		this._verifyIntegers(e, t), this._core.selectLines(e, t);
	}
	dispose() {
		super.dispose();
	}
	scrollLines(e) {
		this._verifyIntegers(e), this._core.scrollLines(e);
	}
	scrollPages(e) {
		this._verifyIntegers(e), this._core.scrollPages(e);
	}
	scrollToTop() {
		this._core.scrollToTop();
	}
	scrollToBottom() {
		this._core.scrollToBottom();
	}
	scrollToLine(e) {
		this._verifyIntegers(e), this._core.scrollToLine(e);
	}
	clear() {
		this._core.clear();
	}
	write(e, t) {
		this._core.write(e, t);
	}
	writeln(e, t) {
		this._core.write(e), this._core.write("\r\n", t);
	}
	paste(e) {
		this._core.paste(e);
	}
	refresh(e, t) {
		this._verifyIntegers(e, t), this._core.refresh(e, t);
	}
	reset() {
		this._core.reset();
	}
	clearTextureAtlas() {
		this._core.clearTextureAtlas();
	}
	loadAddon(e) {
		this._addonManager.loadAddon(this, e);
	}
	static get strings() {
		return {
			get promptLabel() {
				return ee.get();
			},
			set promptLabel(e) {
				ee.set(e);
			},
			get tooMuchOutput() {
				return ne.get();
			},
			set tooMuchOutput(e) {
				ne.set(e);
			}
		};
	}
	_verifyIntegers(...e) {
		for (Cs of e) if (Cs === 1 / 0 || isNaN(Cs) || Cs % 1 != 0) throw Error("This API only accepts integers");
	}
	_verifyPositiveIntegers(...e) {
		for (Cs of e) if (Cs && (Cs === 1 / 0 || isNaN(Cs) || Cs % 1 != 0 || Cs < 0)) throw Error("This API only accepts positive integers");
	}
}, Ts = 2, Es = 1, Ds = class {
	activate(e) {
		this._terminal = e;
	}
	dispose() {}
	fit() {
		let e = this.proposeDimensions();
		if (!e || !this._terminal || isNaN(e.cols) || isNaN(e.rows)) return;
		let t = this._terminal._core;
		(this._terminal.rows !== e.rows || this._terminal.cols !== e.cols) && (t._renderService.clear(), this._terminal.resize(e.cols, e.rows));
	}
	proposeDimensions() {
		if (!this._terminal || !this._terminal.element || !this._terminal.element.parentElement) return;
		let e = this._terminal._core._renderService.dimensions;
		if (e.css.cell.width === 0 || e.css.cell.height === 0) return;
		let t = this._terminal.options.scrollback === 0 ? 0 : this._terminal.options.overviewRuler?.width || 14, n = window.getComputedStyle(this._terminal.element.parentElement), r = parseInt(n.getPropertyValue("height")), i = Math.max(0, parseInt(n.getPropertyValue("width"))), a = window.getComputedStyle(this._terminal.element), o = {
			top: parseInt(a.getPropertyValue("padding-top")),
			bottom: parseInt(a.getPropertyValue("padding-bottom")),
			right: parseInt(a.getPropertyValue("padding-right")),
			left: parseInt(a.getPropertyValue("padding-left"))
		}, s = o.top + o.bottom, c = o.right + o.left, l = r - s, u = i - c - t;
		return {
			cols: Math.max(Ts, Math.floor(u / e.css.cell.width)),
			rows: Math.max(Es, Math.floor(l / e.css.cell.height))
		};
	}
}, Os = class {
	constructor(e, t, n, r = {}) {
		this._terminal = e, this._regex = t, this._handler = n, this._options = r;
	}
	provideLinks(e, t) {
		let n = As.computeLink(e, this._regex, this._terminal, this._handler);
		t(this._addCallbacks(n));
	}
	_addCallbacks(e) {
		return e.map((e) => (e.leave = this._options.leave, e.hover = (t, n) => {
			if (this._options.hover) {
				let { range: r } = e;
				this._options.hover(t, n, r);
			}
		}, e));
	}
};
function ks(e) {
	try {
		let t = new URL(e), n = t.password && t.username ? `${t.protocol}//${t.username}:${t.password}@${t.host}` : t.username ? `${t.protocol}//${t.username}@${t.host}` : `${t.protocol}//${t.host}`;
		return e.toLocaleLowerCase().startsWith(n.toLocaleLowerCase());
	} catch {
		return !1;
	}
}
var As = class e {
	static computeLink(t, n, r, i) {
		let a = new RegExp(n.source, (n.flags || "") + "g"), [o, s] = e._getWindowedLineStrings(t - 1, r), c = o.join(""), l, u = [];
		for (; l = a.exec(c);) {
			let t = l[0];
			if (!ks(t)) continue;
			let [n, a] = e._mapStrIdx(r, s, 0, l.index), [o, c] = e._mapStrIdx(r, n, a, t.length);
			if (n === -1 || a === -1 || o === -1 || c === -1) continue;
			let d = {
				start: {
					x: a + 1,
					y: n + 1
				},
				end: {
					x: c,
					y: o + 1
				}
			};
			u.push({
				range: d,
				text: t,
				activate: i
			});
		}
		return u;
	}
	static _getWindowedLineStrings(e, t) {
		let n, r = e, i = e, a = 0, o = "", s = [];
		if (n = t.buffer.active.getLine(e)) {
			let e = n.translateToString(!0);
			if (n.isWrapped && e[0] !== " ") {
				for (a = 0; (n = t.buffer.active.getLine(--r)) && a < 2048 && (o = n.translateToString(!0), a += o.length, s.push(o), n.isWrapped && o.indexOf(" ") === -1););
				s.reverse();
			}
			for (s.push(e), a = 0; (n = t.buffer.active.getLine(++i)) && n.isWrapped && a < 2048 && (o = n.translateToString(!0), a += o.length, s.push(o), o.indexOf(" ") === -1););
		}
		return [s, r];
	}
	static _mapStrIdx(e, t, n, r) {
		let i = e.buffer.active, a = i.getNullCell(), o = n;
		for (; r;) {
			let e = i.getLine(t);
			if (!e) return [-1, -1];
			for (let n = o; n < e.length; ++n) {
				e.getCell(n, a);
				let o = a.getChars();
				if (a.getWidth() && (r -= o.length || 1, n === e.length - 1 && o === "")) {
					let e = i.getLine(t + 1);
					e && e.isWrapped && (e.getCell(0, a), a.getWidth() === 2 && (r += 1));
				}
				if (r < 0) return [t, n];
			}
			t++, o = 0;
		}
		return [t, o];
	}
}, js = /(https?|HTTPS?):[/]{2}[^\s"'!*(){}|\\\^<>`]*[^\s"':,.!?{}|\\\^~\[\]`()<>]/;
function Ms(e, t) {
	let n = window.open();
	if (n) {
		try {
			n.opener = null;
		} catch {}
		n.location.href = t;
	} else console.warn("Opening link blocked as opener could not be cleared");
}
var Ns = class {
	constructor(e = Ms, t = {}) {
		this._handler = e, this._options = t;
	}
	activate(e) {
		this._terminal = e;
		let t = this._options, n = t.urlRegex || js;
		this._linkProvider = this._terminal.registerLinkProvider(new Os(this._terminal, n, this._handler, t));
	}
	dispose() {
		this._linkProvider?.dispose();
	}
}, Ps = Object.defineProperty, Fs = Object.getOwnPropertyDescriptor, Is = (e, t, n, r) => {
	for (var i = r > 1 ? void 0 : r ? Fs(t, n) : t, a = e.length - 1, o; a >= 0; a--) (o = e[a]) && (i = (r ? o(t, n, i) : o(i)) || i);
	return r && i && Ps(t, n, i), i;
}, Ls = (e, t) => (n, r) => t(n, r, e), Rs = new class {
	constructor() {
		this.listeners = [], this.unexpectedErrorHandler = function(e) {
			setTimeout(() => {
				throw e.stack ? Us.isErrorNoTelemetry(e) ? new Us(e.message + "\n\n" + e.stack) : /* @__PURE__ */ Error(e.message + "\n\n" + e.stack) : e;
			}, 0);
		};
	}
	addListener(e) {
		return this.listeners.push(e), () => {
			this._removeListener(e);
		};
	}
	emit(e) {
		this.listeners.forEach((t) => {
			t(e);
		});
	}
	_removeListener(e) {
		this.listeners.splice(this.listeners.indexOf(e), 1);
	}
	setUnexpectedErrorHandler(e) {
		this.unexpectedErrorHandler = e;
	}
	getUnexpectedErrorHandler() {
		return this.unexpectedErrorHandler;
	}
	onUnexpectedError(e) {
		this.unexpectedErrorHandler(e), this.emit(e);
	}
	onUnexpectedExternalError(e) {
		this.unexpectedErrorHandler(e);
	}
}();
function zs(e) {
	Vs(e) || Rs.onUnexpectedError(e);
}
var Bs = "Canceled";
function Vs(e) {
	return e instanceof Hs || e instanceof Error && e.name === Bs && e.message === Bs;
}
var Hs = class extends Error {
	constructor() {
		super(Bs), this.name = this.message;
	}
}, Us = class e extends Error {
	constructor(e) {
		super(e), this.name = "CodeExpectedError";
	}
	static fromError(t) {
		if (t instanceof e) return t;
		let n = new e();
		return n.message = t.message, n.stack = t.stack, n;
	}
	static isErrorNoTelemetry(e) {
		return e.name === "CodeExpectedError";
	}
}, Ws;
((e) => {
	function t(e) {
		return e < 0;
	}
	e.isLessThan = t;
	function n(e) {
		return e <= 0;
	}
	e.isLessThanOrEqual = n;
	function r(e) {
		return e > 0;
	}
	e.isGreaterThan = r;
	function i(e) {
		return e === 0;
	}
	e.isNeitherLessOrGreaterThan = i, e.greaterThan = 1, e.lessThan = -1, e.neitherLessOrGreaterThan = 0;
})(Ws ||= {});
var Gs = class e {
	constructor(e) {
		this.iterate = e;
	}
	forEach(e) {
		this.iterate((t) => (e(t), !0));
	}
	toArray() {
		let e = [];
		return this.iterate((t) => (e.push(t), !0)), e;
	}
	filter(t) {
		return new e((e) => this.iterate((n) => !t(n) || e(n)));
	}
	map(t) {
		return new e((e) => this.iterate((n) => e(t(n))));
	}
	some(e) {
		let t = !1;
		return this.iterate((n) => (t = e(n), !t)), t;
	}
	findFirst(e) {
		let t;
		return this.iterate((n) => !e(n) || (t = n, !1)), t;
	}
	findLast(e) {
		let t;
		return this.iterate((n) => (e(n) && (t = n), !0)), t;
	}
	findLastMaxBy(e) {
		let t, n = !0;
		return this.iterate((r) => ((n || Ws.isGreaterThan(e(r, t))) && (n = !1, t = r), !0)), t;
	}
};
Gs.empty = new Gs((e) => {});
function Ks(e, t) {
	let n = this, r = !1, i;
	return function() {
		if (r) return i;
		if (r = !0, t) try {
			i = e.apply(n, arguments);
		} finally {
			t();
		}
		else i = e.apply(n, arguments);
		return i;
	};
}
var qs;
((e) => {
	function t(e) {
		return e && typeof e == "object" && typeof e[Symbol.iterator] == "function";
	}
	e.is = t;
	let n = Object.freeze([]);
	function r() {
		return n;
	}
	e.empty = r;
	function* i(e) {
		yield e;
	}
	e.single = i;
	function a(e) {
		return t(e) ? e : i(e);
	}
	e.wrap = a;
	function o(e) {
		return e || n;
	}
	e.from = o;
	function* s(e) {
		for (let t = e.length - 1; t >= 0; t--) yield e[t];
	}
	e.reverse = s;
	function c(e) {
		return !e || e[Symbol.iterator]().next().done === !0;
	}
	e.isEmpty = c;
	function l(e) {
		return e[Symbol.iterator]().next().value;
	}
	e.first = l;
	function u(e, t) {
		let n = 0;
		for (let r of e) if (t(r, n++)) return !0;
		return !1;
	}
	e.some = u;
	function d(e, t) {
		for (let n of e) if (t(n)) return n;
	}
	e.find = d;
	function* f(e, t) {
		for (let n of e) t(n) && (yield n);
	}
	e.filter = f;
	function* p(e, t) {
		let n = 0;
		for (let r of e) yield t(r, n++);
	}
	e.map = p;
	function* m(e, t) {
		let n = 0;
		for (let r of e) yield* t(r, n++);
	}
	e.flatMap = m;
	function* h(...e) {
		for (let t of e) yield* t;
	}
	e.concat = h;
	function g(e, t, n) {
		let r = n;
		for (let n of e) r = t(r, n);
		return r;
	}
	e.reduce = g;
	function* _(e, t, n = e.length) {
		for (t < 0 && (t += e.length), n < 0 ? n += e.length : n > e.length && (n = e.length); t < n; t++) yield e[t];
	}
	e.slice = _;
	function v(t, n = Infinity) {
		let r = [];
		if (n === 0) return [r, t];
		let i = t[Symbol.iterator]();
		for (let t = 0; t < n; t++) {
			let t = i.next();
			if (t.done) return [r, e.empty()];
			r.push(t.value);
		}
		return [r, { [Symbol.iterator]() {
			return i;
		} }];
	}
	e.consume = v;
	async function y(e) {
		let t = [];
		for await (let n of e) t.push(n);
		return Promise.resolve(t);
	}
	e.asyncToArray = y;
})(qs ||= {});
var Js = null;
function Ys(e) {
	return Js?.trackDisposable(e), e;
}
function Xs(e) {
	Js?.markAsDisposed(e);
}
function Zs(e, t) {
	Js?.setParent(e, t);
}
function Qs(e) {
	if (qs.is(e)) {
		let t = [];
		for (let n of e) if (n) try {
			n.dispose();
		} catch (e) {
			t.push(e);
		}
		if (t.length === 1) throw t[0];
		if (t.length > 1) throw AggregateError(t, "Encountered errors while disposing of store");
		return Array.isArray(e) ? [] : e;
	}
	if (e) return e.dispose(), e;
}
function $s(...e) {
	return ec(() => Qs(e));
}
function ec(e) {
	let t = Ys({ dispose: Ks(() => {
		Xs(t), e();
	}) });
	return t;
}
var tc = class e {
	constructor() {
		this._toDispose = /* @__PURE__ */ new Set(), this._isDisposed = !1, Ys(this);
	}
	dispose() {
		this._isDisposed || (Xs(this), this._isDisposed = !0, this.clear());
	}
	get isDisposed() {
		return this._isDisposed;
	}
	clear() {
		if (this._toDispose.size !== 0) try {
			Qs(this._toDispose);
		} finally {
			this._toDispose.clear();
		}
	}
	add(t) {
		if (!t) return t;
		if (t === this) throw Error("Cannot register a disposable on itself!");
		return Zs(t, this), this._isDisposed ? e.DISABLE_DISPOSED_WARNING || console.warn((/* @__PURE__ */ Error("Trying to add a disposable to a DisposableStore that has already been disposed of. The added object will be leaked!")).stack) : this._toDispose.add(t), t;
	}
	delete(e) {
		if (e) {
			if (e === this) throw Error("Cannot dispose a disposable on itself!");
			this._toDispose.delete(e), e.dispose();
		}
	}
	deleteAndLeak(e) {
		e && this._toDispose.has(e) && (this._toDispose.delete(e), Zs(e, null));
	}
};
tc.DISABLE_DISPOSED_WARNING = !1;
var nc = tc, rc = class {
	constructor() {
		this._store = new nc(), Ys(this), Zs(this._store, this);
	}
	dispose() {
		Xs(this), this._store.dispose();
	}
	_register(e) {
		if (e === this) throw Error("Cannot register a disposable on itself!");
		return this._store.add(e);
	}
};
rc.None = Object.freeze({ dispose() {} });
var ic = class {
	constructor() {
		this._isDisposed = !1, Ys(this);
	}
	get value() {
		return this._isDisposed ? void 0 : this._value;
	}
	set value(e) {
		this._isDisposed || e === this._value || (this._value?.dispose(), e && Zs(e, this), this._value = e);
	}
	clear() {
		this.value = void 0;
	}
	dispose() {
		this._isDisposed = !0, Xs(this), this._value?.dispose(), this._value = void 0;
	}
	clearAndLeak() {
		let e = this._value;
		return this._value = void 0, e && Zs(e, null), e;
	}
}, ac = typeof process < "u" && "title" in process, oc = ac ? "node" : navigator.userAgent, sc = ac ? "node" : navigator.platform, cc = oc.includes("Firefox"), lc = oc.includes("Edge"), uc = /^((?!chrome|android).)*safari/i.test(oc);
function dc() {
	if (!uc) return 0;
	let e = oc.match(/Version\/(\d+)/);
	return e === null || e.length < 2 ? 0 : parseInt(e[1]);
}
[
	"Macintosh",
	"MacIntel",
	"MacPPC",
	"Mac68K"
].includes(sc), [
	"Windows",
	"Win16",
	"Win32",
	"WinCE"
].includes(sc), sc.indexOf("Linux"), /\bCrOS\b/.test(oc);
var fc = "", G = 0, K = 0, q = 0, J = 0, pc = {
	css: "#00000000",
	rgba: 0
}, mc;
((e) => {
	function t(e, t, n, r) {
		return r === void 0 ? `#${yc(e)}${yc(t)}${yc(n)}` : `#${yc(e)}${yc(t)}${yc(n)}${yc(r)}`;
	}
	e.toCss = t;
	function n(e, t, n, r = 255) {
		return (e << 24 | t << 16 | n << 8 | r) >>> 0;
	}
	e.toRgba = n;
	function r(t, n, r, i) {
		return {
			css: e.toCss(t, n, r, i),
			rgba: e.toRgba(t, n, r, i)
		};
	}
	e.toColor = r;
})(mc ||= {});
var hc;
((e) => {
	function t(e, t) {
		if (J = (t.rgba & 255) / 255, J === 1) return {
			css: t.css,
			rgba: t.rgba
		};
		let n = t.rgba >> 24 & 255, r = t.rgba >> 16 & 255, i = t.rgba >> 8 & 255, a = e.rgba >> 24 & 255, o = e.rgba >> 16 & 255, s = e.rgba >> 8 & 255;
		return G = a + Math.round((n - a) * J), K = o + Math.round((r - o) * J), q = s + Math.round((i - s) * J), {
			css: mc.toCss(G, K, q),
			rgba: mc.toRgba(G, K, q)
		};
	}
	e.blend = t;
	function n(e) {
		return (e.rgba & 255) == 255;
	}
	e.isOpaque = n;
	function r(e, t, n) {
		let r = vc.ensureContrastRatio(e.rgba, t.rgba, n);
		if (r) return mc.toColor(r >> 24 & 255, r >> 16 & 255, r >> 8 & 255);
	}
	e.ensureContrastRatio = r;
	function i(e) {
		let t = (e.rgba | 255) >>> 0;
		return [G, K, q] = vc.toChannels(t), {
			css: mc.toCss(G, K, q),
			rgba: t
		};
	}
	e.opaque = i;
	function a(e, t) {
		return J = Math.round(t * 255), [G, K, q] = vc.toChannels(e.rgba), {
			css: mc.toCss(G, K, q, J),
			rgba: mc.toRgba(G, K, q, J)
		};
	}
	e.opacity = a;
	function o(e, t) {
		return J = e.rgba & 255, a(e, J * t / 255);
	}
	e.multiplyOpacity = o;
	function s(e) {
		return [
			e.rgba >> 24 & 255,
			e.rgba >> 16 & 255,
			e.rgba >> 8 & 255
		];
	}
	e.toColorRGB = s;
})(hc ||= {});
var gc;
((e) => {
	let t, n;
	try {
		let e = document.createElement("canvas");
		e.width = 1, e.height = 1;
		let r = e.getContext("2d", { willReadFrequently: !0 });
		r && (t = r, t.globalCompositeOperation = "copy", n = t.createLinearGradient(0, 0, 1, 1));
	} catch {}
	function r(e) {
		if (e.match(/#[\da-f]{3,8}/i)) switch (e.length) {
			case 4: return G = parseInt(e.slice(1, 2).repeat(2), 16), K = parseInt(e.slice(2, 3).repeat(2), 16), q = parseInt(e.slice(3, 4).repeat(2), 16), mc.toColor(G, K, q);
			case 5: return G = parseInt(e.slice(1, 2).repeat(2), 16), K = parseInt(e.slice(2, 3).repeat(2), 16), q = parseInt(e.slice(3, 4).repeat(2), 16), J = parseInt(e.slice(4, 5).repeat(2), 16), mc.toColor(G, K, q, J);
			case 7: return {
				css: e,
				rgba: (parseInt(e.slice(1), 16) << 8 | 255) >>> 0
			};
			case 9: return {
				css: e,
				rgba: parseInt(e.slice(1), 16) >>> 0
			};
		}
		let r = e.match(/rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(,\s*(0|1|\d?\.(\d+))\s*)?\)/);
		if (r) return G = parseInt(r[1]), K = parseInt(r[2]), q = parseInt(r[3]), J = Math.round((r[5] === void 0 ? 1 : parseFloat(r[5])) * 255), mc.toColor(G, K, q, J);
		if (!t || !n || (t.fillStyle = n, t.fillStyle = e, typeof t.fillStyle != "string") || (t.fillRect(0, 0, 1, 1), [G, K, q, J] = t.getImageData(0, 0, 1, 1).data, J !== 255)) throw Error("css.toColor: Unsupported css format");
		return {
			rgba: mc.toRgba(G, K, q, J),
			css: e
		};
	}
	e.toColor = r;
})(gc ||= {});
var _c;
((e) => {
	function t(e) {
		return n(e >> 16 & 255, e >> 8 & 255, e & 255);
	}
	e.relativeLuminance = t;
	function n(e, t, n) {
		let r = e / 255, i = t / 255, a = n / 255, o = r <= .03928 ? r / 12.92 : ((r + .055) / 1.055) ** 2.4, s = i <= .03928 ? i / 12.92 : ((i + .055) / 1.055) ** 2.4, c = a <= .03928 ? a / 12.92 : ((a + .055) / 1.055) ** 2.4;
		return o * .2126 + s * .7152 + c * .0722;
	}
	e.relativeLuminance2 = n;
})(_c ||= {});
var vc;
((e) => {
	function t(e, t) {
		if (J = (t & 255) / 255, J === 1) return t;
		let n = t >> 24 & 255, r = t >> 16 & 255, i = t >> 8 & 255, a = e >> 24 & 255, o = e >> 16 & 255, s = e >> 8 & 255;
		return G = a + Math.round((n - a) * J), K = o + Math.round((r - o) * J), q = s + Math.round((i - s) * J), mc.toRgba(G, K, q);
	}
	e.blend = t;
	function n(e, t, n) {
		let a = _c.relativeLuminance(e >> 8), o = _c.relativeLuminance(t >> 8);
		if (bc(a, o) < n) {
			if (o < a) {
				let o = r(e, t, n), s = bc(a, _c.relativeLuminance(o >> 8));
				if (s < n) {
					let r = i(e, t, n);
					return s > bc(a, _c.relativeLuminance(r >> 8)) ? o : r;
				}
				return o;
			}
			let s = i(e, t, n), c = bc(a, _c.relativeLuminance(s >> 8));
			if (c < n) {
				let i = r(e, t, n);
				return c > bc(a, _c.relativeLuminance(i >> 8)) ? s : i;
			}
			return s;
		}
	}
	e.ensureContrastRatio = n;
	function r(e, t, n) {
		let r = e >> 24 & 255, i = e >> 16 & 255, a = e >> 8 & 255, o = t >> 24 & 255, s = t >> 16 & 255, c = t >> 8 & 255, l = bc(_c.relativeLuminance2(o, s, c), _c.relativeLuminance2(r, i, a));
		for (; l < n && (o > 0 || s > 0 || c > 0);) o -= Math.max(0, Math.ceil(o * .1)), s -= Math.max(0, Math.ceil(s * .1)), c -= Math.max(0, Math.ceil(c * .1)), l = bc(_c.relativeLuminance2(o, s, c), _c.relativeLuminance2(r, i, a));
		return (o << 24 | s << 16 | c << 8 | 255) >>> 0;
	}
	e.reduceLuminance = r;
	function i(e, t, n) {
		let r = e >> 24 & 255, i = e >> 16 & 255, a = e >> 8 & 255, o = t >> 24 & 255, s = t >> 16 & 255, c = t >> 8 & 255, l = bc(_c.relativeLuminance2(o, s, c), _c.relativeLuminance2(r, i, a));
		for (; l < n && (o < 255 || s < 255 || c < 255);) o = Math.min(255, o + Math.ceil((255 - o) * .1)), s = Math.min(255, s + Math.ceil((255 - s) * .1)), c = Math.min(255, c + Math.ceil((255 - c) * .1)), l = bc(_c.relativeLuminance2(o, s, c), _c.relativeLuminance2(r, i, a));
		return (o << 24 | s << 16 | c << 8 | 255) >>> 0;
	}
	e.increaseLuminance = i;
	function a(e) {
		return [
			e >> 24 & 255,
			e >> 16 & 255,
			e >> 8 & 255,
			e & 255
		];
	}
	e.toChannels = a;
})(vc ||= {});
function yc(e) {
	let t = e.toString(16);
	return t.length < 2 ? "0" + t : t;
}
function bc(e, t) {
	return e < t ? (t + .05) / (e + .05) : (e + .05) / (t + .05);
}
function Y(e) {
	if (!e) throw Error("value must not be falsy");
	return e;
}
function xc(e) {
	return 57508 <= e && e <= 57558;
}
function Sc(e) {
	return 57520 <= e && e <= 57527;
}
function Cc(e) {
	return 57344 <= e && e <= 63743;
}
function wc(e) {
	return 9472 <= e && e <= 9631;
}
function Tc(e) {
	return e >= 128512 && e <= 128591 || e >= 127744 && e <= 128511 || e >= 128640 && e <= 128767 || e >= 9728 && e <= 9983 || e >= 9984 && e <= 10175 || e >= 65024 && e <= 65039 || e >= 129280 && e <= 129535 || e >= 127462 && e <= 127487;
}
function Ec(e, t, n, r) {
	return t === 1 && n > Math.ceil(r * 1.5) && e !== void 0 && e > 255 && !Tc(e) && !xc(e) && !Cc(e);
}
function Dc(e) {
	return xc(e) || wc(e);
}
function Oc() {
	return {
		css: {
			canvas: kc(),
			cell: kc()
		},
		device: {
			canvas: kc(),
			cell: kc(),
			char: {
				width: 0,
				height: 0,
				left: 0,
				top: 0
			}
		}
	};
}
function kc() {
	return {
		width: 0,
		height: 0
	};
}
function Ac(e, t, n = 0) {
	return (e - (Math.round(t) * 2 - n)) % (Math.round(t) * 2);
}
var jc = 0, Mc = 0, Nc = !1, Pc = !1, Fc = !1, Ic, Lc = 0, Rc = class {
	constructor(e, t, n, r, i, a) {
		this._terminal = e, this._optionService = t, this._selectionRenderModel = n, this._decorationService = r, this._coreBrowserService = i, this._themeService = a, this.result = {
			fg: 0,
			bg: 0,
			ext: 0
		};
	}
	resolve(e, t, n, r) {
		if (this.result.bg = e.bg, this.result.fg = e.fg, this.result.ext = e.bg & 268435456 ? e.extended.ext : 0, Mc = 0, jc = 0, Pc = !1, Nc = !1, Fc = !1, Ic = this._themeService.colors, Lc = 0, e.getCode() !== 0 && e.extended.underlineStyle === 4) {
			let e = Math.max(1, Math.floor(this._optionService.rawOptions.fontSize * this._coreBrowserService.dpr / 15));
			Lc = t * r % (Math.round(e) * 2);
		}
		if (this._decorationService.forEachDecorationAtCell(t, n, "bottom", (e) => {
			e.backgroundColorRGB && (Mc = e.backgroundColorRGB.rgba >> 8 & 16777215, Pc = !0), e.foregroundColorRGB && (jc = e.foregroundColorRGB.rgba >> 8 & 16777215, Nc = !0);
		}), Fc = this._selectionRenderModel.isCellSelected(this._terminal, t, n), Fc) {
			if (this.result.fg & 67108864 || this.result.bg & 50331648) {
				if (this.result.fg & 67108864) switch (this.result.fg & 50331648) {
					case 16777216:
					case 33554432:
						Mc = this._themeService.colors.ansi[this.result.fg & 255].rgba;
						break;
					case 50331648:
						Mc = (this.result.fg & 16777215) << 8 | 255;
						break;
					default: Mc = this._themeService.colors.foreground.rgba;
				}
				else switch (this.result.bg & 50331648) {
					case 16777216:
					case 33554432:
						Mc = this._themeService.colors.ansi[this.result.bg & 255].rgba;
						break;
					case 50331648: Mc = (this.result.bg & 16777215) << 8 | 255;
				}
				Mc = vc.blend(Mc, (this._coreBrowserService.isFocused ? Ic.selectionBackgroundOpaque : Ic.selectionInactiveBackgroundOpaque).rgba & 4294967040 | 128) >> 8 & 16777215;
			} else Mc = (this._coreBrowserService.isFocused ? Ic.selectionBackgroundOpaque : Ic.selectionInactiveBackgroundOpaque).rgba >> 8 & 16777215;
			if (Pc = !0, Ic.selectionForeground && (jc = Ic.selectionForeground.rgba >> 8 & 16777215, Nc = !0), Dc(e.getCode())) {
				if (this.result.fg & 67108864 && !(this.result.bg & 50331648)) jc = (this._coreBrowserService.isFocused ? Ic.selectionBackgroundOpaque : Ic.selectionInactiveBackgroundOpaque).rgba >> 8 & 16777215;
				else {
					if (this.result.fg & 67108864) switch (this.result.bg & 50331648) {
						case 16777216:
						case 33554432:
							jc = this._themeService.colors.ansi[this.result.bg & 255].rgba;
							break;
						case 50331648: jc = (this.result.bg & 16777215) << 8 | 255;
					}
					else switch (this.result.fg & 50331648) {
						case 16777216:
						case 33554432:
							jc = this._themeService.colors.ansi[this.result.fg & 255].rgba;
							break;
						case 50331648:
							jc = (this.result.fg & 16777215) << 8 | 255;
							break;
						default: jc = this._themeService.colors.foreground.rgba;
					}
					jc = vc.blend(jc, (this._coreBrowserService.isFocused ? Ic.selectionBackgroundOpaque : Ic.selectionInactiveBackgroundOpaque).rgba & 4294967040 | 128) >> 8 & 16777215;
				}
				Nc = !0;
			}
		}
		this._decorationService.forEachDecorationAtCell(t, n, "top", (e) => {
			e.backgroundColorRGB && (Mc = e.backgroundColorRGB.rgba >> 8 & 16777215, Pc = !0), e.foregroundColorRGB && (jc = e.foregroundColorRGB.rgba >> 8 & 16777215, Nc = !0);
		}), Pc && (Mc = Fc ? e.bg & -150994944 | Mc | 50331648 : e.bg & -16777216 | Mc | 50331648), Nc && (jc = e.fg & -83886080 | jc | 50331648), this.result.fg & 67108864 && (Pc && !Nc && (jc = this.result.bg & 50331648 ? this.result.fg & -134217728 | this.result.bg & 67108863 : this.result.fg & -134217728 | Ic.background.rgba >> 8 & 16777215 | 50331648, Nc = !0), !Pc && Nc && (Mc = this.result.fg & 50331648 ? this.result.bg & -67108864 | this.result.fg & 67108863 : this.result.bg & -67108864 | Ic.foreground.rgba >> 8 & 16777215 | 50331648, Pc = !0)), Ic = void 0, this.result.bg = Pc ? Mc : this.result.bg, this.result.fg = Nc ? jc : this.result.fg, this.result.ext &= 536870911, this.result.ext |= Lc << 29 & 3758096384;
	}
}, zc = .5, Bc = cc || lc ? "bottom" : "ideographic", Vc = {
	"▀": [{
		x: 0,
		y: 0,
		w: 8,
		h: 4
	}],
	"▁": [{
		x: 0,
		y: 7,
		w: 8,
		h: 1
	}],
	"▂": [{
		x: 0,
		y: 6,
		w: 8,
		h: 2
	}],
	"▃": [{
		x: 0,
		y: 5,
		w: 8,
		h: 3
	}],
	"▄": [{
		x: 0,
		y: 4,
		w: 8,
		h: 4
	}],
	"▅": [{
		x: 0,
		y: 3,
		w: 8,
		h: 5
	}],
	"▆": [{
		x: 0,
		y: 2,
		w: 8,
		h: 6
	}],
	"▇": [{
		x: 0,
		y: 1,
		w: 8,
		h: 7
	}],
	"█": [{
		x: 0,
		y: 0,
		w: 8,
		h: 8
	}],
	"▉": [{
		x: 0,
		y: 0,
		w: 7,
		h: 8
	}],
	"▊": [{
		x: 0,
		y: 0,
		w: 6,
		h: 8
	}],
	"▋": [{
		x: 0,
		y: 0,
		w: 5,
		h: 8
	}],
	"▌": [{
		x: 0,
		y: 0,
		w: 4,
		h: 8
	}],
	"▍": [{
		x: 0,
		y: 0,
		w: 3,
		h: 8
	}],
	"▎": [{
		x: 0,
		y: 0,
		w: 2,
		h: 8
	}],
	"▏": [{
		x: 0,
		y: 0,
		w: 1,
		h: 8
	}],
	"▐": [{
		x: 4,
		y: 0,
		w: 4,
		h: 8
	}],
	"▔": [{
		x: 0,
		y: 0,
		w: 8,
		h: 1
	}],
	"▕": [{
		x: 7,
		y: 0,
		w: 1,
		h: 8
	}],
	"▖": [{
		x: 0,
		y: 4,
		w: 4,
		h: 4
	}],
	"▗": [{
		x: 4,
		y: 4,
		w: 4,
		h: 4
	}],
	"▘": [{
		x: 0,
		y: 0,
		w: 4,
		h: 4
	}],
	"▙": [{
		x: 0,
		y: 0,
		w: 4,
		h: 8
	}, {
		x: 0,
		y: 4,
		w: 8,
		h: 4
	}],
	"▚": [{
		x: 0,
		y: 0,
		w: 4,
		h: 4
	}, {
		x: 4,
		y: 4,
		w: 4,
		h: 4
	}],
	"▛": [{
		x: 0,
		y: 0,
		w: 4,
		h: 8
	}, {
		x: 4,
		y: 0,
		w: 4,
		h: 4
	}],
	"▜": [{
		x: 0,
		y: 0,
		w: 8,
		h: 4
	}, {
		x: 4,
		y: 0,
		w: 4,
		h: 8
	}],
	"▝": [{
		x: 4,
		y: 0,
		w: 4,
		h: 4
	}],
	"▞": [{
		x: 4,
		y: 0,
		w: 4,
		h: 4
	}, {
		x: 0,
		y: 4,
		w: 4,
		h: 4
	}],
	"▟": [{
		x: 4,
		y: 0,
		w: 4,
		h: 8
	}, {
		x: 0,
		y: 4,
		w: 8,
		h: 4
	}],
	"🭰": [{
		x: 1,
		y: 0,
		w: 1,
		h: 8
	}],
	"🭱": [{
		x: 2,
		y: 0,
		w: 1,
		h: 8
	}],
	"🭲": [{
		x: 3,
		y: 0,
		w: 1,
		h: 8
	}],
	"🭳": [{
		x: 4,
		y: 0,
		w: 1,
		h: 8
	}],
	"🭴": [{
		x: 5,
		y: 0,
		w: 1,
		h: 8
	}],
	"🭵": [{
		x: 6,
		y: 0,
		w: 1,
		h: 8
	}],
	"🭶": [{
		x: 0,
		y: 1,
		w: 8,
		h: 1
	}],
	"🭷": [{
		x: 0,
		y: 2,
		w: 8,
		h: 1
	}],
	"🭸": [{
		x: 0,
		y: 3,
		w: 8,
		h: 1
	}],
	"🭹": [{
		x: 0,
		y: 4,
		w: 8,
		h: 1
	}],
	"🭺": [{
		x: 0,
		y: 5,
		w: 8,
		h: 1
	}],
	"🭻": [{
		x: 0,
		y: 6,
		w: 8,
		h: 1
	}],
	"🭼": [{
		x: 0,
		y: 0,
		w: 1,
		h: 8
	}, {
		x: 0,
		y: 7,
		w: 8,
		h: 1
	}],
	"🭽": [{
		x: 0,
		y: 0,
		w: 1,
		h: 8
	}, {
		x: 0,
		y: 0,
		w: 8,
		h: 1
	}],
	"🭾": [{
		x: 7,
		y: 0,
		w: 1,
		h: 8
	}, {
		x: 0,
		y: 0,
		w: 8,
		h: 1
	}],
	"🭿": [{
		x: 7,
		y: 0,
		w: 1,
		h: 8
	}, {
		x: 0,
		y: 7,
		w: 8,
		h: 1
	}],
	"🮀": [{
		x: 0,
		y: 0,
		w: 8,
		h: 1
	}, {
		x: 0,
		y: 7,
		w: 8,
		h: 1
	}],
	"🮁": [
		{
			x: 0,
			y: 0,
			w: 8,
			h: 1
		},
		{
			x: 0,
			y: 2,
			w: 8,
			h: 1
		},
		{
			x: 0,
			y: 4,
			w: 8,
			h: 1
		},
		{
			x: 0,
			y: 7,
			w: 8,
			h: 1
		}
	],
	"🮂": [{
		x: 0,
		y: 0,
		w: 8,
		h: 2
	}],
	"🮃": [{
		x: 0,
		y: 0,
		w: 8,
		h: 3
	}],
	"🮄": [{
		x: 0,
		y: 0,
		w: 8,
		h: 5
	}],
	"🮅": [{
		x: 0,
		y: 0,
		w: 8,
		h: 6
	}],
	"🮆": [{
		x: 0,
		y: 0,
		w: 8,
		h: 7
	}],
	"🮇": [{
		x: 6,
		y: 0,
		w: 2,
		h: 8
	}],
	"🮈": [{
		x: 5,
		y: 0,
		w: 3,
		h: 8
	}],
	"🮉": [{
		x: 3,
		y: 0,
		w: 5,
		h: 8
	}],
	"🮊": [{
		x: 2,
		y: 0,
		w: 6,
		h: 8
	}],
	"🮋": [{
		x: 1,
		y: 0,
		w: 7,
		h: 8
	}],
	"🮕": [
		{
			x: 0,
			y: 0,
			w: 2,
			h: 2
		},
		{
			x: 4,
			y: 0,
			w: 2,
			h: 2
		},
		{
			x: 2,
			y: 2,
			w: 2,
			h: 2
		},
		{
			x: 6,
			y: 2,
			w: 2,
			h: 2
		},
		{
			x: 0,
			y: 4,
			w: 2,
			h: 2
		},
		{
			x: 4,
			y: 4,
			w: 2,
			h: 2
		},
		{
			x: 2,
			y: 6,
			w: 2,
			h: 2
		},
		{
			x: 6,
			y: 6,
			w: 2,
			h: 2
		}
	],
	"🮖": [
		{
			x: 2,
			y: 0,
			w: 2,
			h: 2
		},
		{
			x: 6,
			y: 0,
			w: 2,
			h: 2
		},
		{
			x: 0,
			y: 2,
			w: 2,
			h: 2
		},
		{
			x: 4,
			y: 2,
			w: 2,
			h: 2
		},
		{
			x: 2,
			y: 4,
			w: 2,
			h: 2
		},
		{
			x: 6,
			y: 4,
			w: 2,
			h: 2
		},
		{
			x: 0,
			y: 6,
			w: 2,
			h: 2
		},
		{
			x: 4,
			y: 6,
			w: 2,
			h: 2
		}
	],
	"🮗": [{
		x: 0,
		y: 2,
		w: 8,
		h: 2
	}, {
		x: 0,
		y: 6,
		w: 8,
		h: 2
	}]
}, Hc = {
	"░": [
		[
			1,
			0,
			0,
			0
		],
		[
			0,
			0,
			0,
			0
		],
		[
			0,
			0,
			1,
			0
		],
		[
			0,
			0,
			0,
			0
		]
	],
	"▒": [
		[1, 0],
		[0, 0],
		[0, 1],
		[0, 0]
	],
	"▓": [
		[0, 1],
		[1, 1],
		[1, 0],
		[1, 1]
	]
}, Uc = {
	"─": { 1: "M0,.5 L1,.5" },
	"━": { 3: "M0,.5 L1,.5" },
	"│": { 1: "M.5,0 L.5,1" },
	"┃": { 3: "M.5,0 L.5,1" },
	"┌": { 1: "M0.5,1 L.5,.5 L1,.5" },
	"┏": { 3: "M0.5,1 L.5,.5 L1,.5" },
	"┐": { 1: "M0,.5 L.5,.5 L.5,1" },
	"┓": { 3: "M0,.5 L.5,.5 L.5,1" },
	"└": { 1: "M.5,0 L.5,.5 L1,.5" },
	"┗": { 3: "M.5,0 L.5,.5 L1,.5" },
	"┘": { 1: "M.5,0 L.5,.5 L0,.5" },
	"┛": { 3: "M.5,0 L.5,.5 L0,.5" },
	"├": { 1: "M.5,0 L.5,1 M.5,.5 L1,.5" },
	"┣": { 3: "M.5,0 L.5,1 M.5,.5 L1,.5" },
	"┤": { 1: "M.5,0 L.5,1 M.5,.5 L0,.5" },
	"┫": { 3: "M.5,0 L.5,1 M.5,.5 L0,.5" },
	"┬": { 1: "M0,.5 L1,.5 M.5,.5 L.5,1" },
	"┳": { 3: "M0,.5 L1,.5 M.5,.5 L.5,1" },
	"┴": { 1: "M0,.5 L1,.5 M.5,.5 L.5,0" },
	"┻": { 3: "M0,.5 L1,.5 M.5,.5 L.5,0" },
	"┼": { 1: "M0,.5 L1,.5 M.5,0 L.5,1" },
	"╋": { 3: "M0,.5 L1,.5 M.5,0 L.5,1" },
	"╴": { 1: "M.5,.5 L0,.5" },
	"╸": { 3: "M.5,.5 L0,.5" },
	"╵": { 1: "M.5,.5 L.5,0" },
	"╹": { 3: "M.5,.5 L.5,0" },
	"╶": { 1: "M.5,.5 L1,.5" },
	"╺": { 3: "M.5,.5 L1,.5" },
	"╷": { 1: "M.5,.5 L.5,1" },
	"╻": { 3: "M.5,.5 L.5,1" },
	"═": { 1: (e, t) => `M0,${.5 - t} L1,${.5 - t} M0,${.5 + t} L1,${.5 + t}` },
	"║": { 1: (e, t) => `M${.5 - e},0 L${.5 - e},1 M${.5 + e},0 L${.5 + e},1` },
	"╒": { 1: (e, t) => `M.5,1 L.5,${.5 - t} L1,${.5 - t} M.5,${.5 + t} L1,${.5 + t}` },
	"╓": { 1: (e, t) => `M${.5 - e},1 L${.5 - e},.5 L1,.5 M${.5 + e},.5 L${.5 + e},1` },
	"╔": { 1: (e, t) => `M1,${.5 - t} L${.5 - e},${.5 - t} L${.5 - e},1 M1,${.5 + t} L${.5 + e},${.5 + t} L${.5 + e},1` },
	"╕": { 1: (e, t) => `M0,${.5 - t} L.5,${.5 - t} L.5,1 M0,${.5 + t} L.5,${.5 + t}` },
	"╖": { 1: (e, t) => `M${.5 + e},1 L${.5 + e},.5 L0,.5 M${.5 - e},.5 L${.5 - e},1` },
	"╗": { 1: (e, t) => `M0,${.5 + t} L${.5 - e},${.5 + t} L${.5 - e},1 M0,${.5 - t} L${.5 + e},${.5 - t} L${.5 + e},1` },
	"╘": { 1: (e, t) => `M.5,0 L.5,${.5 + t} L1,${.5 + t} M.5,${.5 - t} L1,${.5 - t}` },
	"╙": { 1: (e, t) => `M1,.5 L${.5 - e},.5 L${.5 - e},0 M${.5 + e},.5 L${.5 + e},0` },
	"╚": { 1: (e, t) => `M1,${.5 - t} L${.5 + e},${.5 - t} L${.5 + e},0 M1,${.5 + t} L${.5 - e},${.5 + t} L${.5 - e},0` },
	"╛": { 1: (e, t) => `M0,${.5 + t} L.5,${.5 + t} L.5,0 M0,${.5 - t} L.5,${.5 - t}` },
	"╜": { 1: (e, t) => `M0,.5 L${.5 + e},.5 L${.5 + e},0 M${.5 - e},.5 L${.5 - e},0` },
	"╝": { 1: (e, t) => `M0,${.5 - t} L${.5 - e},${.5 - t} L${.5 - e},0 M0,${.5 + t} L${.5 + e},${.5 + t} L${.5 + e},0` },
	"╞": { 1: (e, t) => `M.5,0 L.5,1 M.5,${.5 - t} L1,${.5 - t} M.5,${.5 + t} L1,${.5 + t}` },
	"╟": { 1: (e, t) => `M${.5 - e},0 L${.5 - e},1 M${.5 + e},0 L${.5 + e},1 M${.5 + e},.5 L1,.5` },
	"╠": { 1: (e, t) => `M${.5 - e},0 L${.5 - e},1 M1,${.5 + t} L${.5 + e},${.5 + t} L${.5 + e},1 M1,${.5 - t} L${.5 + e},${.5 - t} L${.5 + e},0` },
	"╡": { 1: (e, t) => `M.5,0 L.5,1 M0,${.5 - t} L.5,${.5 - t} M0,${.5 + t} L.5,${.5 + t}` },
	"╢": { 1: (e, t) => `M0,.5 L${.5 - e},.5 M${.5 - e},0 L${.5 - e},1 M${.5 + e},0 L${.5 + e},1` },
	"╣": { 1: (e, t) => `M${.5 + e},0 L${.5 + e},1 M0,${.5 + t} L${.5 - e},${.5 + t} L${.5 - e},1 M0,${.5 - t} L${.5 - e},${.5 - t} L${.5 - e},0` },
	"╤": { 1: (e, t) => `M0,${.5 - t} L1,${.5 - t} M0,${.5 + t} L1,${.5 + t} M.5,${.5 + t} L.5,1` },
	"╥": { 1: (e, t) => `M0,.5 L1,.5 M${.5 - e},.5 L${.5 - e},1 M${.5 + e},.5 L${.5 + e},1` },
	"╦": { 1: (e, t) => `M0,${.5 - t} L1,${.5 - t} M0,${.5 + t} L${.5 - e},${.5 + t} L${.5 - e},1 M1,${.5 + t} L${.5 + e},${.5 + t} L${.5 + e},1` },
	"╧": { 1: (e, t) => `M.5,0 L.5,${.5 - t} M0,${.5 - t} L1,${.5 - t} M0,${.5 + t} L1,${.5 + t}` },
	"╨": { 1: (e, t) => `M0,.5 L1,.5 M${.5 - e},.5 L${.5 - e},0 M${.5 + e},.5 L${.5 + e},0` },
	"╩": { 1: (e, t) => `M0,${.5 + t} L1,${.5 + t} M0,${.5 - t} L${.5 - e},${.5 - t} L${.5 - e},0 M1,${.5 - t} L${.5 + e},${.5 - t} L${.5 + e},0` },
	"╪": { 1: (e, t) => `M.5,0 L.5,1 M0,${.5 - t} L1,${.5 - t} M0,${.5 + t} L1,${.5 + t}` },
	"╫": { 1: (e, t) => `M0,.5 L1,.5 M${.5 - e},0 L${.5 - e},1 M${.5 + e},0 L${.5 + e},1` },
	"╬": { 1: (e, t) => `M0,${.5 + t} L${.5 - e},${.5 + t} L${.5 - e},1 M1,${.5 + t} L${.5 + e},${.5 + t} L${.5 + e},1 M0,${.5 - t} L${.5 - e},${.5 - t} L${.5 - e},0 M1,${.5 - t} L${.5 + e},${.5 - t} L${.5 + e},0` },
	"╱": { 1: "M1,0 L0,1" },
	"╲": { 1: "M0,0 L1,1" },
	"╳": { 1: "M1,0 L0,1 M0,0 L1,1" },
	"╼": {
		1: "M.5,.5 L0,.5",
		3: "M.5,.5 L1,.5"
	},
	"╽": {
		1: "M.5,.5 L.5,0",
		3: "M.5,.5 L.5,1"
	},
	"╾": {
		1: "M.5,.5 L1,.5",
		3: "M.5,.5 L0,.5"
	},
	"╿": {
		1: "M.5,.5 L.5,1",
		3: "M.5,.5 L.5,0"
	},
	"┍": {
		1: "M.5,.5 L.5,1",
		3: "M.5,.5 L1,.5"
	},
	"┎": {
		1: "M.5,.5 L1,.5",
		3: "M.5,.5 L.5,1"
	},
	"┑": {
		1: "M.5,.5 L.5,1",
		3: "M.5,.5 L0,.5"
	},
	"┒": {
		1: "M.5,.5 L0,.5",
		3: "M.5,.5 L.5,1"
	},
	"┕": {
		1: "M.5,.5 L.5,0",
		3: "M.5,.5 L1,.5"
	},
	"┖": {
		1: "M.5,.5 L1,.5",
		3: "M.5,.5 L.5,0"
	},
	"┙": {
		1: "M.5,.5 L.5,0",
		3: "M.5,.5 L0,.5"
	},
	"┚": {
		1: "M.5,.5 L0,.5",
		3: "M.5,.5 L.5,0"
	},
	"┝": {
		1: "M.5,0 L.5,1",
		3: "M.5,.5 L1,.5"
	},
	"┞": {
		1: "M0.5,1 L.5,.5 L1,.5",
		3: "M.5,.5 L.5,0"
	},
	"┟": {
		1: "M.5,0 L.5,.5 L1,.5",
		3: "M.5,.5 L.5,1"
	},
	"┠": {
		1: "M.5,.5 L1,.5",
		3: "M.5,0 L.5,1"
	},
	"┡": {
		1: "M.5,.5 L.5,1",
		3: "M.5,0 L.5,.5 L1,.5"
	},
	"┢": {
		1: "M.5,.5 L.5,0",
		3: "M0.5,1 L.5,.5 L1,.5"
	},
	"┥": {
		1: "M.5,0 L.5,1",
		3: "M.5,.5 L0,.5"
	},
	"┦": {
		1: "M0,.5 L.5,.5 L.5,1",
		3: "M.5,.5 L.5,0"
	},
	"┧": {
		1: "M.5,0 L.5,.5 L0,.5",
		3: "M.5,.5 L.5,1"
	},
	"┨": {
		1: "M.5,.5 L0,.5",
		3: "M.5,0 L.5,1"
	},
	"┩": {
		1: "M.5,.5 L.5,1",
		3: "M.5,0 L.5,.5 L0,.5"
	},
	"┪": {
		1: "M.5,.5 L.5,0",
		3: "M0,.5 L.5,.5 L.5,1"
	},
	"┭": {
		1: "M0.5,1 L.5,.5 L1,.5",
		3: "M.5,.5 L0,.5"
	},
	"┮": {
		1: "M0,.5 L.5,.5 L.5,1",
		3: "M.5,.5 L1,.5"
	},
	"┯": {
		1: "M.5,.5 L.5,1",
		3: "M0,.5 L1,.5"
	},
	"┰": {
		1: "M0,.5 L1,.5",
		3: "M.5,.5 L.5,1"
	},
	"┱": {
		1: "M.5,.5 L1,.5",
		3: "M0,.5 L.5,.5 L.5,1"
	},
	"┲": {
		1: "M.5,.5 L0,.5",
		3: "M0.5,1 L.5,.5 L1,.5"
	},
	"┵": {
		1: "M.5,0 L.5,.5 L1,.5",
		3: "M.5,.5 L0,.5"
	},
	"┶": {
		1: "M.5,0 L.5,.5 L0,.5",
		3: "M.5,.5 L1,.5"
	},
	"┷": {
		1: "M.5,.5 L.5,0",
		3: "M0,.5 L1,.5"
	},
	"┸": {
		1: "M0,.5 L1,.5",
		3: "M.5,.5 L.5,0"
	},
	"┹": {
		1: "M.5,.5 L1,.5",
		3: "M.5,0 L.5,.5 L0,.5"
	},
	"┺": {
		1: "M.5,.5 L0,.5",
		3: "M.5,0 L.5,.5 L1,.5"
	},
	"┽": {
		1: "M.5,0 L.5,1 M.5,.5 L1,.5",
		3: "M.5,.5 L0,.5"
	},
	"┾": {
		1: "M.5,0 L.5,1 M.5,.5 L0,.5",
		3: "M.5,.5 L1,.5"
	},
	"┿": {
		1: "M.5,0 L.5,1",
		3: "M0,.5 L1,.5"
	},
	"╀": {
		1: "M0,.5 L1,.5 M.5,.5 L.5,1",
		3: "M.5,.5 L.5,0"
	},
	"╁": {
		1: "M.5,.5 L.5,0 M0,.5 L1,.5",
		3: "M.5,.5 L.5,1"
	},
	"╂": {
		1: "M0,.5 L1,.5",
		3: "M.5,0 L.5,1"
	},
	"╃": {
		1: "M0.5,1 L.5,.5 L1,.5",
		3: "M.5,0 L.5,.5 L0,.5"
	},
	"╄": {
		1: "M0,.5 L.5,.5 L.5,1",
		3: "M.5,0 L.5,.5 L1,.5"
	},
	"╅": {
		1: "M.5,0 L.5,.5 L1,.5",
		3: "M0,.5 L.5,.5 L.5,1"
	},
	"╆": {
		1: "M.5,0 L.5,.5 L0,.5",
		3: "M0.5,1 L.5,.5 L1,.5"
	},
	"╇": {
		1: "M.5,.5 L.5,1",
		3: "M.5,.5 L.5,0 M0,.5 L1,.5"
	},
	"╈": {
		1: "M.5,.5 L.5,0",
		3: "M0,.5 L1,.5 M.5,.5 L.5,1"
	},
	"╉": {
		1: "M.5,.5 L1,.5",
		3: "M.5,0 L.5,1 M.5,.5 L0,.5"
	},
	"╊": {
		1: "M.5,.5 L0,.5",
		3: "M.5,0 L.5,1 M.5,.5 L1,.5"
	},
	"╌": { 1: "M.1,.5 L.4,.5 M.6,.5 L.9,.5" },
	"╍": { 3: "M.1,.5 L.4,.5 M.6,.5 L.9,.5" },
	"┄": { 1: "M.0667,.5 L.2667,.5 M.4,.5 L.6,.5 M.7333,.5 L.9333,.5" },
	"┅": { 3: "M.0667,.5 L.2667,.5 M.4,.5 L.6,.5 M.7333,.5 L.9333,.5" },
	"┈": { 1: "M.05,.5 L.2,.5 M.3,.5 L.45,.5 M.55,.5 L.7,.5 M.8,.5 L.95,.5" },
	"┉": { 3: "M.05,.5 L.2,.5 M.3,.5 L.45,.5 M.55,.5 L.7,.5 M.8,.5 L.95,.5" },
	"╎": { 1: "M.5,.1 L.5,.4 M.5,.6 L.5,.9" },
	"╏": { 3: "M.5,.1 L.5,.4 M.5,.6 L.5,.9" },
	"┆": { 1: "M.5,.0667 L.5,.2667 M.5,.4 L.5,.6 M.5,.7333 L.5,.9333" },
	"┇": { 3: "M.5,.0667 L.5,.2667 M.5,.4 L.5,.6 M.5,.7333 L.5,.9333" },
	"┊": { 1: "M.5,.05 L.5,.2 M.5,.3 L.5,.45 L.5,.55 M.5,.7 L.5,.95" },
	"┋": { 3: "M.5,.05 L.5,.2 M.5,.3 L.5,.45 L.5,.55 M.5,.7 L.5,.95" },
	"╭": { 1: (e, t) => `M.5,1 L.5,${.5 + t / .15 * .5} C.5,${.5 + t / .15 * .5},.5,.5,1,.5` },
	"╮": { 1: (e, t) => `M.5,1 L.5,${.5 + t / .15 * .5} C.5,${.5 + t / .15 * .5},.5,.5,0,.5` },
	"╯": { 1: (e, t) => `M.5,0 L.5,${.5 - t / .15 * .5} C.5,${.5 - t / .15 * .5},.5,.5,0,.5` },
	"╰": { 1: (e, t) => `M.5,0 L.5,${.5 - t / .15 * .5} C.5,${.5 - t / .15 * .5},.5,.5,1,.5` }
}, Wc = {
	"": {
		d: "M.3,1 L.03,1 L.03,.88 C.03,.82,.06,.78,.11,.73 C.15,.7,.2,.68,.28,.65 L.43,.6 C.49,.58,.53,.56,.56,.53 C.59,.5,.6,.47,.6,.43 L.6,.27 L.4,.27 L.69,.1 L.98,.27 L.78,.27 L.78,.46 C.78,.52,.76,.56,.72,.61 C.68,.66,.63,.67,.56,.7 L.48,.72 C.42,.74,.38,.76,.35,.78 C.32,.8,.31,.84,.31,.88 L.31,1 M.3,.5 L.03,.59 L.03,.09 L.3,.09 L.3,.655",
		type: 0
	},
	"": {
		d: "M.7,.4 L.7,.47 L.2,.47 L.2,.03 L.355,.03 L.355,.4 L.705,.4 M.7,.5 L.86,.5 L.86,.95 L.69,.95 L.44,.66 L.46,.86 L.46,.95 L.3,.95 L.3,.49 L.46,.49 L.71,.78 L.69,.565 L.69,.5",
		type: 0
	},
	"": {
		d: "M.25,.94 C.16,.94,.11,.92,.11,.87 L.11,.53 C.11,.48,.15,.455,.23,.45 L.23,.3 C.23,.25,.26,.22,.31,.19 C.36,.16,.43,.15,.51,.15 C.59,.15,.66,.16,.71,.19 C.77,.22,.79,.26,.79,.3 L.79,.45 C.87,.45,.91,.48,.91,.53 L.91,.87 C.91,.92,.86,.94,.77,.94 L.24,.94 M.53,.2 C.49,.2,.45,.21,.42,.23 C.39,.25,.38,.27,.38,.3 L.38,.45 L.68,.45 L.68,.3 C.68,.27,.67,.25,.64,.23 C.61,.21,.58,.2,.53,.2 M.58,.82 L.58,.66 C.63,.65,.65,.63,.65,.6 C.65,.58,.64,.57,.61,.56 C.58,.55,.56,.54,.52,.54 C.48,.54,.46,.55,.43,.56 C.4,.57,.39,.59,.39,.6 C.39,.63,.41,.64,.46,.66 L.46,.82 L.57,.82",
		type: 0
	},
	"": {
		d: "M0,0 L1,.5 L0,1",
		type: 0,
		rightPadding: 2
	},
	"": {
		d: "M-1,-.5 L1,.5 L-1,1.5",
		type: 1,
		leftPadding: 1,
		rightPadding: 1
	},
	"": {
		d: "M1,0 L0,.5 L1,1",
		type: 0,
		leftPadding: 2
	},
	"": {
		d: "M2,-.5 L0,.5 L2,1.5",
		type: 1,
		leftPadding: 1,
		rightPadding: 1
	},
	"": {
		d: "M0,0 L0,1 C0.552,1,1,0.776,1,.5 C1,0.224,0.552,0,0,0",
		type: 0,
		rightPadding: 1
	},
	"": {
		d: "M.2,1 C.422,1,.8,.826,.78,.5 C.8,.174,0.422,0,.2,0",
		type: 1,
		rightPadding: 1
	},
	"": {
		d: "M1,0 L1,1 C0.448,1,0,0.776,0,.5 C0,0.224,0.448,0,1,0",
		type: 0,
		leftPadding: 1
	},
	"": {
		d: "M.8,1 C0.578,1,0.2,.826,.22,.5 C0.2,0.174,0.578,0,0.8,0",
		type: 1,
		leftPadding: 1
	},
	"": {
		d: "M-.5,-.5 L1.5,1.5 L-.5,1.5",
		type: 0
	},
	"": {
		d: "M-.5,-.5 L1.5,1.5",
		type: 1,
		leftPadding: 1,
		rightPadding: 1
	},
	"": {
		d: "M1.5,-.5 L-.5,1.5 L1.5,1.5",
		type: 0
	},
	"": {
		d: "M1.5,-.5 L-.5,1.5 L-.5,-.5",
		type: 0
	},
	"": {
		d: "M1.5,-.5 L-.5,1.5",
		type: 1,
		leftPadding: 1,
		rightPadding: 1
	},
	"": {
		d: "M-.5,-.5 L1.5,1.5 L1.5,-.5",
		type: 0
	}
};
Wc[""] = Wc[""], Wc[""] = Wc[""];
function Gc(e, t, n, r, i, a, o, s) {
	let c = Vc[t];
	if (c) return Kc(e, c, n, r, i, a), !0;
	let l = Hc[t];
	if (l) return Jc(e, l, n, r, i, a), !0;
	let u = Uc[t];
	if (u) return Yc(e, u, n, r, i, a, s), !0;
	let d = Wc[t];
	return d ? (Xc(e, d, n, r, i, a, o, s), !0) : !1;
}
function Kc(e, t, n, r, i, a) {
	for (let o = 0; o < t.length; o++) {
		let s = t[o], c = i / 8, l = a / 8;
		e.fillRect(n + s.x * c, r + s.y * l, s.w * c, s.h * l);
	}
}
var qc = /* @__PURE__ */ new Map();
function Jc(e, t, n, r, i, a) {
	let o = qc.get(t);
	o || (o = /* @__PURE__ */ new Map(), qc.set(t, o));
	let s = e.fillStyle;
	if (typeof s != "string") throw Error(`Unexpected fillStyle type "${s}"`);
	let c = o.get(s);
	if (!c) {
		let n = t[0].length, r = t.length, i = e.canvas.ownerDocument.createElement("canvas");
		i.width = n, i.height = r;
		let a = Y(i.getContext("2d")), l = new ImageData(n, r), u, d, f, p;
		if (s.startsWith("#")) u = parseInt(s.slice(1, 3), 16), d = parseInt(s.slice(3, 5), 16), f = parseInt(s.slice(5, 7), 16), p = s.length > 7 && parseInt(s.slice(7, 9), 16) || 1;
		else if (s.startsWith("rgba")) [u, d, f, p] = s.substring(5, s.length - 1).split(",").map((e) => parseFloat(e));
		else throw Error(`Unexpected fillStyle color format "${s}" when drawing pattern glyph`);
		for (let e = 0; e < r; e++) for (let r = 0; r < n; r++) l.data[(e * n + r) * 4] = u, l.data[(e * n + r) * 4 + 1] = d, l.data[(e * n + r) * 4 + 2] = f, l.data[(e * n + r) * 4 + 3] = t[e][r] * (p * 255);
		a.putImageData(l, 0, 0), c = Y(e.createPattern(i, null)), o.set(s, c);
	}
	e.fillStyle = c, e.fillRect(n, r, i, a);
}
function Yc(e, t, n, r, i, a, o) {
	e.strokeStyle = e.fillStyle;
	for (let [s, c] of Object.entries(t)) {
		e.beginPath(), e.lineWidth = o * Number.parseInt(s);
		let t;
		t = typeof c == "function" ? c(.15, .15 / a * i) : c;
		for (let s of t.split(" ")) {
			let t = s[0], c = Qc[t];
			if (!c) {
				console.error(`Could not find drawing instructions for "${t}"`);
				continue;
			}
			let l = s.substring(1).split(",");
			!l[0] || !l[1] || c(e, $c(l, i, a, n, r, !0, o));
		}
		e.stroke(), e.closePath();
	}
}
function Xc(e, t, n, r, i, a, o, s) {
	let c = new Path2D();
	c.rect(n, r, i, a), e.clip(c), e.beginPath();
	let l = o / 12;
	e.lineWidth = s * l;
	for (let o of t.d.split(" ")) {
		let c = o[0], u = Qc[c];
		if (!u) {
			console.error(`Could not find drawing instructions for "${c}"`);
			continue;
		}
		let d = o.substring(1).split(",");
		!d[0] || !d[1] || u(e, $c(d, i, a, n, r, !1, s, (t.leftPadding ?? 0) * (l / 2), (t.rightPadding ?? 0) * (l / 2)));
	}
	t.type === 1 ? (e.strokeStyle = e.fillStyle, e.stroke()) : e.fill(), e.closePath();
}
function Zc(e, t, n = 0) {
	return Math.max(Math.min(e, t), n);
}
var Qc = {
	C: (e, t) => e.bezierCurveTo(t[0], t[1], t[2], t[3], t[4], t[5]),
	L: (e, t) => e.lineTo(t[0], t[1]),
	M: (e, t) => e.moveTo(t[0], t[1])
};
function $c(e, t, n, r, i, a, o, s = 0, c = 0) {
	let l = e.map((e) => parseFloat(e) || parseInt(e));
	if (l.length < 2) throw Error("Too few arguments for instruction");
	for (let e = 0; e < l.length; e += 2) l[e] *= t - s * o - c * o, a && l[e] !== 0 && (l[e] = Zc(Math.round(l[e] + .5) - .5, t, 0)), l[e] += r + s * o;
	for (let e = 1; e < l.length; e += 2) l[e] *= n, a && l[e] !== 0 && (l[e] = Zc(Math.round(l[e] + .5) - .5, n, 0)), l[e] += i;
	return l;
}
var el = class {
	constructor() {
		this._data = {};
	}
	set(e, t, n) {
		this._data[e] || (this._data[e] = {}), this._data[e][t] = n;
	}
	get(e, t) {
		return this._data[e] ? this._data[e][t] : void 0;
	}
	clear() {
		this._data = {};
	}
}, tl = class {
	constructor() {
		this._data = new el();
	}
	set(e, t, n, r, i) {
		this._data.get(e, t) || this._data.set(e, t, new el()), this._data.get(e, t).set(n, r, i);
	}
	get(e, t, n, r) {
		return this._data.get(e, t)?.get(n, r);
	}
	clear() {
		this._data.clear();
	}
}, nl = class {
	constructor() {
		this._tasks = [], this._i = 0;
	}
	enqueue(e) {
		this._tasks.push(e), this._start();
	}
	flush() {
		for (; this._i < this._tasks.length;) this._tasks[this._i]() || this._i++;
		this.clear();
	}
	clear() {
		this._idleCallback &&= (this._cancelCallback(this._idleCallback), void 0), this._i = 0, this._tasks.length = 0;
	}
	_start() {
		this._idleCallback ||= this._requestCallback(this._process.bind(this));
	}
	_process(e) {
		this._idleCallback = void 0;
		let t = 0, n = 0, r = e.timeRemaining(), i = 0;
		for (; this._i < this._tasks.length;) {
			if (t = performance.now(), this._tasks[this._i]() || this._i++, t = Math.max(1, performance.now() - t), n = Math.max(t, n), i = e.timeRemaining(), n * 1.5 > i) {
				r - t < -20 && console.warn(`task queue exceeded allotted deadline by ${Math.abs(Math.round(r - t))}ms`), this._start();
				return;
			}
			r = i;
		}
		this.clear();
	}
}, rl = class extends nl {
	_requestCallback(e) {
		return setTimeout(() => e(this._createDeadline(16)));
	}
	_cancelCallback(e) {
		clearTimeout(e);
	}
	_createDeadline(e) {
		let t = performance.now() + e;
		return { timeRemaining: () => Math.max(0, t - performance.now()) };
	}
}, il = class extends nl {
	_requestCallback(e) {
		return requestIdleCallback(e);
	}
	_cancelCallback(e) {
		cancelIdleCallback(e);
	}
}, al = !ac && "requestIdleCallback" in window ? il : rl, ol = class e {
	constructor() {
		this.fg = 0, this.bg = 0, this.extended = new sl();
	}
	static toColorRGB(e) {
		return [
			e >>> 16 & 255,
			e >>> 8 & 255,
			e & 255
		];
	}
	static fromColorRGB(e) {
		return (e[0] & 255) << 16 | (e[1] & 255) << 8 | e[2] & 255;
	}
	clone() {
		let t = new e();
		return t.fg = this.fg, t.bg = this.bg, t.extended = this.extended.clone(), t;
	}
	isInverse() {
		return this.fg & 67108864;
	}
	isBold() {
		return this.fg & 134217728;
	}
	isUnderline() {
		return this.hasExtendedAttrs() && this.extended.underlineStyle !== 0 ? 1 : this.fg & 268435456;
	}
	isBlink() {
		return this.fg & 536870912;
	}
	isInvisible() {
		return this.fg & 1073741824;
	}
	isItalic() {
		return this.bg & 67108864;
	}
	isDim() {
		return this.bg & 134217728;
	}
	isStrikethrough() {
		return this.fg & 2147483648;
	}
	isProtected() {
		return this.bg & 536870912;
	}
	isOverline() {
		return this.bg & 1073741824;
	}
	getFgColorMode() {
		return this.fg & 50331648;
	}
	getBgColorMode() {
		return this.bg & 50331648;
	}
	isFgRGB() {
		return (this.fg & 50331648) == 50331648;
	}
	isBgRGB() {
		return (this.bg & 50331648) == 50331648;
	}
	isFgPalette() {
		return (this.fg & 50331648) == 16777216 || (this.fg & 50331648) == 33554432;
	}
	isBgPalette() {
		return (this.bg & 50331648) == 16777216 || (this.bg & 50331648) == 33554432;
	}
	isFgDefault() {
		return !(this.fg & 50331648);
	}
	isBgDefault() {
		return !(this.bg & 50331648);
	}
	isAttributeDefault() {
		return this.fg === 0 && this.bg === 0;
	}
	getFgColor() {
		switch (this.fg & 50331648) {
			case 16777216:
			case 33554432: return this.fg & 255;
			case 50331648: return this.fg & 16777215;
			default: return -1;
		}
	}
	getBgColor() {
		switch (this.bg & 50331648) {
			case 16777216:
			case 33554432: return this.bg & 255;
			case 50331648: return this.bg & 16777215;
			default: return -1;
		}
	}
	hasExtendedAttrs() {
		return this.bg & 268435456;
	}
	updateExtended() {
		this.extended.isEmpty() ? this.bg &= -268435457 : this.bg |= 268435456;
	}
	getUnderlineColor() {
		if (this.bg & 268435456 && ~this.extended.underlineColor) switch (this.extended.underlineColor & 50331648) {
			case 16777216:
			case 33554432: return this.extended.underlineColor & 255;
			case 50331648: return this.extended.underlineColor & 16777215;
			default: return this.getFgColor();
		}
		return this.getFgColor();
	}
	getUnderlineColorMode() {
		return this.bg & 268435456 && ~this.extended.underlineColor ? this.extended.underlineColor & 50331648 : this.getFgColorMode();
	}
	isUnderlineColorRGB() {
		return this.bg & 268435456 && ~this.extended.underlineColor ? (this.extended.underlineColor & 50331648) == 50331648 : this.isFgRGB();
	}
	isUnderlineColorPalette() {
		return this.bg & 268435456 && ~this.extended.underlineColor ? (this.extended.underlineColor & 50331648) == 16777216 || (this.extended.underlineColor & 50331648) == 33554432 : this.isFgPalette();
	}
	isUnderlineColorDefault() {
		return this.bg & 268435456 && ~this.extended.underlineColor ? !(this.extended.underlineColor & 50331648) : this.isFgDefault();
	}
	getUnderlineStyle() {
		return this.fg & 268435456 ? this.bg & 268435456 ? this.extended.underlineStyle : 1 : 0;
	}
	getUnderlineVariantOffset() {
		return this.extended.underlineVariantOffset;
	}
}, sl = class e {
	constructor(e = 0, t = 0) {
		this._ext = 0, this._urlId = 0, this._ext = e, this._urlId = t;
	}
	get ext() {
		return this._urlId ? this._ext & -469762049 | this.underlineStyle << 26 : this._ext;
	}
	set ext(e) {
		this._ext = e;
	}
	get underlineStyle() {
		return this._urlId ? 5 : (this._ext & 469762048) >> 26;
	}
	set underlineStyle(e) {
		this._ext &= -469762049, this._ext |= e << 26 & 469762048;
	}
	get underlineColor() {
		return this._ext & 67108863;
	}
	set underlineColor(e) {
		this._ext &= -67108864, this._ext |= e & 67108863;
	}
	get urlId() {
		return this._urlId;
	}
	set urlId(e) {
		this._urlId = e;
	}
	get underlineVariantOffset() {
		let e = (this._ext & 3758096384) >> 29;
		return e < 0 ? e ^ 4294967288 : e;
	}
	set underlineVariantOffset(e) {
		this._ext &= 536870911, this._ext |= e << 29 & 3758096384;
	}
	clone() {
		return new e(this._ext, this._urlId);
	}
	isEmpty() {
		return this.underlineStyle === 0 && this._urlId === 0;
	}
}, cl = class e {
	constructor(t) {
		this.element = t, this.next = e.Undefined, this.prev = e.Undefined;
	}
};
cl.Undefined = new cl(void 0);
var ll = globalThis.performance && typeof globalThis.performance.now == "function", ul = class e {
	static create(t) {
		return new e(t);
	}
	constructor(e) {
		this._now = ll && e === !1 ? Date.now : globalThis.performance.now.bind(globalThis.performance), this._startTime = this._now(), this._stopTime = -1;
	}
	stop() {
		this._stopTime = this._now();
	}
	reset() {
		this._startTime = this._now(), this._stopTime = -1;
	}
	elapsed() {
		return this._stopTime === -1 ? this._now() - this._startTime : this._stopTime - this._startTime;
	}
}, dl;
((e) => {
	e.None = () => rc.None;
	function t(e, t) {
		return d(e, () => {}, 0, void 0, !0, void 0, t);
	}
	e.defer = t;
	function n(e) {
		return (t, n = null, r) => {
			let i = !1, a;
			return a = e((e) => {
				if (!i) return a ? a.dispose() : i = !0, t.call(n, e);
			}, null, r), i && a.dispose(), a;
		};
	}
	e.once = n;
	function r(e, t, n) {
		return l((n, r = null, i) => e((e) => n.call(r, t(e)), null, i), n);
	}
	e.map = r;
	function i(e, t, n) {
		return l((n, r = null, i) => e((e) => {
			t(e), n.call(r, e);
		}, null, i), n);
	}
	e.forEach = i;
	function a(e, t, n) {
		return l((n, r = null, i) => e((e) => t(e) && n.call(r, e), null, i), n);
	}
	e.filter = a;
	function o(e) {
		return e;
	}
	e.signal = o;
	function s(...e) {
		return (t, n = null, r) => u($s(...e.map((e) => e((e) => t.call(n, e)))), r);
	}
	e.any = s;
	function c(e, t, n, i) {
		let a = n;
		return r(e, (e) => (a = t(a, e), a), i);
	}
	e.reduce = c;
	function l(e, t) {
		let n, r = new X({
			onWillAddFirstListener() {
				n = e(r.fire, r);
			},
			onDidRemoveLastListener() {
				n?.dispose();
			}
		});
		return t?.add(r), r.event;
	}
	function u(e, t) {
		return t instanceof Array ? t.push(e) : t && t.add(e), e;
	}
	function d(e, t, n = 100, r = !1, i = !1, a, o) {
		let s, c, l, u = 0, d, f = new X({
			leakWarningThreshold: a,
			onWillAddFirstListener() {
				s = e((e) => {
					u++, c = t(c, e), r && !l && (f.fire(c), c = void 0), d = () => {
						let e = c;
						c = void 0, l = void 0, (!r || u > 1) && f.fire(e), u = 0;
					}, typeof n == "number" ? (clearTimeout(l), l = setTimeout(d, n)) : l === void 0 && (l = 0, queueMicrotask(d));
				});
			},
			onWillRemoveListener() {
				i && u > 0 && d?.();
			},
			onDidRemoveLastListener() {
				d = void 0, s.dispose();
			}
		});
		return o?.add(f), f.event;
	}
	e.debounce = d;
	function f(t, n = 0, r) {
		return e.debounce(t, (e, t) => e ? (e.push(t), e) : [t], n, void 0, !0, void 0, r);
	}
	e.accumulate = f;
	function p(e, t = (e, t) => e === t, n) {
		let r = !0, i;
		return a(e, (e) => {
			let n = r || !t(e, i);
			return r = !1, i = e, n;
		}, n);
	}
	e.latch = p;
	function m(t, n, r) {
		return [e.filter(t, n, r), e.filter(t, (e) => !n(e), r)];
	}
	e.split = m;
	function h(e, t = !1, n = [], r) {
		let i = n.slice(), a = e((e) => {
			i ? i.push(e) : s.fire(e);
		});
		r && r.add(a);
		let o = () => {
			i?.forEach((e) => s.fire(e)), i = null;
		}, s = new X({
			onWillAddFirstListener() {
				a || (a = e((e) => s.fire(e)), r && r.add(a));
			},
			onDidAddFirstListener() {
				i && (t ? setTimeout(o) : o());
			},
			onDidRemoveLastListener() {
				a && a.dispose(), a = null;
			}
		});
		return r && r.add(s), s.event;
	}
	e.buffer = h;
	function g(e, t) {
		return (n, r, i) => {
			let a = t(new v());
			return e(function(e) {
				let t = a.evaluate(e);
				t !== _ && n.call(r, t);
			}, void 0, i);
		};
	}
	e.chain = g;
	let _ = Symbol("HaltChainable");
	class v {
		constructor() {
			this.steps = [];
		}
		map(e) {
			return this.steps.push(e), this;
		}
		forEach(e) {
			return this.steps.push((t) => (e(t), t)), this;
		}
		filter(e) {
			return this.steps.push((t) => e(t) ? t : _), this;
		}
		reduce(e, t) {
			let n = t;
			return this.steps.push((t) => (n = e(n, t), n)), this;
		}
		latch(e = (e, t) => e === t) {
			let t = !0, n;
			return this.steps.push((r) => {
				let i = t || !e(r, n);
				return t = !1, n = r, i ? r : _;
			}), this;
		}
		evaluate(e) {
			for (let t of this.steps) if (e = t(e), e === _) break;
			return e;
		}
	}
	function y(e, t, n = (e) => e) {
		let r = (...e) => i.fire(n(...e)), i = new X({
			onWillAddFirstListener: () => e.on(t, r),
			onDidRemoveLastListener: () => e.removeListener(t, r)
		});
		return i.event;
	}
	e.fromNodeEventEmitter = y;
	function ee(e, t, n = (e) => e) {
		let r = (...e) => i.fire(n(...e)), i = new X({
			onWillAddFirstListener: () => e.addEventListener(t, r),
			onDidRemoveLastListener: () => e.removeEventListener(t, r)
		});
		return i.event;
	}
	e.fromDOMEventEmitter = ee;
	function te(e) {
		return new Promise((t) => n(e)(t));
	}
	e.toPromise = te;
	function ne(e) {
		let t = new X();
		return e.then((e) => {
			t.fire(e);
		}, () => {
			t.fire(void 0);
		}).finally(() => {
			t.dispose();
		}), t.event;
	}
	e.fromPromise = ne;
	function re(e, t) {
		return e((e) => t.fire(e));
	}
	e.forward = re;
	function ie(e, t, n) {
		return t(n), e((e) => t(e));
	}
	e.runAndSubscribe = ie;
	class ae {
		constructor(e, t) {
			this._observable = e, this._counter = 0, this._hasChanged = !1;
			let n = {
				onWillAddFirstListener: () => {
					e.addObserver(this);
				},
				onDidRemoveLastListener: () => {
					e.removeObserver(this);
				}
			};
			this.emitter = new X(n), t && t.add(this.emitter);
		}
		beginUpdate(e) {
			this._counter++;
		}
		handlePossibleChange(e) {}
		handleChange(e, t) {
			this._hasChanged = !0;
		}
		endUpdate(e) {
			this._counter--, this._counter === 0 && (this._observable.reportChanges(), this._hasChanged && (this._hasChanged = !1, this.emitter.fire(this._observable.get())));
		}
	}
	function oe(e, t) {
		return new ae(e, t).emitter.event;
	}
	e.fromObservable = oe;
	function b(e) {
		return (t, n, r) => {
			let i = 0, a = !1, o = {
				beginUpdate() {
					i++;
				},
				endUpdate() {
					i--, i === 0 && (e.reportChanges(), a && (a = !1, t.call(n)));
				},
				handlePossibleChange() {},
				handleChange() {
					a = !0;
				}
			};
			e.addObserver(o), e.reportChanges();
			let s = { dispose() {
				e.removeObserver(o);
			} };
			return r instanceof nc ? r.add(s) : Array.isArray(r) && r.push(s), s;
		};
	}
	e.fromObservableLight = b;
})(dl ||= {});
var fl = class e {
	constructor(t) {
		this.listenerCount = 0, this.invocationCount = 0, this.elapsedOverall = 0, this.durations = [], this.name = `${t}_${e._idPool++}`, e.all.add(this);
	}
	start(e) {
		this._stopWatch = new ul(), this.listenerCount = e;
	}
	stop() {
		if (this._stopWatch) {
			let e = this._stopWatch.elapsed();
			this.durations.push(e), this.elapsedOverall += e, this.invocationCount += 1, this._stopWatch = void 0;
		}
	}
};
fl.all = /* @__PURE__ */ new Set(), fl._idPool = 0;
var pl = fl, ml = -1, hl = class e {
	constructor(t, n, r = (e._idPool++).toString(16).padStart(3, "0")) {
		this._errorHandler = t, this.threshold = n, this.name = r, this._warnCountdown = 0;
	}
	dispose() {
		this._stacks?.clear();
	}
	check(e, t) {
		let n = this.threshold;
		if (n <= 0 || t < n) return;
		this._stacks ||= /* @__PURE__ */ new Map();
		let r = this._stacks.get(e.value) || 0;
		if (this._stacks.set(e.value, r + 1), --this._warnCountdown, this._warnCountdown <= 0) {
			this._warnCountdown = n * .5;
			let [e, r] = this.getMostFrequentStack(), i = `[${this.name}] potential listener LEAK detected, having ${t} listeners already. MOST frequent listener (${r}):`;
			console.warn(i), console.warn(e);
			let a = new vl(i, e);
			this._errorHandler(a);
		}
		return () => {
			let t = this._stacks.get(e.value) || 0;
			this._stacks.set(e.value, t - 1);
		};
	}
	getMostFrequentStack() {
		if (!this._stacks) return;
		let e, t = 0;
		for (let [n, r] of this._stacks) (!e || t < r) && (e = [n, r], t = r);
		return e;
	}
};
hl._idPool = 1;
var gl = hl, _l = class e {
	constructor(e) {
		this.value = e;
	}
	static create() {
		return new e((/* @__PURE__ */ Error()).stack ?? "");
	}
	print() {
		console.warn(this.value.split("\n").slice(2).join("\n"));
	}
}, vl = class extends Error {
	constructor(e, t) {
		super(e), this.name = "ListenerLeakError", this.stack = t;
	}
}, yl = class extends Error {
	constructor(e, t) {
		super(e), this.name = "ListenerRefusalError", this.stack = t;
	}
}, bl = 0, xl = class {
	constructor(e) {
		this.value = e, this.id = bl++;
	}
}, Sl = 2, X = class {
	constructor(e) {
		this._size = 0, this._options = e, this._leakageMon = ml > 0 || this._options?.leakWarningThreshold ? new gl(e?.onListenerError ?? zs, this._options?.leakWarningThreshold ?? ml) : void 0, this._perfMon = this._options?._profName ? new pl(this._options._profName) : void 0, this._deliveryQueue = this._options?.deliveryQueue;
	}
	dispose() {
		this._disposed || (this._disposed = !0, this._deliveryQueue?.current === this && this._deliveryQueue.reset(), this._listeners && (this._listeners = void 0, this._size = 0), this._options?.onDidRemoveLastListener?.(), this._leakageMon?.dispose());
	}
	get event() {
		return this._event ??= (e, t, n) => {
			if (this._leakageMon && this._size > this._leakageMon.threshold ** 2) {
				let e = `[${this._leakageMon.name}] REFUSES to accept new listeners because it exceeded its threshold by far (${this._size} vs ${this._leakageMon.threshold})`;
				console.warn(e);
				let t = this._leakageMon.getMostFrequentStack() ?? ["UNKNOWN stack", -1], n = new yl(`${e}. HINT: Stack shows most frequent listener (${t[1]}-times)`, t[0]);
				return (this._options?.onListenerError || zs)(n), rc.None;
			}
			if (this._disposed) return rc.None;
			t && (e = e.bind(t));
			let r = new xl(e), i;
			this._leakageMon && this._size >= Math.ceil(this._leakageMon.threshold * .2) && (r.stack = _l.create(), i = this._leakageMon.check(r.stack, this._size + 1)), this._listeners ? this._listeners instanceof xl ? (this._deliveryQueue ??= new Cl(), this._listeners = [this._listeners, r]) : this._listeners.push(r) : (this._options?.onWillAddFirstListener?.(this), this._listeners = r, this._options?.onDidAddFirstListener?.(this)), this._size++;
			let a = ec(() => {
				i?.(), this._removeListener(r);
			});
			return n instanceof nc ? n.add(a) : Array.isArray(n) && n.push(a), a;
		}, this._event;
	}
	_removeListener(e) {
		if (this._options?.onWillRemoveListener?.(this), !this._listeners) return;
		if (this._size === 1) {
			this._listeners = void 0, this._options?.onDidRemoveLastListener?.(this), this._size = 0;
			return;
		}
		let t = this._listeners, n = t.indexOf(e);
		if (n === -1) throw console.log("disposed?", this._disposed), console.log("size?", this._size), console.log("arr?", JSON.stringify(this._listeners)), /* @__PURE__ */ Error("Attempted to dispose unknown listener");
		this._size--, t[n] = void 0;
		let r = this._deliveryQueue.current === this;
		if (this._size * Sl <= t.length) {
			let e = 0;
			for (let n = 0; n < t.length; n++) t[n] ? t[e++] = t[n] : r && (this._deliveryQueue.end--, e < this._deliveryQueue.i && this._deliveryQueue.i--);
			t.length = e;
		}
	}
	_deliver(e, t) {
		if (!e) return;
		let n = this._options?.onListenerError || zs;
		if (!n) e.value(t);
		else try {
			e.value(t);
		} catch (e) {
			n(e);
		}
	}
	_deliverQueue(e) {
		let t = e.current._listeners;
		for (; e.i < e.end;) this._deliver(t[e.i++], e.value);
		e.reset();
	}
	fire(e) {
		if (this._deliveryQueue?.current && (this._deliverQueue(this._deliveryQueue), this._perfMon?.stop()), this._perfMon?.start(this._size), this._listeners) {
			if (this._listeners instanceof xl) this._deliver(this._listeners, e);
			else {
				let t = this._deliveryQueue;
				t.enqueue(this, e, this._listeners.length), this._deliverQueue(t);
			}
		}
		this._perfMon?.stop();
	}
	hasListeners() {
		return this._size > 0;
	}
}, Cl = class {
	constructor() {
		this.i = -1, this.end = 0;
	}
	enqueue(e, t, n) {
		this.i = 0, this.end = n, this.current = e, this.value = t;
	}
	reset() {
		this.i = this.end, this.current = void 0, this.value = void 0;
	}
}, wl = {
	texturePage: 0,
	texturePosition: {
		x: 0,
		y: 0
	},
	texturePositionClipSpace: {
		x: 0,
		y: 0
	},
	offset: {
		x: 0,
		y: 0
	},
	size: {
		x: 0,
		y: 0
	},
	sizeClipSpace: {
		x: 0,
		y: 0
	}
}, Tl = 2, El, Dl = class e {
	constructor(e, t, n) {
		this._document = e, this._config = t, this._unicodeService = n, this._didWarmUp = !1, this._cacheMap = new tl(), this._cacheMapCombined = new tl(), this._pages = [], this._activePages = [], this._workBoundingBox = {
			top: 0,
			left: 0,
			bottom: 0,
			right: 0
		}, this._workAttributeData = new ol(), this._textureSize = 512, this._onAddTextureAtlasCanvas = new X(), this.onAddTextureAtlasCanvas = this._onAddTextureAtlasCanvas.event, this._onRemoveTextureAtlasCanvas = new X(), this.onRemoveTextureAtlasCanvas = this._onRemoveTextureAtlasCanvas.event, this._requestClearModel = !1, this._createNewPage(), this._tmpCanvas = jl(e, this._config.deviceCellWidth * 4 + Tl * 2, this._config.deviceCellHeight + Tl * 2), this._tmpCtx = Y(this._tmpCanvas.getContext("2d", {
			alpha: this._config.allowTransparency,
			willReadFrequently: !0
		}));
	}
	get pages() {
		return this._pages;
	}
	dispose() {
		this._tmpCanvas.remove();
		for (let e of this.pages) e.canvas.remove();
		this._onAddTextureAtlasCanvas.dispose();
	}
	warmUp() {
		this._didWarmUp ||= (this._doWarmUp(), !0);
	}
	_doWarmUp() {
		let e = new al();
		for (let t = 33; t < 126; t++) e.enqueue(() => {
			if (!this._cacheMap.get(t, 0, 0, 0)) {
				let e = this._drawToCache(t, 0, 0, 0, !1, void 0);
				this._cacheMap.set(t, 0, 0, 0, e);
			}
		});
	}
	beginFrame() {
		return this._requestClearModel;
	}
	clearTexture() {
		if (this._pages[0].currentRow.x !== 0 || this._pages[0].currentRow.y !== 0) {
			for (let e of this._pages) e.clear();
			this._cacheMap.clear(), this._cacheMapCombined.clear(), this._didWarmUp = !1;
		}
	}
	_createNewPage() {
		if (e.maxAtlasPages && this._pages.length >= Math.max(4, e.maxAtlasPages)) {
			let t = this._pages.filter((t) => t.canvas.width * 2 <= (e.maxTextureSize || 4096)).sort((e, t) => t.canvas.width === e.canvas.width ? t.percentageUsed - e.percentageUsed : t.canvas.width - e.canvas.width), n = -1, r = 0;
			for (let e = 0; e < t.length; e++) if (t[e].canvas.width !== r) n = e, r = t[e].canvas.width;
			else if (e - n === 3) break;
			let i = t.slice(n, n + 4), a = i.map((e) => e.glyphs[0].texturePage).sort((e, t) => e > t ? 1 : -1), o = this.pages.length - i.length, s = this._mergePages(i, o);
			s.version++;
			for (let e = a.length - 1; e >= 0; e--) this._deletePage(a[e]);
			this.pages.push(s), this._requestClearModel = !0, this._onAddTextureAtlasCanvas.fire(s.canvas);
		}
		let t = new Ol(this._document, this._textureSize);
		return this._pages.push(t), this._activePages.push(t), this._onAddTextureAtlasCanvas.fire(t.canvas), t;
	}
	_mergePages(e, t) {
		let n = e[0].canvas.width * 2, r = new Ol(this._document, n, e);
		for (let [i, a] of e.entries()) {
			let e = i * a.canvas.width % n, o = Math.floor(i / 2) * a.canvas.height;
			r.ctx.drawImage(a.canvas, e, o);
			for (let r of a.glyphs) r.texturePage = t, r.sizeClipSpace.x = r.size.x / n, r.sizeClipSpace.y = r.size.y / n, r.texturePosition.x += e, r.texturePosition.y += o, r.texturePositionClipSpace.x = r.texturePosition.x / n, r.texturePositionClipSpace.y = r.texturePosition.y / n;
			this._onRemoveTextureAtlasCanvas.fire(a.canvas);
			let s = this._activePages.indexOf(a);
			s !== -1 && this._activePages.splice(s, 1);
		}
		return r;
	}
	_deletePage(e) {
		this._pages.splice(e, 1);
		for (let t = e; t < this._pages.length; t++) {
			let e = this._pages[t];
			for (let t of e.glyphs) t.texturePage--;
			e.version++;
		}
	}
	getRasterizedGlyphCombinedChar(e, t, n, r, i, a) {
		return this._getFromCacheMap(this._cacheMapCombined, e, t, n, r, i, a);
	}
	getRasterizedGlyph(e, t, n, r, i, a) {
		return this._getFromCacheMap(this._cacheMap, e, t, n, r, i, a);
	}
	_getFromCacheMap(e, t, n, r, i, a, o) {
		return El = e.get(t, n, r, i), El || (El = this._drawToCache(t, n, r, i, a, o), e.set(t, n, r, i, El)), El;
	}
	_getColorFromAnsiIndex(e) {
		if (e >= this._config.colors.ansi.length) throw Error("No color found for idx " + e);
		return this._config.colors.ansi[e];
	}
	_getBackgroundColor(e, t, n, r) {
		if (this._config.allowTransparency) return pc;
		let i;
		switch (e) {
			case 16777216:
			case 33554432:
				i = this._getColorFromAnsiIndex(t);
				break;
			case 50331648:
				let e = ol.toColorRGB(t);
				i = mc.toColor(e[0], e[1], e[2]);
				break;
			default: i = n ? hc.opaque(this._config.colors.foreground) : this._config.colors.background;
		}
		return this._config.allowTransparency || (i = hc.opaque(i)), i;
	}
	_getForegroundColor(e, t, n, r, i, a, o, s, c, l) {
		let u = this._getMinimumContrastColor(e, t, n, r, i, a, o, c, s, l);
		if (u) return u;
		let d;
		switch (i) {
			case 16777216:
			case 33554432:
				this._config.drawBoldTextInBrightColors && c && a < 8 && (a += 8), d = this._getColorFromAnsiIndex(a);
				break;
			case 50331648:
				let e = ol.toColorRGB(a);
				d = mc.toColor(e[0], e[1], e[2]);
				break;
			default: d = o ? this._config.colors.background : this._config.colors.foreground;
		}
		return this._config.allowTransparency && (d = hc.opaque(d)), s && (d = hc.multiplyOpacity(d, zc)), d;
	}
	_resolveBackgroundRgba(e, t, n) {
		switch (e) {
			case 16777216:
			case 33554432: return this._getColorFromAnsiIndex(t).rgba;
			case 50331648: return t << 8;
			default: return n ? this._config.colors.foreground.rgba : this._config.colors.background.rgba;
		}
	}
	_resolveForegroundRgba(e, t, n, r) {
		switch (e) {
			case 16777216:
			case 33554432: return this._config.drawBoldTextInBrightColors && r && t < 8 && (t += 8), this._getColorFromAnsiIndex(t).rgba;
			case 50331648: return t << 8;
			default: return n ? this._config.colors.background.rgba : this._config.colors.foreground.rgba;
		}
	}
	_getMinimumContrastColor(e, t, n, r, i, a, o, s, c, l) {
		if (this._config.minimumContrastRatio === 1 || l) return;
		let u = this._getContrastCache(c), d = u.getColor(e, r);
		if (d !== void 0) return d || void 0;
		let f = this._resolveBackgroundRgba(t, n, o), p = this._resolveForegroundRgba(i, a, o, s), m = vc.ensureContrastRatio(f, p, this._config.minimumContrastRatio / (c ? 2 : 1));
		if (!m) {
			u.setColor(e, r, null);
			return;
		}
		let h = mc.toColor(m >> 24 & 255, m >> 16 & 255, m >> 8 & 255);
		return u.setColor(e, r, h), h;
	}
	_getContrastCache(e) {
		return e ? this._config.colors.halfContrastCache : this._config.colors.contrastCache;
	}
	_drawToCache(t, n, r, i, a, o) {
		let s = typeof t == "number" ? String.fromCharCode(t) : t;
		o && this._tmpCanvas.parentElement !== o && (this._tmpCanvas.style.display = "none", o.append(this._tmpCanvas));
		let c = Math.min(this._config.deviceCellWidth * Math.max(s.length, 2) + Tl * 2, this._config.deviceMaxTextureSize);
		this._tmpCanvas.width < c && (this._tmpCanvas.width = c);
		let l = Math.min(this._config.deviceCellHeight + Tl * 4, this._textureSize);
		if (this._tmpCanvas.height < l && (this._tmpCanvas.height = l), this._tmpCtx.save(), this._workAttributeData.fg = r, this._workAttributeData.bg = n, this._workAttributeData.extended.ext = i, this._workAttributeData.isInvisible()) return wl;
		let u = !!this._workAttributeData.isBold(), d = !!this._workAttributeData.isInverse(), f = !!this._workAttributeData.isDim(), p = !!this._workAttributeData.isItalic(), m = !!this._workAttributeData.isUnderline(), h = !!this._workAttributeData.isStrikethrough(), g = !!this._workAttributeData.isOverline(), _ = this._workAttributeData.getFgColor(), v = this._workAttributeData.getFgColorMode(), y = this._workAttributeData.getBgColor(), ee = this._workAttributeData.getBgColorMode();
		if (d) {
			let e = _;
			_ = y, y = e;
			let t = v;
			v = ee, ee = t;
		}
		let te = this._getBackgroundColor(ee, y, d, f);
		this._tmpCtx.globalCompositeOperation = "copy", this._tmpCtx.fillStyle = te.css, this._tmpCtx.fillRect(0, 0, this._tmpCanvas.width, this._tmpCanvas.height), this._tmpCtx.globalCompositeOperation = "source-over";
		let ne = u ? this._config.fontWeightBold : this._config.fontWeight, re = p ? "italic" : "";
		this._tmpCtx.font = `${re} ${ne} ${this._config.fontSize * this._config.devicePixelRatio}px ${this._config.fontFamily}`, this._tmpCtx.textBaseline = Bc;
		let ie = s.length === 1 && xc(s.charCodeAt(0)), ae = s.length === 1 && Sc(s.charCodeAt(0)), oe = this._getForegroundColor(n, ee, y, r, v, _, d, f, u, Dc(s.charCodeAt(0)));
		this._tmpCtx.fillStyle = oe.css;
		let b = ae ? 0 : Tl * 2, se = !1;
		this._config.customGlyphs !== !1 && (se = Gc(this._tmpCtx, s, b, b, this._config.deviceCellWidth, this._config.deviceCellHeight, this._config.fontSize, this._config.devicePixelRatio));
		let x = !ie, ce;
		if (ce = typeof t == "number" ? this._unicodeService.wcwidth(t) : this._unicodeService.getStringCellWidth(t), m) {
			this._tmpCtx.save();
			let e = Math.max(1, Math.floor(this._config.fontSize * this._config.devicePixelRatio / 15)), t = e % 2 == 1 ? .5 : 0;
			if (this._tmpCtx.lineWidth = e, this._workAttributeData.isUnderlineColorDefault()) this._tmpCtx.strokeStyle = this._tmpCtx.fillStyle;
			else if (this._workAttributeData.isUnderlineColorRGB()) x = !1, this._tmpCtx.strokeStyle = `rgb(${ol.toColorRGB(this._workAttributeData.getUnderlineColor()).join(",")})`;
			else {
				x = !1;
				let e = this._workAttributeData.getUnderlineColor();
				this._config.drawBoldTextInBrightColors && this._workAttributeData.isBold() && e < 8 && (e += 8), this._tmpCtx.strokeStyle = this._getColorFromAnsiIndex(e).css;
			}
			this._tmpCtx.beginPath();
			let n = b, r = Math.ceil(b + this._config.deviceCharHeight) - t - (a ? e * 2 : 0), i = r + e, o = r + e * 2, c = this._workAttributeData.getUnderlineVariantOffset();
			for (let a = 0; a < ce; a++) {
				this._tmpCtx.save();
				let s = n + a * this._config.deviceCellWidth, l = n + (a + 1) * this._config.deviceCellWidth, u = s + this._config.deviceCellWidth / 2;
				switch (this._workAttributeData.extended.underlineStyle) {
					case 2:
						this._tmpCtx.moveTo(s, r), this._tmpCtx.lineTo(l, r), this._tmpCtx.moveTo(s, o), this._tmpCtx.lineTo(l, o);
						break;
					case 3:
						let n = e <= 1 ? o : Math.ceil(b + this._config.deviceCharHeight - e / 2) - t, a = e <= 1 ? r : Math.ceil(b + this._config.deviceCharHeight + e / 2) - t, d = new Path2D();
						d.rect(s, r, this._config.deviceCellWidth, o - r), this._tmpCtx.clip(d), this._tmpCtx.moveTo(s - this._config.deviceCellWidth / 2, i), this._tmpCtx.bezierCurveTo(s - this._config.deviceCellWidth / 2, a, s, a, s, i), this._tmpCtx.bezierCurveTo(s, n, u, n, u, i), this._tmpCtx.bezierCurveTo(u, a, l, a, l, i), this._tmpCtx.bezierCurveTo(l, n, l + this._config.deviceCellWidth / 2, n, l + this._config.deviceCellWidth / 2, i);
						break;
					case 4:
						let f = c === 0 ? 0 : c >= e ? e * 2 - c : e - c;
						c >= e || f === 0 ? (this._tmpCtx.setLineDash([Math.round(e), Math.round(e)]), this._tmpCtx.moveTo(s + f, r), this._tmpCtx.lineTo(l, r)) : (this._tmpCtx.setLineDash([Math.round(e), Math.round(e)]), this._tmpCtx.moveTo(s, r), this._tmpCtx.lineTo(s + f, r), this._tmpCtx.moveTo(s + f + e, r), this._tmpCtx.lineTo(l, r)), c = Ac(l - s, e, c);
						break;
					case 5:
						let p = l - s, m = Math.floor(.6 * p), h = Math.floor(.3 * p), g = p - m - h;
						this._tmpCtx.setLineDash([
							m,
							h,
							g
						]), this._tmpCtx.moveTo(s, r), this._tmpCtx.lineTo(l, r);
						break;
					default: this._tmpCtx.moveTo(s, r), this._tmpCtx.lineTo(l, r);
				}
				this._tmpCtx.stroke(), this._tmpCtx.restore();
			}
			if (this._tmpCtx.restore(), !se && this._config.fontSize >= 12 && !this._config.allowTransparency && s !== " ") {
				this._tmpCtx.save(), this._tmpCtx.textBaseline = "alphabetic";
				let t = this._tmpCtx.measureText(s);
				if (this._tmpCtx.restore(), "actualBoundingBoxDescent" in t && t.actualBoundingBoxDescent > 0) {
					this._tmpCtx.save();
					let t = new Path2D();
					t.rect(n, r - Math.ceil(e / 2), this._config.deviceCellWidth * ce, o - r + Math.ceil(e / 2)), this._tmpCtx.clip(t), this._tmpCtx.lineWidth = this._config.devicePixelRatio * 3, this._tmpCtx.strokeStyle = te.css, this._tmpCtx.strokeText(s, b, b + this._config.deviceCharHeight), this._tmpCtx.restore();
				}
			}
		}
		if (g) {
			let e = Math.max(1, Math.floor(this._config.fontSize * this._config.devicePixelRatio / 15)), t = e % 2 == 1 ? .5 : 0;
			this._tmpCtx.lineWidth = e, this._tmpCtx.strokeStyle = this._tmpCtx.fillStyle, this._tmpCtx.beginPath(), this._tmpCtx.moveTo(b, b + t), this._tmpCtx.lineTo(b + this._config.deviceCharWidth * ce, b + t), this._tmpCtx.stroke();
		}
		if (se || this._tmpCtx.fillText(s, b, b + this._config.deviceCharHeight), s === "_" && !this._config.allowTransparency) {
			let e = kl(this._tmpCtx.getImageData(b, b, this._config.deviceCellWidth, this._config.deviceCellHeight), te, oe, x);
			if (e) for (let t = 1; t <= 5 && (this._tmpCtx.save(), this._tmpCtx.fillStyle = te.css, this._tmpCtx.fillRect(0, 0, this._tmpCanvas.width, this._tmpCanvas.height), this._tmpCtx.restore(), this._tmpCtx.fillText(s, b, b + this._config.deviceCharHeight - t), e = kl(this._tmpCtx.getImageData(b, b, this._config.deviceCellWidth, this._config.deviceCellHeight), te, oe, x), e); t++);
		}
		if (h) {
			let e = Math.max(1, Math.floor(this._config.fontSize * this._config.devicePixelRatio / 10)), t = this._tmpCtx.lineWidth % 2 == 1 ? .5 : 0;
			this._tmpCtx.lineWidth = e, this._tmpCtx.strokeStyle = this._tmpCtx.fillStyle, this._tmpCtx.beginPath(), this._tmpCtx.moveTo(b, b + Math.floor(this._config.deviceCharHeight / 2) - t), this._tmpCtx.lineTo(b + this._config.deviceCharWidth * ce, b + Math.floor(this._config.deviceCharHeight / 2) - t), this._tmpCtx.stroke();
		}
		this._tmpCtx.restore();
		let le = this._tmpCtx.getImageData(0, 0, this._tmpCanvas.width, this._tmpCanvas.height), ue;
		if (ue = this._config.allowTransparency ? Al(le) : kl(le, te, oe, x), ue) return wl;
		let S = this._findGlyphBoundingBox(le, this._workBoundingBox, c, ae, se, b), C, w;
		for (;;) {
			if (this._activePages.length === 0) {
				let e = this._createNewPage();
				C = e, w = e.currentRow, w.height = S.size.y;
				break;
			}
			C = this._activePages[this._activePages.length - 1], w = C.currentRow;
			for (let e of this._activePages) S.size.y <= e.currentRow.height && (C = e, w = e.currentRow);
			for (let e = this._activePages.length - 1; e >= 0; e--) for (let t of this._activePages[e].fixedRows) t.height <= w.height && S.size.y <= t.height && (C = this._activePages[e], w = t);
			if (S.size.x > this._textureSize) {
				this._overflowSizePage || (this._overflowSizePage = new Ol(this._document, this._config.deviceMaxTextureSize), this.pages.push(this._overflowSizePage), this._requestClearModel = !0, this._onAddTextureAtlasCanvas.fire(this._overflowSizePage.canvas)), C = this._overflowSizePage, w = this._overflowSizePage.currentRow, w.x + S.size.x >= C.canvas.width && (w.x = 0, w.y += w.height, w.height = 0);
				break;
			}
			if (w.y + S.size.y >= C.canvas.height || w.height > S.size.y + 2) {
				let t = !1;
				if (C.currentRow.y + C.currentRow.height + S.size.y >= C.canvas.height) {
					let n;
					for (let e of this._activePages) if (e.currentRow.y + e.currentRow.height + S.size.y < e.canvas.height) {
						n = e;
						break;
					}
					if (n) C = n;
					else if (e.maxAtlasPages && this._pages.length >= e.maxAtlasPages && w.y + S.size.y <= C.canvas.height && w.height >= S.size.y && w.x + S.size.x <= C.canvas.width) t = !0;
					else {
						let e = this._createNewPage();
						C = e, w = e.currentRow, w.height = S.size.y, t = !0;
					}
				}
				t || (C.currentRow.height > 0 && C.fixedRows.push(C.currentRow), w = {
					x: 0,
					y: C.currentRow.y + C.currentRow.height,
					height: S.size.y
				}, C.fixedRows.push(w), C.currentRow = {
					x: 0,
					y: w.y + w.height,
					height: 0
				});
			}
			if (w.x + S.size.x <= C.canvas.width) break;
			w === C.currentRow ? (w.x = 0, w.y += w.height, w.height = 0) : C.fixedRows.splice(C.fixedRows.indexOf(w), 1);
		}
		return S.texturePage = this._pages.indexOf(C), S.texturePosition.x = w.x, S.texturePosition.y = w.y, S.texturePositionClipSpace.x = w.x / C.canvas.width, S.texturePositionClipSpace.y = w.y / C.canvas.height, S.sizeClipSpace.x /= C.canvas.width, S.sizeClipSpace.y /= C.canvas.height, w.height = Math.max(w.height, S.size.y), w.x += S.size.x, C.ctx.putImageData(le, S.texturePosition.x - this._workBoundingBox.left, S.texturePosition.y - this._workBoundingBox.top, this._workBoundingBox.left, this._workBoundingBox.top, S.size.x, S.size.y), C.addGlyph(S), C.version++, S;
	}
	_findGlyphBoundingBox(e, t, n, r, i, a) {
		t.top = 0;
		let o = r ? this._config.deviceCellHeight : this._tmpCanvas.height, s = r ? this._config.deviceCellWidth : n, c = !1;
		for (let n = 0; n < o; n++) {
			for (let r = 0; r < s; r++) {
				let i = n * this._tmpCanvas.width * 4 + r * 4 + 3;
				if (e.data[i] !== 0) {
					t.top = n, c = !0;
					break;
				}
			}
			if (c) break;
		}
		t.left = 0, c = !1;
		for (let n = 0; n < a + s; n++) {
			for (let r = 0; r < o; r++) {
				let i = r * this._tmpCanvas.width * 4 + n * 4 + 3;
				if (e.data[i] !== 0) {
					t.left = n, c = !0;
					break;
				}
			}
			if (c) break;
		}
		t.right = s, c = !1;
		for (let n = a + s - 1; n >= a; n--) {
			for (let r = 0; r < o; r++) {
				let i = r * this._tmpCanvas.width * 4 + n * 4 + 3;
				if (e.data[i] !== 0) {
					t.right = n, c = !0;
					break;
				}
			}
			if (c) break;
		}
		t.bottom = o, c = !1;
		for (let n = o - 1; n >= 0; n--) {
			for (let r = 0; r < s; r++) {
				let i = n * this._tmpCanvas.width * 4 + r * 4 + 3;
				if (e.data[i] !== 0) {
					t.bottom = n, c = !0;
					break;
				}
			}
			if (c) break;
		}
		return {
			texturePage: 0,
			texturePosition: {
				x: 0,
				y: 0
			},
			texturePositionClipSpace: {
				x: 0,
				y: 0
			},
			size: {
				x: t.right - t.left + 1,
				y: t.bottom - t.top + 1
			},
			sizeClipSpace: {
				x: t.right - t.left + 1,
				y: t.bottom - t.top + 1
			},
			offset: {
				x: -t.left + a + (r || i ? Math.floor((this._config.deviceCellWidth - this._config.deviceCharWidth) / 2) : 0),
				y: -t.top + a + (r || i ? this._config.lineHeight === 1 ? 0 : Math.round((this._config.deviceCellHeight - this._config.deviceCharHeight) / 2) : 0)
			}
		};
	}
}, Ol = class {
	constructor(e, t, n) {
		if (this._usedPixels = 0, this._glyphs = [], this.version = 0, this.currentRow = {
			x: 0,
			y: 0,
			height: 0
		}, this.fixedRows = [], n) for (let e of n) this._glyphs.push(...e.glyphs), this._usedPixels += e._usedPixels;
		this.canvas = jl(e, t, t), this.ctx = Y(this.canvas.getContext("2d", { alpha: !0 }));
	}
	get percentageUsed() {
		return this._usedPixels / (this.canvas.width * this.canvas.height);
	}
	get glyphs() {
		return this._glyphs;
	}
	addGlyph(e) {
		this._glyphs.push(e), this._usedPixels += e.size.x * e.size.y;
	}
	clear() {
		this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height), this.currentRow.x = 0, this.currentRow.y = 0, this.currentRow.height = 0, this.fixedRows.length = 0, this.version++;
	}
};
function kl(e, t, n, r) {
	let i = t.rgba >>> 24, a = t.rgba >>> 16 & 255, o = t.rgba >>> 8 & 255, s = n.rgba >>> 24, c = n.rgba >>> 16 & 255, l = n.rgba >>> 8 & 255, u = Math.floor((Math.abs(i - s) + Math.abs(a - c) + Math.abs(o - l)) / 12), d = !0;
	for (let t = 0; t < e.data.length; t += 4) e.data[t] === i && e.data[t + 1] === a && e.data[t + 2] === o || r && Math.abs(e.data[t] - i) + Math.abs(e.data[t + 1] - a) + Math.abs(e.data[t + 2] - o) < u ? e.data[t + 3] = 0 : d = !1;
	return d;
}
function Al(e) {
	for (let t = 0; t < e.data.length; t += 4) if (e.data[t + 3] > 0) return !1;
	return !0;
}
function jl(e, t, n) {
	let r = e.createElement("canvas");
	return r.width = t, r.height = n, r;
}
function Ml(e, t, n, r, i, a, o, s) {
	let c = {
		foreground: a.foreground,
		background: a.background,
		cursor: pc,
		cursorAccent: pc,
		selectionForeground: pc,
		selectionBackgroundTransparent: pc,
		selectionBackgroundOpaque: pc,
		selectionInactiveBackgroundTransparent: pc,
		selectionInactiveBackgroundOpaque: pc,
		overviewRulerBorder: pc,
		scrollbarSliderBackground: pc,
		scrollbarSliderHoverBackground: pc,
		scrollbarSliderActiveBackground: pc,
		ansi: a.ansi.slice(),
		contrastCache: a.contrastCache,
		halfContrastCache: a.halfContrastCache
	};
	return {
		customGlyphs: i.customGlyphs,
		devicePixelRatio: o,
		deviceMaxTextureSize: s,
		letterSpacing: i.letterSpacing,
		lineHeight: i.lineHeight,
		deviceCellWidth: e,
		deviceCellHeight: t,
		deviceCharWidth: n,
		deviceCharHeight: r,
		fontFamily: i.fontFamily,
		fontSize: i.fontSize,
		fontWeight: i.fontWeight,
		fontWeightBold: i.fontWeightBold,
		allowTransparency: i.allowTransparency,
		drawBoldTextInBrightColors: i.drawBoldTextInBrightColors,
		minimumContrastRatio: i.minimumContrastRatio,
		colors: c
	};
}
function Nl(e, t) {
	for (let n = 0; n < e.colors.ansi.length; n++) if (e.colors.ansi[n].rgba !== t.colors.ansi[n].rgba) return !1;
	return e.devicePixelRatio === t.devicePixelRatio && e.customGlyphs === t.customGlyphs && e.lineHeight === t.lineHeight && e.letterSpacing === t.letterSpacing && e.fontFamily === t.fontFamily && e.fontSize === t.fontSize && e.fontWeight === t.fontWeight && e.fontWeightBold === t.fontWeightBold && e.allowTransparency === t.allowTransparency && e.deviceCharWidth === t.deviceCharWidth && e.deviceCharHeight === t.deviceCharHeight && e.drawBoldTextInBrightColors === t.drawBoldTextInBrightColors && e.minimumContrastRatio === t.minimumContrastRatio && e.colors.foreground.rgba === t.colors.foreground.rgba && e.colors.background.rgba === t.colors.background.rgba;
}
function Pl(e) {
	return (e & 50331648) == 16777216 || (e & 50331648) == 33554432;
}
var Fl = [];
function Il(e, t, n, r, i, a, o, s, c) {
	let l = Ml(r, i, a, o, t, n, s, c);
	for (let t = 0; t < Fl.length; t++) {
		let n = Fl[t], r = n.ownedBy.indexOf(e);
		if (r >= 0) {
			if (Nl(n.config, l)) return n.atlas;
			n.ownedBy.length === 1 ? (n.atlas.dispose(), Fl.splice(t, 1)) : n.ownedBy.splice(r, 1);
			break;
		}
	}
	for (let t = 0; t < Fl.length; t++) {
		let n = Fl[t];
		if (Nl(n.config, l)) return n.ownedBy.push(e), n.atlas;
	}
	let u = e._core, d = {
		atlas: new Dl(document, l, u.unicodeService),
		config: l,
		ownedBy: [e]
	};
	return Fl.push(d), d.atlas;
}
function Ll(e) {
	for (let t = 0; t < Fl.length; t++) {
		let n = Fl[t].ownedBy.indexOf(e);
		if (n !== -1) {
			Fl[t].ownedBy.length === 1 ? (Fl[t].atlas.dispose(), Fl.splice(t, 1)) : Fl[t].ownedBy.splice(n, 1);
			break;
		}
	}
}
var Rl = 600, zl = class {
	constructor(e, t) {
		this._renderCallback = e, this._coreBrowserService = t, this.isCursorVisible = !0, this._coreBrowserService.isFocused && this._restartInterval();
	}
	get isPaused() {
		return !(this._blinkStartTimeout || this._blinkInterval);
	}
	dispose() {
		this._blinkInterval &&= (this._coreBrowserService.window.clearInterval(this._blinkInterval), void 0), this._blinkStartTimeout &&= (this._coreBrowserService.window.clearTimeout(this._blinkStartTimeout), void 0), this._animationFrame &&= (this._coreBrowserService.window.cancelAnimationFrame(this._animationFrame), void 0);
	}
	restartBlinkAnimation() {
		this.isPaused || (this._animationTimeRestarted = Date.now(), this.isCursorVisible = !0, this._animationFrame ||= this._coreBrowserService.window.requestAnimationFrame(() => {
			this._renderCallback(), this._animationFrame = void 0;
		}));
	}
	_restartInterval(e = Rl) {
		this._blinkInterval &&= (this._coreBrowserService.window.clearInterval(this._blinkInterval), void 0), this._blinkStartTimeout = this._coreBrowserService.window.setTimeout(() => {
			if (this._animationTimeRestarted) {
				let e = Rl - (Date.now() - this._animationTimeRestarted);
				if (this._animationTimeRestarted = void 0, e > 0) {
					this._restartInterval(e);
					return;
				}
			}
			this.isCursorVisible = !1, this._animationFrame = this._coreBrowserService.window.requestAnimationFrame(() => {
				this._renderCallback(), this._animationFrame = void 0;
			}), this._blinkInterval = this._coreBrowserService.window.setInterval(() => {
				if (this._animationTimeRestarted) {
					let e = Rl - (Date.now() - this._animationTimeRestarted);
					this._animationTimeRestarted = void 0, this._restartInterval(e);
				} else this.isCursorVisible = !this.isCursorVisible, this._animationFrame = this._coreBrowserService.window.requestAnimationFrame(() => {
					this._renderCallback(), this._animationFrame = void 0;
				});
			}, Rl);
		}, e);
	}
	pause() {
		this.isCursorVisible = !0, this._blinkInterval &&= (this._coreBrowserService.window.clearInterval(this._blinkInterval), void 0), this._blinkStartTimeout &&= (this._coreBrowserService.window.clearTimeout(this._blinkStartTimeout), void 0), this._animationFrame &&= (this._coreBrowserService.window.cancelAnimationFrame(this._animationFrame), void 0);
	}
	resume() {
		this.pause(), this._animationTimeRestarted = void 0, this._restartInterval(), this.restartBlinkAnimation();
	}
};
function Bl(e, t, n) {
	let r = new t.ResizeObserver((t) => {
		let i = t.find((t) => t.target === e);
		if (!i) return;
		if (!("devicePixelContentBoxSize" in i)) {
			r?.disconnect(), r = void 0;
			return;
		}
		let a = i.devicePixelContentBoxSize[0].inlineSize, o = i.devicePixelContentBoxSize[0].blockSize;
		a > 0 && o > 0 && n(a, o);
	});
	try {
		r.observe(e, { box: ["device-pixel-content-box"] });
	} catch {
		r.disconnect(), r = void 0;
	}
	return ec(() => r?.disconnect());
}
function Vl(e) {
	return e > 65535 ? (e -= 65536, String.fromCharCode((e >> 10) + 55296) + String.fromCharCode(e % 1024 + 56320)) : String.fromCharCode(e);
}
var Hl = class e extends ol {
	constructor() {
		super(...arguments), this.content = 0, this.fg = 0, this.bg = 0, this.extended = new sl(), this.combinedData = "";
	}
	static fromCharData(t) {
		let n = new e();
		return n.setFromCharData(t), n;
	}
	isCombined() {
		return this.content & 2097152;
	}
	getWidth() {
		return this.content >> 22;
	}
	getChars() {
		return this.content & 2097152 ? this.combinedData : this.content & 2097151 ? Vl(this.content & 2097151) : "";
	}
	getCode() {
		return this.isCombined() ? this.combinedData.charCodeAt(this.combinedData.length - 1) : this.content & 2097151;
	}
	setFromCharData(e) {
		this.fg = e[0], this.bg = 0;
		let t = !1;
		if (e[1].length > 2) t = !0;
		else if (e[1].length === 2) {
			let n = e[1].charCodeAt(0);
			if (55296 <= n && n <= 56319) {
				let r = e[1].charCodeAt(1);
				56320 <= r && r <= 57343 ? this.content = (n - 55296) * 1024 + r - 56320 + 65536 | e[2] << 22 : t = !0;
			} else t = !0;
		} else this.content = e[1].charCodeAt(0) | e[2] << 22;
		t && (this.combinedData = e[1], this.content = 2097152 | e[2] << 22);
	}
	getAsCharData() {
		return [
			this.fg,
			this.getChars(),
			this.getWidth(),
			this.getCode()
		];
	}
}, Ul = new Float32Array([
	2,
	0,
	0,
	0,
	0,
	-2,
	0,
	0,
	0,
	0,
	1,
	0,
	-1,
	1,
	0,
	1
]);
function Wl(e, t, n) {
	let r = Y(e.createProgram());
	if (e.attachShader(r, Y(Gl(e, e.VERTEX_SHADER, t))), e.attachShader(r, Y(Gl(e, e.FRAGMENT_SHADER, n))), e.linkProgram(r), e.getProgramParameter(r, e.LINK_STATUS)) return r;
	console.error(e.getProgramInfoLog(r)), e.deleteProgram(r);
}
function Gl(e, t, n) {
	let r = Y(e.createShader(t));
	if (e.shaderSource(r, n), e.compileShader(r), e.getShaderParameter(r, e.COMPILE_STATUS)) return r;
	console.error(e.getShaderInfoLog(r)), e.deleteShader(r);
}
function Kl(e, t) {
	let n = Math.min(e.length * 2, t), r = new Float32Array(n);
	for (let t = 0; t < e.length; t++) r[t] = e[t];
	return r;
}
var ql = class {
	constructor(e) {
		this.texture = e, this.version = -1;
	}
}, Jl = "#version 300 es\nlayout (location = 0) in vec2 a_unitquad;\nlayout (location = 1) in vec2 a_cellpos;\nlayout (location = 2) in vec2 a_offset;\nlayout (location = 3) in vec2 a_size;\nlayout (location = 4) in float a_texpage;\nlayout (location = 5) in vec2 a_texcoord;\nlayout (location = 6) in vec2 a_texsize;\n\nuniform mat4 u_projection;\nuniform vec2 u_resolution;\n\nout vec2 v_texcoord;\nflat out int v_texpage;\n\nvoid main() {\n  vec2 zeroToOne = (a_offset / u_resolution) + a_cellpos + (a_unitquad * a_size);\n  gl_Position = u_projection * vec4(zeroToOne, 0.0, 1.0);\n  v_texpage = int(a_texpage);\n  v_texcoord = a_texcoord + a_unitquad * a_texsize;\n}";
function Yl(e) {
	let t = "";
	for (let n = 1; n < e; n++) t += ` else if (v_texpage == ${n}) { outColor = texture(u_texture[${n}], v_texcoord); }`;
	return `#version 300 es
precision lowp float;

in vec2 v_texcoord;
flat in int v_texpage;

uniform sampler2D u_texture[${e}];

out vec4 outColor;

void main() {
  if (v_texpage == 0) {
    outColor = texture(u_texture[0], v_texcoord);
  } ${t}
}`;
}
var Xl = 11, Zl = Xl * Float32Array.BYTES_PER_ELEMENT, Ql = 2, Z = 0, Q, $l = 0, eu = 0, tu = class extends rc {
	constructor(e, t, n, r) {
		super(), this._terminal = e, this._gl = t, this._dimensions = n, this._optionsService = r, this._activeBuffer = 0, this._vertices = {
			count: 0,
			attributes: /* @__PURE__ */ new Float32Array(),
			attributesBuffers: [/* @__PURE__ */ new Float32Array(), /* @__PURE__ */ new Float32Array()]
		};
		let i = this._gl;
		Dl.maxAtlasPages === void 0 && (Dl.maxAtlasPages = Math.min(32, Y(i.getParameter(i.MAX_TEXTURE_IMAGE_UNITS))), Dl.maxTextureSize = Y(i.getParameter(i.MAX_TEXTURE_SIZE))), this._program = Y(Wl(i, Jl, Yl(Dl.maxAtlasPages))), this._register(ec(() => i.deleteProgram(this._program))), this._projectionLocation = Y(i.getUniformLocation(this._program, "u_projection")), this._resolutionLocation = Y(i.getUniformLocation(this._program, "u_resolution")), this._textureLocation = Y(i.getUniformLocation(this._program, "u_texture")), this._vertexArrayObject = i.createVertexArray(), i.bindVertexArray(this._vertexArrayObject);
		let a = new Float32Array([
			0,
			0,
			1,
			0,
			0,
			1,
			1,
			1
		]), o = i.createBuffer();
		this._register(ec(() => i.deleteBuffer(o))), i.bindBuffer(i.ARRAY_BUFFER, o), i.bufferData(i.ARRAY_BUFFER, a, i.STATIC_DRAW), i.enableVertexAttribArray(0), i.vertexAttribPointer(0, 2, this._gl.FLOAT, !1, 0, 0);
		let s = new Uint8Array([
			0,
			1,
			2,
			3
		]), c = i.createBuffer();
		this._register(ec(() => i.deleteBuffer(c))), i.bindBuffer(i.ELEMENT_ARRAY_BUFFER, c), i.bufferData(i.ELEMENT_ARRAY_BUFFER, s, i.STATIC_DRAW), this._attributesBuffer = Y(i.createBuffer()), this._register(ec(() => i.deleteBuffer(this._attributesBuffer))), i.bindBuffer(i.ARRAY_BUFFER, this._attributesBuffer), i.enableVertexAttribArray(2), i.vertexAttribPointer(2, 2, i.FLOAT, !1, Zl, 0), i.vertexAttribDivisor(2, 1), i.enableVertexAttribArray(3), i.vertexAttribPointer(3, 2, i.FLOAT, !1, Zl, 2 * Float32Array.BYTES_PER_ELEMENT), i.vertexAttribDivisor(3, 1), i.enableVertexAttribArray(4), i.vertexAttribPointer(4, 1, i.FLOAT, !1, Zl, 4 * Float32Array.BYTES_PER_ELEMENT), i.vertexAttribDivisor(4, 1), i.enableVertexAttribArray(5), i.vertexAttribPointer(5, 2, i.FLOAT, !1, Zl, 5 * Float32Array.BYTES_PER_ELEMENT), i.vertexAttribDivisor(5, 1), i.enableVertexAttribArray(6), i.vertexAttribPointer(6, 2, i.FLOAT, !1, Zl, 7 * Float32Array.BYTES_PER_ELEMENT), i.vertexAttribDivisor(6, 1), i.enableVertexAttribArray(1), i.vertexAttribPointer(1, 2, i.FLOAT, !1, Zl, 9 * Float32Array.BYTES_PER_ELEMENT), i.vertexAttribDivisor(1, 1), i.useProgram(this._program);
		let l = new Int32Array(Dl.maxAtlasPages);
		for (let e = 0; e < Dl.maxAtlasPages; e++) l[e] = e;
		i.uniform1iv(this._textureLocation, l), i.uniformMatrix4fv(this._projectionLocation, !1, Ul), this._atlasTextures = [];
		for (let e = 0; e < Dl.maxAtlasPages; e++) {
			let t = new ql(Y(i.createTexture()));
			this._register(ec(() => i.deleteTexture(t.texture))), i.activeTexture(i.TEXTURE0 + e), i.bindTexture(i.TEXTURE_2D, t.texture), i.texParameteri(i.TEXTURE_2D, i.TEXTURE_WRAP_S, i.CLAMP_TO_EDGE), i.texParameteri(i.TEXTURE_2D, i.TEXTURE_WRAP_T, i.CLAMP_TO_EDGE), i.texImage2D(i.TEXTURE_2D, 0, i.RGBA, 1, 1, 0, i.RGBA, i.UNSIGNED_BYTE, new Uint8Array([
				255,
				0,
				0,
				255
			])), this._atlasTextures[e] = t;
		}
		i.enable(i.BLEND), i.blendFunc(i.SRC_ALPHA, i.ONE_MINUS_SRC_ALPHA), this.handleResize();
	}
	beginFrame() {
		return !this._atlas || this._atlas.beginFrame();
	}
	updateCell(e, t, n, r, i, a, o, s, c) {
		this._updateCell(this._vertices.attributes, e, t, n, r, i, a, o, s, c);
	}
	_updateCell(e, t, n, r, i, a, o, s, c, l) {
		Z = (n * this._terminal.cols + t) * Xl, r === 0 || r === void 0 ? e.fill(0, Z, Z + Xl - 1 - Ql) : this._atlas && (Q = s && s.length > 1 ? this._atlas.getRasterizedGlyphCombinedChar(s, i, a, o, !1, this._terminal.element) : this._atlas.getRasterizedGlyph(r, i, a, o, !1, this._terminal.element), $l = Math.floor((this._dimensions.device.cell.width - this._dimensions.device.char.width) / 2), i !== l && Q.offset.x > $l ? (eu = Q.offset.x - $l, e[Z] = -(Q.offset.x - eu) + this._dimensions.device.char.left, e[Z + 1] = -Q.offset.y + this._dimensions.device.char.top, e[Z + 2] = (Q.size.x - eu) / this._dimensions.device.canvas.width, e[Z + 3] = Q.size.y / this._dimensions.device.canvas.height, e[Z + 4] = Q.texturePage, e[Z + 5] = Q.texturePositionClipSpace.x + eu / this._atlas.pages[Q.texturePage].canvas.width, e[Z + 6] = Q.texturePositionClipSpace.y, e[Z + 7] = Q.sizeClipSpace.x - eu / this._atlas.pages[Q.texturePage].canvas.width, e[Z + 8] = Q.sizeClipSpace.y) : (e[Z] = -Q.offset.x + this._dimensions.device.char.left, e[Z + 1] = -Q.offset.y + this._dimensions.device.char.top, e[Z + 2] = Q.size.x / this._dimensions.device.canvas.width, e[Z + 3] = Q.size.y / this._dimensions.device.canvas.height, e[Z + 4] = Q.texturePage, e[Z + 5] = Q.texturePositionClipSpace.x, e[Z + 6] = Q.texturePositionClipSpace.y, e[Z + 7] = Q.sizeClipSpace.x, e[Z + 8] = Q.sizeClipSpace.y), this._optionsService.rawOptions.rescaleOverlappingGlyphs && Ec(r, c, Q.size.x, this._dimensions.device.cell.width) && (e[Z + 2] = (this._dimensions.device.cell.width - 1) / this._dimensions.device.canvas.width));
	}
	clear() {
		let e = this._terminal, t = e.cols * e.rows * Xl;
		this._vertices.count === t ? this._vertices.attributes.fill(0) : this._vertices.attributes = new Float32Array(t);
		let n = 0;
		for (; n < this._vertices.attributesBuffers.length; n++) this._vertices.count === t ? this._vertices.attributesBuffers[n].fill(0) : this._vertices.attributesBuffers[n] = new Float32Array(t);
		this._vertices.count = t, n = 0;
		for (let t = 0; t < e.rows; t++) for (let r = 0; r < e.cols; r++) this._vertices.attributes[n + 9] = r / e.cols, this._vertices.attributes[n + 10] = t / e.rows, n += Xl;
	}
	handleResize() {
		let e = this._gl;
		e.useProgram(this._program), e.viewport(0, 0, e.canvas.width, e.canvas.height), e.uniform2f(this._resolutionLocation, e.canvas.width, e.canvas.height), this.clear();
	}
	render(e) {
		if (!this._atlas) return;
		let t = this._gl;
		t.useProgram(this._program), t.bindVertexArray(this._vertexArrayObject), this._activeBuffer = (this._activeBuffer + 1) % 2;
		let n = this._vertices.attributesBuffers[this._activeBuffer], r = 0;
		for (let t = 0; t < e.lineLengths.length; t++) {
			let i = t * this._terminal.cols * Xl, a = this._vertices.attributes.subarray(i, i + e.lineLengths[t] * Xl);
			n.set(a, r), r += a.length;
		}
		t.bindBuffer(t.ARRAY_BUFFER, this._attributesBuffer), t.bufferData(t.ARRAY_BUFFER, n.subarray(0, r), t.STREAM_DRAW);
		for (let e = 0; e < this._atlas.pages.length; e++) this._atlas.pages[e].version !== this._atlasTextures[e].version && this._bindAtlasPageTexture(t, this._atlas, e);
		t.drawElementsInstanced(t.TRIANGLE_STRIP, 4, t.UNSIGNED_BYTE, 0, r / Xl);
	}
	setAtlas(e) {
		this._atlas = e;
		for (let e of this._atlasTextures) e.version = -1;
	}
	_bindAtlasPageTexture(e, t, n) {
		e.activeTexture(e.TEXTURE0 + n), e.bindTexture(e.TEXTURE_2D, this._atlasTextures[n].texture), e.texParameteri(e.TEXTURE_2D, e.TEXTURE_WRAP_S, e.CLAMP_TO_EDGE), e.texParameteri(e.TEXTURE_2D, e.TEXTURE_WRAP_T, e.CLAMP_TO_EDGE), e.texImage2D(e.TEXTURE_2D, 0, e.RGBA, e.RGBA, e.UNSIGNED_BYTE, t.pages[n].canvas), e.generateMipmap(e.TEXTURE_2D), this._atlasTextures[n].version = t.pages[n].version;
	}
	setDimensions(e) {
		this._dimensions = e;
	}
}, nu = class {
	constructor() {
		this.clear();
	}
	clear() {
		this.hasSelection = !1, this.columnSelectMode = !1, this.viewportStartRow = 0, this.viewportEndRow = 0, this.viewportCappedStartRow = 0, this.viewportCappedEndRow = 0, this.startCol = 0, this.endCol = 0, this.selectionStart = void 0, this.selectionEnd = void 0;
	}
	update(e, t, n, r = !1) {
		if (this.selectionStart = t, this.selectionEnd = n, !t || !n || t[0] === n[0] && t[1] === n[1]) {
			this.clear();
			return;
		}
		let i = e.buffers.active.ydisp, a = t[1] - i, o = n[1] - i, s = Math.max(a, 0), c = Math.min(o, e.rows - 1);
		s >= e.rows || c < 0 ? this.clear() : (this.hasSelection = !0, this.columnSelectMode = r, this.viewportStartRow = a, this.viewportEndRow = o, this.viewportCappedStartRow = s, this.viewportCappedEndRow = c, this.startCol = t[0], this.endCol = n[0]);
	}
	isCellSelected(e, t, n) {
		return this.hasSelection ? (n -= e.buffer.active.viewportY, this.columnSelectMode ? this.startCol <= this.endCol ? t >= this.startCol && n >= this.viewportCappedStartRow && t < this.endCol && n <= this.viewportCappedEndRow : t < this.startCol && n >= this.viewportCappedStartRow && t >= this.endCol && n <= this.viewportCappedEndRow : n > this.viewportStartRow && n < this.viewportEndRow || this.viewportStartRow === this.viewportEndRow && n === this.viewportStartRow && t >= this.startCol && t < this.endCol || this.viewportStartRow < this.viewportEndRow && n === this.viewportEndRow && t < this.endCol || this.viewportStartRow < this.viewportEndRow && n === this.viewportStartRow && t >= this.startCol) : !1;
	}
};
function ru() {
	return new nu();
}
var iu = 4, au = 1, ou = 2, su = 3, cu = 2147483648, lu = class {
	constructor() {
		this.cells = /* @__PURE__ */ new Uint32Array(), this.lineLengths = /* @__PURE__ */ new Uint32Array(), this.selection = ru();
	}
	resize(e, t) {
		let n = e * t * iu;
		n !== this.cells.length && (this.cells = new Uint32Array(n), this.lineLengths = new Uint32Array(t));
	}
	clear() {
		this.cells.fill(0, 0), this.lineLengths.fill(0, 0);
	}
}, uu = "#version 300 es\nlayout (location = 0) in vec2 a_position;\nlayout (location = 1) in vec2 a_size;\nlayout (location = 2) in vec4 a_color;\nlayout (location = 3) in vec2 a_unitquad;\n\nuniform mat4 u_projection;\n\nout vec4 v_color;\n\nvoid main() {\n  vec2 zeroToOne = a_position + (a_unitquad * a_size);\n  gl_Position = u_projection * vec4(zeroToOne, 0.0, 1.0);\n  v_color = a_color;\n}", du = "#version 300 es\nprecision lowp float;\n\nin vec4 v_color;\n\nout vec4 outColor;\n\nvoid main() {\n  outColor = v_color;\n}", fu = 8, pu = fu * Float32Array.BYTES_PER_ELEMENT, mu = 20 * fu, hu = class {
	constructor() {
		this.attributes = new Float32Array(mu), this.count = 0;
	}
}, gu = 0, _u = 0, vu = 0, yu = 0, bu = 0, xu = 0, Su = 0, Cu = class extends rc {
	constructor(e, t, n, r) {
		super(), this._terminal = e, this._gl = t, this._dimensions = n, this._themeService = r, this._vertices = new hu(), this._verticesCursor = new hu();
		let i = this._gl;
		this._program = Y(Wl(i, uu, du)), this._register(ec(() => i.deleteProgram(this._program))), this._projectionLocation = Y(i.getUniformLocation(this._program, "u_projection")), this._vertexArrayObject = i.createVertexArray(), i.bindVertexArray(this._vertexArrayObject);
		let a = new Float32Array([
			0,
			0,
			1,
			0,
			0,
			1,
			1,
			1
		]), o = i.createBuffer();
		this._register(ec(() => i.deleteBuffer(o))), i.bindBuffer(i.ARRAY_BUFFER, o), i.bufferData(i.ARRAY_BUFFER, a, i.STATIC_DRAW), i.enableVertexAttribArray(3), i.vertexAttribPointer(3, 2, this._gl.FLOAT, !1, 0, 0);
		let s = new Uint8Array([
			0,
			1,
			2,
			3
		]), c = i.createBuffer();
		this._register(ec(() => i.deleteBuffer(c))), i.bindBuffer(i.ELEMENT_ARRAY_BUFFER, c), i.bufferData(i.ELEMENT_ARRAY_BUFFER, s, i.STATIC_DRAW), this._attributesBuffer = Y(i.createBuffer()), this._register(ec(() => i.deleteBuffer(this._attributesBuffer))), i.bindBuffer(i.ARRAY_BUFFER, this._attributesBuffer), i.enableVertexAttribArray(0), i.vertexAttribPointer(0, 2, i.FLOAT, !1, pu, 0), i.vertexAttribDivisor(0, 1), i.enableVertexAttribArray(1), i.vertexAttribPointer(1, 2, i.FLOAT, !1, pu, 2 * Float32Array.BYTES_PER_ELEMENT), i.vertexAttribDivisor(1, 1), i.enableVertexAttribArray(2), i.vertexAttribPointer(2, 4, i.FLOAT, !1, pu, 4 * Float32Array.BYTES_PER_ELEMENT), i.vertexAttribDivisor(2, 1), this._updateCachedColors(r.colors), this._register(this._themeService.onChangeColors((e) => {
			this._updateCachedColors(e), this._updateViewportRectangle();
		}));
	}
	renderBackgrounds() {
		this._renderVertices(this._vertices);
	}
	renderCursor() {
		this._renderVertices(this._verticesCursor);
	}
	_renderVertices(e) {
		let t = this._gl;
		t.useProgram(this._program), t.bindVertexArray(this._vertexArrayObject), t.uniformMatrix4fv(this._projectionLocation, !1, Ul), t.bindBuffer(t.ARRAY_BUFFER, this._attributesBuffer), t.bufferData(t.ARRAY_BUFFER, e.attributes, t.DYNAMIC_DRAW), t.drawElementsInstanced(this._gl.TRIANGLE_STRIP, 4, t.UNSIGNED_BYTE, 0, e.count);
	}
	handleResize() {
		this._updateViewportRectangle();
	}
	setDimensions(e) {
		this._dimensions = e;
	}
	_updateCachedColors(e) {
		this._bgFloat = this._colorToFloat32Array(e.background), this._cursorFloat = this._colorToFloat32Array(e.cursor);
	}
	_updateViewportRectangle() {
		this._addRectangleFloat(this._vertices.attributes, 0, 0, 0, this._terminal.cols * this._dimensions.device.cell.width, this._terminal.rows * this._dimensions.device.cell.height, this._bgFloat);
	}
	updateBackgrounds(e) {
		let t = this._terminal, n = this._vertices, r = 1, i, a, o, s, c, l, u, d, f, p, m;
		for (i = 0; i < t.rows; i++) {
			for (o = -1, s = 0, c = 0, l = !1, a = 0; a < t.cols; a++) u = (i * t.cols + a) * iu, d = e.cells[u + au], f = e.cells[u + ou], p = !!(f & 67108864), (d !== s || f !== c && (l || p)) && ((s !== 0 || l && c !== 0) && (m = r++ * fu, this._updateRectangle(n, m, c, s, o, a, i)), o = a, s = d, c = f, l = p);
			(s !== 0 || l && c !== 0) && (m = r++ * fu, this._updateRectangle(n, m, c, s, o, t.cols, i));
		}
		n.count = r;
	}
	updateCursor(e) {
		let t = this._verticesCursor, n = e.cursor;
		if (!n || n.style === "block") {
			t.count = 0;
			return;
		}
		let r, i = 0;
		(n.style === "bar" || n.style === "outline") && (r = i++ * fu, this._addRectangleFloat(t.attributes, r, n.x * this._dimensions.device.cell.width, n.y * this._dimensions.device.cell.height, n.style === "bar" ? n.dpr * n.cursorWidth : n.dpr, this._dimensions.device.cell.height, this._cursorFloat)), (n.style === "underline" || n.style === "outline") && (r = i++ * fu, this._addRectangleFloat(t.attributes, r, n.x * this._dimensions.device.cell.width, (n.y + 1) * this._dimensions.device.cell.height - n.dpr, n.width * this._dimensions.device.cell.width, n.dpr, this._cursorFloat)), n.style === "outline" && (r = i++ * fu, this._addRectangleFloat(t.attributes, r, n.x * this._dimensions.device.cell.width, n.y * this._dimensions.device.cell.height, n.width * this._dimensions.device.cell.width, n.dpr, this._cursorFloat), r = i++ * fu, this._addRectangleFloat(t.attributes, r, (n.x + n.width) * this._dimensions.device.cell.width - n.dpr, n.y * this._dimensions.device.cell.height, n.dpr, this._dimensions.device.cell.height, this._cursorFloat)), t.count = i;
	}
	_updateRectangle(e, t, n, r, i, a, o) {
		if (n & 67108864) switch (n & 50331648) {
			case 16777216:
			case 33554432:
				gu = this._themeService.colors.ansi[n & 255].rgba;
				break;
			case 50331648:
				gu = (n & 16777215) << 8;
				break;
			default: gu = this._themeService.colors.foreground.rgba;
		}
		else switch (r & 50331648) {
			case 16777216:
			case 33554432:
				gu = this._themeService.colors.ansi[r & 255].rgba;
				break;
			case 50331648:
				gu = (r & 16777215) << 8;
				break;
			default: gu = this._themeService.colors.background.rgba;
		}
		e.attributes.length < t + 4 && (e.attributes = Kl(e.attributes, this._terminal.rows * this._terminal.cols * fu)), _u = i * this._dimensions.device.cell.width, vu = o * this._dimensions.device.cell.height, yu = (gu >> 24 & 255) / 255, bu = (gu >> 16 & 255) / 255, xu = (gu >> 8 & 255) / 255, Su = 1, this._addRectangle(e.attributes, t, _u, vu, (a - i) * this._dimensions.device.cell.width, this._dimensions.device.cell.height, yu, bu, xu, Su);
	}
	_addRectangle(e, t, n, r, i, a, o, s, c, l) {
		e[t] = n / this._dimensions.device.canvas.width, e[t + 1] = r / this._dimensions.device.canvas.height, e[t + 2] = i / this._dimensions.device.canvas.width, e[t + 3] = a / this._dimensions.device.canvas.height, e[t + 4] = o, e[t + 5] = s, e[t + 6] = c, e[t + 7] = l;
	}
	_addRectangleFloat(e, t, n, r, i, a, o) {
		e[t] = n / this._dimensions.device.canvas.width, e[t + 1] = r / this._dimensions.device.canvas.height, e[t + 2] = i / this._dimensions.device.canvas.width, e[t + 3] = a / this._dimensions.device.canvas.height, e[t + 4] = o[0], e[t + 5] = o[1], e[t + 6] = o[2], e[t + 7] = o[3];
	}
	_colorToFloat32Array(e) {
		return new Float32Array([
			(e.rgba >> 24 & 255) / 255,
			(e.rgba >> 16 & 255) / 255,
			(e.rgba >> 8 & 255) / 255,
			(e.rgba & 255) / 255
		]);
	}
}, wu = class extends rc {
	constructor(e, t, n, r, i, a, o, s) {
		super(), this._container = t, this._alpha = i, this._coreBrowserService = a, this._optionsService = o, this._themeService = s, this._deviceCharWidth = 0, this._deviceCharHeight = 0, this._deviceCellWidth = 0, this._deviceCellHeight = 0, this._deviceCharLeft = 0, this._deviceCharTop = 0, this._canvas = this._coreBrowserService.mainDocument.createElement("canvas"), this._canvas.classList.add(`xterm-${n}-layer`), this._canvas.style.zIndex = r.toString(), this._initCanvas(), this._container.appendChild(this._canvas), this._register(this._themeService.onChangeColors((t) => {
			this._refreshCharAtlas(e, t), this.reset(e);
		})), this._register(ec(() => {
			this._canvas.remove();
		}));
	}
	_initCanvas() {
		this._ctx = Y(this._canvas.getContext("2d", { alpha: this._alpha })), this._alpha || this._clearAll();
	}
	handleBlur(e) {}
	handleFocus(e) {}
	handleCursorMove(e) {}
	handleGridChanged(e, t, n) {}
	handleSelectionChanged(e, t, n, r = !1) {}
	_setTransparency(e, t) {
		if (t === this._alpha) return;
		let n = this._canvas;
		this._alpha = t, this._canvas = this._canvas.cloneNode(), this._initCanvas(), this._container.replaceChild(this._canvas, n), this._refreshCharAtlas(e, this._themeService.colors), this.handleGridChanged(e, 0, e.rows - 1);
	}
	_refreshCharAtlas(e, t) {
		this._deviceCharWidth <= 0 && this._deviceCharHeight <= 0 || (this._charAtlas = Il(e, this._optionsService.rawOptions, t, this._deviceCellWidth, this._deviceCellHeight, this._deviceCharWidth, this._deviceCharHeight, this._coreBrowserService.dpr, 2048), this._charAtlas.warmUp());
	}
	resize(e, t) {
		this._deviceCellWidth = t.device.cell.width, this._deviceCellHeight = t.device.cell.height, this._deviceCharWidth = t.device.char.width, this._deviceCharHeight = t.device.char.height, this._deviceCharLeft = t.device.char.left, this._deviceCharTop = t.device.char.top, this._canvas.width = t.device.canvas.width, this._canvas.height = t.device.canvas.height, this._canvas.style.width = `${t.css.canvas.width}px`, this._canvas.style.height = `${t.css.canvas.height}px`, this._alpha || this._clearAll(), this._refreshCharAtlas(e, this._themeService.colors);
	}
	_fillBottomLineAtCells(e, t, n = 1) {
		this._ctx.fillRect(e * this._deviceCellWidth, (t + 1) * this._deviceCellHeight - this._coreBrowserService.dpr - 1, n * this._deviceCellWidth, this._coreBrowserService.dpr);
	}
	_clearAll() {
		this._alpha ? this._ctx.clearRect(0, 0, this._canvas.width, this._canvas.height) : (this._ctx.fillStyle = this._themeService.colors.background.css, this._ctx.fillRect(0, 0, this._canvas.width, this._canvas.height));
	}
	_clearCells(e, t, n, r) {
		this._alpha ? this._ctx.clearRect(e * this._deviceCellWidth, t * this._deviceCellHeight, n * this._deviceCellWidth, r * this._deviceCellHeight) : (this._ctx.fillStyle = this._themeService.colors.background.css, this._ctx.fillRect(e * this._deviceCellWidth, t * this._deviceCellHeight, n * this._deviceCellWidth, r * this._deviceCellHeight));
	}
	_fillCharTrueColor(e, t, n, r) {
		this._ctx.font = this._getFont(e, !1, !1), this._ctx.textBaseline = Bc, this._clipCell(n, r, t.getWidth()), this._ctx.fillText(t.getChars(), n * this._deviceCellWidth + this._deviceCharLeft, r * this._deviceCellHeight + this._deviceCharTop + this._deviceCharHeight);
	}
	_clipCell(e, t, n) {
		this._ctx.beginPath(), this._ctx.rect(e * this._deviceCellWidth, t * this._deviceCellHeight, n * this._deviceCellWidth, this._deviceCellHeight), this._ctx.clip();
	}
	_getFont(e, t, n) {
		let r = t ? e.options.fontWeightBold : e.options.fontWeight;
		return `${n ? "italic" : ""} ${r} ${e.options.fontSize * this._coreBrowserService.dpr}px ${e.options.fontFamily}`;
	}
}, Tu = class extends wu {
	constructor(e, t, n, r, i, a, o) {
		super(n, e, "link", t, !0, i, a, o), this._register(r.onShowLinkUnderline((e) => this._handleShowLinkUnderline(e))), this._register(r.onHideLinkUnderline((e) => this._handleHideLinkUnderline(e)));
	}
	resize(e, t) {
		super.resize(e, t), this._state = void 0;
	}
	reset(e) {
		this._clearCurrentLink();
	}
	_clearCurrentLink() {
		if (this._state) {
			this._clearCells(this._state.x1, this._state.y1, this._state.cols - this._state.x1, 1);
			let e = this._state.y2 - this._state.y1 - 1;
			e > 0 && this._clearCells(0, this._state.y1 + 1, this._state.cols, e), this._clearCells(0, this._state.y2, this._state.x2, 1), this._state = void 0;
		}
	}
	_handleShowLinkUnderline(e) {
		if (e.fg === 257 ? this._ctx.fillStyle = this._themeService.colors.background.css : e.fg !== void 0 && Pl(e.fg) ? this._ctx.fillStyle = this._themeService.colors.ansi[e.fg].css : this._ctx.fillStyle = this._themeService.colors.foreground.css, e.y1 === e.y2) this._fillBottomLineAtCells(e.x1, e.y1, e.x2 - e.x1);
		else {
			this._fillBottomLineAtCells(e.x1, e.y1, e.cols - e.x1);
			for (let t = e.y1 + 1; t < e.y2; t++) this._fillBottomLineAtCells(0, t, e.cols);
			this._fillBottomLineAtCells(0, e.y2, e.x2);
		}
		this._state = e;
	}
	_handleHideLinkUnderline(e) {
		this._clearCurrentLink();
	}
}, Eu = typeof window == "object" ? window : globalThis, Du = class {
	constructor() {
		this.mapWindowIdToZoomLevel = /* @__PURE__ */ new Map(), this._onDidChangeZoomLevel = new X(), this.onDidChangeZoomLevel = this._onDidChangeZoomLevel.event, this.mapWindowIdToZoomFactor = /* @__PURE__ */ new Map(), this._onDidChangeFullscreen = new X(), this.onDidChangeFullscreen = this._onDidChangeFullscreen.event, this.mapWindowIdToFullScreen = /* @__PURE__ */ new Map();
	}
	getZoomLevel(e) {
		return this.mapWindowIdToZoomLevel.get(this.getWindowId(e)) ?? 0;
	}
	setZoomLevel(e, t) {
		if (this.getZoomLevel(t) === e) return;
		let n = this.getWindowId(t);
		this.mapWindowIdToZoomLevel.set(n, e), this._onDidChangeZoomLevel.fire(n);
	}
	getZoomFactor(e) {
		return this.mapWindowIdToZoomFactor.get(this.getWindowId(e)) ?? 1;
	}
	setZoomFactor(e, t) {
		this.mapWindowIdToZoomFactor.set(this.getWindowId(t), e);
	}
	setFullscreen(e, t) {
		if (this.isFullscreen(t) === e) return;
		let n = this.getWindowId(t);
		this.mapWindowIdToFullScreen.set(n, e), this._onDidChangeFullscreen.fire(n);
	}
	isFullscreen(e) {
		return !!this.mapWindowIdToFullScreen.get(this.getWindowId(e));
	}
	getWindowId(e) {
		return e.vscodeWindowId;
	}
};
Du.INSTANCE = new Du();
var Ou = Du;
function ku(e, t, n) {
	typeof t == "string" && (t = e.matchMedia(t)), t.addEventListener("change", n);
}
Ou.INSTANCE.onDidChangeZoomLevel, Ou.INSTANCE.onDidChangeFullscreen;
var Au = typeof navigator == "object" ? navigator.userAgent : "";
Au.indexOf("Firefox");
var ju = Au.indexOf("AppleWebKit") >= 0;
!(Au.indexOf("Chrome") >= 0) && Au.indexOf("Safari"), Au.indexOf("Electron/"), Au.indexOf("Android");
var Mu = !1;
if (typeof Eu.matchMedia == "function") {
	let e = Eu.matchMedia("(display-mode: standalone) or (display-mode: window-controls-overlay)"), t = Eu.matchMedia("(display-mode: fullscreen)");
	Mu = e.matches, ku(Eu, e, ({ matches: e }) => {
		Mu && t.matches || (Mu = e);
	});
}
function Nu() {
	return Mu;
}
var Pu = "en", Fu = !1, Iu = !1, Lu = !1, Ru = Pu, zu, Bu = globalThis, Vu;
typeof Bu.vscode < "u" && typeof Bu.vscode.process < "u" ? Vu = Bu.vscode.process : typeof process < "u" && typeof process?.versions?.node == "string" && (Vu = process);
var Hu = typeof Vu?.versions?.electron == "string" && Vu?.type === "renderer";
if (typeof Vu == "object") {
	Vu.platform, Vu.platform, Fu = Vu.platform === "linux", Fu && Vu.env.SNAP && Vu.env.SNAP_REVISION, Vu.env.CI || Vu.env.BUILD_ARTIFACTSTAGINGDIRECTORY, Ru = Pu;
	let e = Vu.env.VSCODE_NLS_CONFIG;
	if (e) try {
		let t = JSON.parse(e);
		t.userLocale, t.osLocale, Ru = t.resolvedLanguage || Pu, t.languagePack?.translationsConfigFile;
	} catch {}
	Iu = !0;
} else typeof navigator == "object" && !Hu ? (zu = navigator.userAgent, zu.indexOf("Windows"), zu.indexOf("Macintosh"), (zu.indexOf("Macintosh") >= 0 || zu.indexOf("iPad") >= 0 || zu.indexOf("iPhone") >= 0) && navigator.maxTouchPoints && navigator.maxTouchPoints, Fu = zu.indexOf("Linux") >= 0, zu?.indexOf("Mobi"), Lu = !0, Ru = globalThis._VSCODE_NLS_LANGUAGE || Pu, navigator.language.toLowerCase()) : console.error("Unable to resolve platform.");
var Uu = Iu;
Lu && typeof Bu.importScripts == "function" && Bu.origin;
var Wu = zu, Gu = Ru, Ku;
((e) => {
	function t() {
		return Gu;
	}
	e.value = t;
	function n() {
		return Gu.length === 2 ? Gu === "en" : Gu.length >= 3 && Gu[0] === "e" && Gu[1] === "n" && Gu[2] === "-";
	}
	e.isDefaultVariant = n;
	function r() {
		return Gu === "en";
	}
	e.isDefault = r;
})(Ku ||= {});
var qu = typeof Bu.postMessage == "function" && !Bu.importScripts;
(() => {
	if (qu) {
		let e = [];
		Bu.addEventListener("message", (t) => {
			if (t.data && t.data.vscodeScheduleAsyncWork) for (let n = 0, r = e.length; n < r; n++) {
				let r = e[n];
				if (r.id === t.data.vscodeScheduleAsyncWork) {
					e.splice(n, 1), r.callback();
					return;
				}
			}
		});
		let t = 0;
		return (n) => {
			let r = ++t;
			e.push({
				id: r,
				callback: n
			}), Bu.postMessage({ vscodeScheduleAsyncWork: r }, "*");
		};
	}
	return (e) => setTimeout(e);
})();
var Ju = !!(Wu && Wu.indexOf("Chrome") >= 0);
Wu && Wu.indexOf("Firefox"), !Ju && Wu && Wu.indexOf("Safari"), Wu && Wu.indexOf("Edg/"), Wu && Wu.indexOf("Android");
var Yu = typeof navigator == "object" ? navigator : {};
Uu || document.queryCommandSupported && document.queryCommandSupported("copy") || Yu && Yu.clipboard && Yu.clipboard.writeText, Uu || Yu && Yu.clipboard && Yu.clipboard.readText, Uu || Nu() || Yu.keyboard, "ontouchstart" in Eu || Yu.maxTouchPoints, Eu.PointerEvent && ("ontouchstart" in Eu || navigator.maxTouchPoints);
var Xu = class {
	constructor() {
		this._keyCodeToStr = [], this._strToKeyCode = Object.create(null);
	}
	define(e, t) {
		this._keyCodeToStr[e] = t, this._strToKeyCode[t.toLowerCase()] = e;
	}
	keyCodeToStr(e) {
		return this._keyCodeToStr[e];
	}
	strToKeyCode(e) {
		return this._strToKeyCode[e.toLowerCase()] || 0;
	}
}, Zu = new Xu(), Qu = new Xu(), $u = new Xu();
Array(230);
var ed;
((e) => {
	function t(e) {
		return Zu.keyCodeToStr(e);
	}
	e.toString = t;
	function n(e) {
		return Zu.strToKeyCode(e);
	}
	e.fromString = n;
	function r(e) {
		return Qu.keyCodeToStr(e);
	}
	e.toUserSettingsUS = r;
	function i(e) {
		return $u.keyCodeToStr(e);
	}
	e.toUserSettingsGeneral = i;
	function a(e) {
		return Qu.strToKeyCode(e) || $u.strToKeyCode(e);
	}
	e.fromUserSettings = a;
	function o(e) {
		if (e >= 98 && e <= 113) return null;
		switch (e) {
			case 16: return "Up";
			case 18: return "Down";
			case 15: return "Left";
			case 17: return "Right";
		}
		return Zu.keyCodeToStr(e);
	}
	e.toElectronAccelerator = o;
})(ed ||= {});
var td = Object.freeze(function(e, t) {
	let n = setTimeout(e.bind(t), 0);
	return { dispose() {
		clearTimeout(n);
	} };
}), nd;
((e) => {
	function t(t) {
		return t === e.None || t === e.Cancelled || t instanceof rd ? !0 : !t || typeof t != "object" ? !1 : typeof t.isCancellationRequested == "boolean" && typeof t.onCancellationRequested == "function";
	}
	e.isCancellationToken = t, e.None = Object.freeze({
		isCancellationRequested: !1,
		onCancellationRequested: dl.None
	}), e.Cancelled = Object.freeze({
		isCancellationRequested: !0,
		onCancellationRequested: td
	});
})(nd ||= {});
var rd = class {
	constructor() {
		this._isCancelled = !1, this._emitter = null;
	}
	cancel() {
		this._isCancelled || (this._isCancelled = !0, this._emitter && (this._emitter.fire(void 0), this.dispose()));
	}
	get isCancellationRequested() {
		return this._isCancelled;
	}
	get onCancellationRequested() {
		return this._isCancelled ? td : (this._emitter ||= new X(), this._emitter.event);
	}
	dispose() {
		this._emitter &&= (this._emitter.dispose(), null);
	}
};
(function() {
	typeof globalThis.requestIdleCallback != "function" || globalThis.cancelIdleCallback;
})();
var id;
((e) => {
	async function t(e) {
		let t, n = await Promise.all(e.map((e) => e.then((e) => e, (e) => {
			t ||= e;
		})));
		if (typeof t < "u") throw t;
		return n;
	}
	e.settled = t;
	function n(e) {
		return new Promise(async (t, n) => {
			try {
				await e(t, n);
			} catch (e) {
				n(e);
			}
		});
	}
	e.withAsyncBody = n;
})(id ||= {});
var ad = class e {
	static fromArray(t) {
		return new e((e) => {
			e.emitMany(t);
		});
	}
	static fromPromise(t) {
		return new e(async (e) => {
			e.emitMany(await t);
		});
	}
	static fromPromises(t) {
		return new e(async (e) => {
			await Promise.all(t.map(async (t) => e.emitOne(await t)));
		});
	}
	static merge(t) {
		return new e(async (e) => {
			await Promise.all(t.map(async (t) => {
				for await (let n of t) e.emitOne(n);
			}));
		});
	}
	constructor(e, t) {
		this._state = 0, this._results = [], this._error = null, this._onReturn = t, this._onStateChanged = new X(), queueMicrotask(async () => {
			let t = {
				emitOne: (e) => this.emitOne(e),
				emitMany: (e) => this.emitMany(e),
				reject: (e) => this.reject(e)
			};
			try {
				await Promise.resolve(e(t)), this.resolve();
			} catch (e) {
				this.reject(e);
			} finally {
				t.emitOne = void 0, t.emitMany = void 0, t.reject = void 0;
			}
		});
	}
	[Symbol.asyncIterator]() {
		let e = 0;
		return {
			next: async () => {
				do {
					if (this._state === 2) throw this._error;
					if (e < this._results.length) return {
						done: !1,
						value: this._results[e++]
					};
					if (this._state === 1) return {
						done: !0,
						value: void 0
					};
					await dl.toPromise(this._onStateChanged.event);
				} while (1);
			},
			return: async () => (this._onReturn?.(), {
				done: !0,
				value: void 0
			})
		};
	}
	static map(t, n) {
		return new e(async (e) => {
			for await (let r of t) e.emitOne(n(r));
		});
	}
	map(t) {
		return e.map(this, t);
	}
	static filter(t, n) {
		return new e(async (e) => {
			for await (let r of t) n(r) && e.emitOne(r);
		});
	}
	filter(t) {
		return e.filter(this, t);
	}
	static coalesce(t) {
		return e.filter(t, (e) => !!e);
	}
	coalesce() {
		return e.coalesce(this);
	}
	static async toPromise(e) {
		let t = [];
		for await (let n of e) t.push(n);
		return t;
	}
	toPromise() {
		return e.toPromise(this);
	}
	emitOne(e) {
		this._state === 0 && (this._results.push(e), this._onStateChanged.fire());
	}
	emitMany(e) {
		this._state === 0 && (this._results = this._results.concat(e), this._onStateChanged.fire());
	}
	resolve() {
		this._state === 0 && (this._state = 1, this._onStateChanged.fire());
	}
	reject(e) {
		this._state === 0 && (this._state = 2, this._error = e, this._onStateChanged.fire());
	}
};
ad.EMPTY = ad.fromArray([]);
function od(e) {
	return sd(e, 0);
}
function sd(e, t) {
	switch (typeof e) {
		case "object": return e === null ? cd(349, t) : Array.isArray(e) ? dd(e, t) : fd(e, t);
		case "string": return ud(e, t);
		case "boolean": return ld(e, t);
		case "number": return cd(e, t);
		case "undefined": return cd(937, t);
		default: return cd(617, t);
	}
}
function cd(e, t) {
	return (t << 5) - t + e | 0;
}
function ld(e, t) {
	return cd(e ? 433 : 863, t);
}
function ud(e, t) {
	t = cd(149417, t);
	for (let n = 0, r = e.length; n < r; n++) t = cd(e.charCodeAt(n), t);
	return t;
}
function dd(e, t) {
	return t = cd(104579, t), e.reduce((e, t) => sd(t, e), t);
}
function fd(e, t) {
	return t = cd(181387, t), Object.keys(e).sort().reduce((t, n) => (t = ud(n, t), sd(e[n], t)), t);
}
var { registerWindow: pd, getWindow: md, getDocument: hd, getWindows: gd, getWindowsCount: _d, getWindowId: vd, getWindowById: yd, hasWindow: bd, onDidRegisterWindow: xd, onWillUnregisterWindow: Sd, onDidUnregisterWindow: Cd } = function() {
	let e = /* @__PURE__ */ new Map(), t = {
		window: Eu,
		disposables: new nc()
	};
	e.set(Eu.vscodeWindowId, t);
	let n = new X(), r = new X(), i = new X();
	function a(n, r) {
		return (typeof n == "number" ? e.get(n) : void 0) ?? (r ? t : void 0);
	}
	return {
		onDidRegisterWindow: n.event,
		onWillUnregisterWindow: i.event,
		onDidUnregisterWindow: r.event,
		registerWindow(t) {
			if (e.has(t.vscodeWindowId)) return rc.None;
			let a = new nc(), o = {
				window: t,
				disposables: a.add(new nc())
			};
			return e.set(t.vscodeWindowId, o), a.add(ec(() => {
				e.delete(t.vscodeWindowId), r.fire(t);
			})), a.add(Td(t, Dd.BEFORE_UNLOAD, () => {
				i.fire(t);
			})), n.fire(o), a;
		},
		getWindows() {
			return e.values();
		},
		getWindowsCount() {
			return e.size;
		},
		getWindowId(e) {
			return e.vscodeWindowId;
		},
		hasWindow(t) {
			return e.has(t);
		},
		getWindowById: a,
		getWindow(e) {
			let t = e;
			if (t?.ownerDocument?.defaultView) return t.ownerDocument.defaultView.window;
			let n = e;
			return n?.view ? n.view.window : Eu;
		},
		getDocument(e) {
			return md(e).document;
		}
	};
}(), wd = class {
	constructor(e, t, n, r) {
		this._node = e, this._type = t, this._handler = n, this._options = r || !1, this._node.addEventListener(this._type, this._handler, this._options);
	}
	dispose() {
		this._handler &&= (this._node.removeEventListener(this._type, this._handler, this._options), this._node = null, null);
	}
};
function Td(e, t, n, r) {
	return new wd(e, t, n, r);
}
var Ed = class e {
	constructor(e, t) {
		this.width = e, this.height = t;
	}
	with(t = this.width, n = this.height) {
		return t !== this.width || n !== this.height ? new e(t, n) : this;
	}
	static is(e) {
		return typeof e == "object" && typeof e.height == "number" && typeof e.width == "number";
	}
	static lift(t) {
		return t instanceof e ? t : new e(t.width, t.height);
	}
	static equals(e, t) {
		return e === t ? !0 : !e || !t ? !1 : e.width === t.width && e.height === t.height;
	}
};
Ed.None = new Ed(0, 0), new class {
	constructor() {
		this.mutationObservers = /* @__PURE__ */ new Map();
	}
	observe(e, t, n) {
		let r = this.mutationObservers.get(e);
		r || (r = /* @__PURE__ */ new Map(), this.mutationObservers.set(e, r));
		let i = od(n), a = r.get(i);
		if (a) a.users += 1;
		else {
			let o = new X(), s = new MutationObserver((e) => o.fire(e));
			s.observe(e, n);
			let c = a = {
				users: 1,
				observer: s,
				onDidMutate: o.event
			};
			t.add(ec(() => {
				--c.users, c.users === 0 && (o.dispose(), s.disconnect(), r?.delete(i), r?.size === 0 && this.mutationObservers.delete(e));
			})), r.set(i, a);
		}
		return a.onDidMutate;
	}
}();
var Dd = {
	CLICK: "click",
	AUXCLICK: "auxclick",
	DBLCLICK: "dblclick",
	MOUSE_UP: "mouseup",
	MOUSE_DOWN: "mousedown",
	MOUSE_OVER: "mouseover",
	MOUSE_MOVE: "mousemove",
	MOUSE_OUT: "mouseout",
	MOUSE_ENTER: "mouseenter",
	MOUSE_LEAVE: "mouseleave",
	MOUSE_WHEEL: "wheel",
	POINTER_UP: "pointerup",
	POINTER_DOWN: "pointerdown",
	POINTER_MOVE: "pointermove",
	POINTER_LEAVE: "pointerleave",
	CONTEXT_MENU: "contextmenu",
	WHEEL: "wheel",
	KEY_DOWN: "keydown",
	KEY_PRESS: "keypress",
	KEY_UP: "keyup",
	LOAD: "load",
	BEFORE_UNLOAD: "beforeunload",
	UNLOAD: "unload",
	PAGE_SHOW: "pageshow",
	PAGE_HIDE: "pagehide",
	PASTE: "paste",
	ABORT: "abort",
	ERROR: "error",
	RESIZE: "resize",
	SCROLL: "scroll",
	FULLSCREEN_CHANGE: "fullscreenchange",
	WK_FULLSCREEN_CHANGE: "webkitfullscreenchange",
	SELECT: "select",
	CHANGE: "change",
	SUBMIT: "submit",
	RESET: "reset",
	FOCUS: "focus",
	FOCUS_IN: "focusin",
	FOCUS_OUT: "focusout",
	BLUR: "blur",
	INPUT: "input",
	STORAGE: "storage",
	DRAG_START: "dragstart",
	DRAG: "drag",
	DRAG_ENTER: "dragenter",
	DRAG_LEAVE: "dragleave",
	DRAG_OVER: "dragover",
	DROP: "drop",
	DRAG_END: "dragend",
	ANIMATION_START: ju ? "webkitAnimationStart" : "animationstart",
	ANIMATION_END: ju ? "webkitAnimationEnd" : "animationend",
	ANIMATION_ITERATION: ju ? "webkitAnimationIteration" : "animationiteration"
}, Od = class extends rc {
	constructor(e, t, n, r, i, a, o, s, c) {
		super(), this._terminal = e, this._characterJoinerService = t, this._charSizeService = n, this._coreBrowserService = r, this._coreService = i, this._decorationService = a, this._optionsService = o, this._themeService = s, this._cursorBlinkStateManager = new ic(), this._charAtlasDisposable = this._register(new ic()), this._observerDisposable = this._register(new ic()), this._model = new lu(), this._workCell = new Hl(), this._workCell2 = new Hl(), this._rectangleRenderer = this._register(new ic()), this._glyphRenderer = this._register(new ic()), this._onChangeTextureAtlas = this._register(new X()), this.onChangeTextureAtlas = this._onChangeTextureAtlas.event, this._onAddTextureAtlasCanvas = this._register(new X()), this.onAddTextureAtlasCanvas = this._onAddTextureAtlasCanvas.event, this._onRemoveTextureAtlasCanvas = this._register(new X()), this.onRemoveTextureAtlasCanvas = this._onRemoveTextureAtlasCanvas.event, this._onRequestRedraw = this._register(new X()), this.onRequestRedraw = this._onRequestRedraw.event, this._onContextLoss = this._register(new X()), this.onContextLoss = this._onContextLoss.event, this._canvas = this._coreBrowserService.mainDocument.createElement("canvas");
		let l = {
			antialias: !1,
			depth: !1,
			preserveDrawingBuffer: c
		};
		if (this._gl = this._canvas.getContext("webgl2", l), !this._gl) throw Error("WebGL2 not supported " + this._gl);
		this._register(this._themeService.onChangeColors(() => this._handleColorChange())), this._cellColorResolver = new Rc(this._terminal, this._optionsService, this._model.selection, this._decorationService, this._coreBrowserService, this._themeService), this._core = this._terminal._core, this._renderLayers = [new Tu(this._core.screenElement, 2, this._terminal, this._core.linkifier, this._coreBrowserService, o, this._themeService)], this.dimensions = Oc(), this._devicePixelRatio = this._coreBrowserService.dpr, this._updateDimensions(), this._updateCursorBlink(), this._register(o.onOptionChange(() => this._handleOptionsChanged())), this._deviceMaxTextureSize = this._gl.getParameter(this._gl.MAX_TEXTURE_SIZE), this._register(Td(this._canvas, "webglcontextlost", (e) => {
			console.log("webglcontextlost event received"), e.preventDefault(), this._contextRestorationTimeout = setTimeout(() => {
				this._contextRestorationTimeout = void 0, console.warn("webgl context not restored; firing onContextLoss"), this._onContextLoss.fire(e);
			}, 3e3);
		})), this._register(Td(this._canvas, "webglcontextrestored", (e) => {
			console.warn("webglcontextrestored event received"), clearTimeout(this._contextRestorationTimeout), this._contextRestorationTimeout = void 0, Ll(this._terminal), this._initializeWebGLState(), this._requestRedrawViewport();
		})), this._observerDisposable.value = Bl(this._canvas, this._coreBrowserService.window, (e, t) => this._setCanvasDevicePixelDimensions(e, t)), this._register(this._coreBrowserService.onWindowChange((e) => {
			this._observerDisposable.value = Bl(this._canvas, e, (e, t) => this._setCanvasDevicePixelDimensions(e, t));
		})), this._core.screenElement.appendChild(this._canvas), [this._rectangleRenderer.value, this._glyphRenderer.value] = this._initializeWebGLState(), this._isAttached = this._core.screenElement.isConnected, this._register(ec(() => {
			for (let e of this._renderLayers) e.dispose();
			this._canvas.parentElement?.removeChild(this._canvas), Ll(this._terminal);
		}));
	}
	get textureAtlas() {
		return this._charAtlas?.pages[0].canvas;
	}
	_handleColorChange() {
		this._refreshCharAtlas(), this._clearModel(!0);
	}
	handleDevicePixelRatioChange() {
		this._devicePixelRatio !== this._coreBrowserService.dpr && (this._devicePixelRatio = this._coreBrowserService.dpr, this.handleResize(this._terminal.cols, this._terminal.rows));
	}
	handleResize(e, t) {
		this._updateDimensions(), this._model.resize(this._terminal.cols, this._terminal.rows);
		for (let e of this._renderLayers) e.resize(this._terminal, this.dimensions);
		this._canvas.width = this.dimensions.device.canvas.width, this._canvas.height = this.dimensions.device.canvas.height, this._canvas.style.width = `${this.dimensions.css.canvas.width}px`, this._canvas.style.height = `${this.dimensions.css.canvas.height}px`, this._core.screenElement.style.width = `${this.dimensions.css.canvas.width}px`, this._core.screenElement.style.height = `${this.dimensions.css.canvas.height}px`, this._rectangleRenderer.value?.setDimensions(this.dimensions), this._rectangleRenderer.value?.handleResize(), this._glyphRenderer.value?.setDimensions(this.dimensions), this._glyphRenderer.value?.handleResize(), this._refreshCharAtlas(), this._clearModel(!1);
	}
	handleCharSizeChanged() {
		this.handleResize(this._terminal.cols, this._terminal.rows);
	}
	handleBlur() {
		for (let e of this._renderLayers) e.handleBlur(this._terminal);
		this._cursorBlinkStateManager.value?.pause(), this._requestRedrawViewport();
	}
	handleFocus() {
		for (let e of this._renderLayers) e.handleFocus(this._terminal);
		this._cursorBlinkStateManager.value?.resume(), this._requestRedrawViewport();
	}
	handleSelectionChanged(e, t, n) {
		for (let r of this._renderLayers) r.handleSelectionChanged(this._terminal, e, t, n);
		this._model.selection.update(this._core, e, t, n), this._requestRedrawViewport();
	}
	handleCursorMove() {
		for (let e of this._renderLayers) e.handleCursorMove(this._terminal);
		this._cursorBlinkStateManager.value?.restartBlinkAnimation();
	}
	_handleOptionsChanged() {
		this._updateDimensions(), this._refreshCharAtlas(), this._updateCursorBlink();
	}
	_initializeWebGLState() {
		return this._rectangleRenderer.value = new Cu(this._terminal, this._gl, this.dimensions, this._themeService), this._glyphRenderer.value = new tu(this._terminal, this._gl, this.dimensions, this._optionsService), this.handleCharSizeChanged(), [this._rectangleRenderer.value, this._glyphRenderer.value];
	}
	_refreshCharAtlas() {
		if (this.dimensions.device.char.width <= 0 && this.dimensions.device.char.height <= 0) {
			this._isAttached = !1;
			return;
		}
		let e = Il(this._terminal, this._optionsService.rawOptions, this._themeService.colors, this.dimensions.device.cell.width, this.dimensions.device.cell.height, this.dimensions.device.char.width, this.dimensions.device.char.height, this._coreBrowserService.dpr, this._deviceMaxTextureSize);
		this._charAtlas !== e && (this._onChangeTextureAtlas.fire(e.pages[0].canvas), this._charAtlasDisposable.value = $s(dl.forward(e.onAddTextureAtlasCanvas, this._onAddTextureAtlasCanvas), dl.forward(e.onRemoveTextureAtlasCanvas, this._onRemoveTextureAtlasCanvas))), this._charAtlas = e, this._charAtlas.warmUp(), this._glyphRenderer.value?.setAtlas(this._charAtlas);
	}
	_clearModel(e) {
		this._model.clear(), e && this._glyphRenderer.value?.clear();
	}
	clearTextureAtlas() {
		this._charAtlas?.clearTexture(), this._clearModel(!0), this._requestRedrawViewport();
	}
	clear() {
		this._clearModel(!0);
		for (let e of this._renderLayers) e.reset(this._terminal);
		this._cursorBlinkStateManager.value?.restartBlinkAnimation(), this._updateCursorBlink();
	}
	renderRows(e, t) {
		if (!this._isAttached) {
			if (this._core.screenElement?.isConnected && this._charSizeService.width && this._charSizeService.height) this._updateDimensions(), this._refreshCharAtlas(), this._isAttached = !0;
			else return;
		}
		for (let n of this._renderLayers) n.handleGridChanged(this._terminal, e, t);
		!this._glyphRenderer.value || !this._rectangleRenderer.value || (this._glyphRenderer.value.beginFrame() ? (this._clearModel(!0), this._updateModel(0, this._terminal.rows - 1)) : this._updateModel(e, t), this._rectangleRenderer.value.renderBackgrounds(), this._glyphRenderer.value.render(this._model), (!this._cursorBlinkStateManager.value || this._cursorBlinkStateManager.value.isCursorVisible) && this._rectangleRenderer.value.renderCursor());
	}
	_updateCursorBlink() {
		this._coreService.decPrivateModes.cursorBlink ?? this._terminal.options.cursorBlink ? this._cursorBlinkStateManager.value = new zl(() => {
			this._requestRedrawCursor();
		}, this._coreBrowserService) : this._cursorBlinkStateManager.clear(), this._requestRedrawCursor();
	}
	_updateModel(e, t) {
		let n = this._core, r = this._workCell, i, a, o, s, c, l, u = 0, d = !0, f, p, m, h, g, _, v, y, ee;
		e = Ad(e, n.rows - 1, 0), t = Ad(t, n.rows - 1, 0);
		let te = this._coreService.decPrivateModes.cursorStyle ?? n.options.cursorStyle ?? "block", ne = this._terminal.buffer.active.baseY + this._terminal.buffer.active.cursorY, re = ne - n.buffer.ydisp, ie = Math.min(this._terminal.buffer.active.cursorX, n.cols - 1), ae = -1, oe = this._coreService.isCursorInitialized && !this._coreService.isCursorHidden && (!this._cursorBlinkStateManager.value || this._cursorBlinkStateManager.value.isCursorVisible);
		this._model.cursor = void 0;
		let b = !1;
		for (a = e; a <= t; a++) for (o = a + n.buffer.ydisp, s = n.buffer.lines.get(o), this._model.lineLengths[a] = 0, m = ne === o, u = 0, c = this._characterJoinerService.getJoinedCharacters(o), y = 0; y < n.cols; y++) {
			if (i = this._cellColorResolver.result.bg, s.loadCell(y, r), y === 0 && (i = this._cellColorResolver.result.bg), l = !1, d = y >= u, f = y, c.length > 0 && y === c[0][0] && d) {
				p = c.shift();
				let e = this._model.selection.isCellSelected(this._terminal, p[0], o);
				for (v = p[0] + 1; v < p[1]; v++) d &&= e === this._model.selection.isCellSelected(this._terminal, v, o);
				d &&= !m || ie < p[0] || ie >= p[1], d ? (l = !0, r = new kd(r, s.translateToString(!0, p[0], p[1]), p[1] - p[0]), f = p[1] - 1) : u = p[1];
			}
			if (h = r.getChars(), g = r.getCode(), v = (a * n.cols + y) * iu, this._cellColorResolver.resolve(r, y, o, this.dimensions.device.cell.width), oe && o === ne && (y === ie && (this._model.cursor = {
				x: ie,
				y: re,
				width: r.getWidth(),
				style: this._coreBrowserService.isFocused ? te : n.options.cursorInactiveStyle,
				cursorWidth: n.options.cursorWidth,
				dpr: this._devicePixelRatio
			}, ae = ie + r.getWidth() - 1), y >= ie && y <= ae && (this._coreBrowserService.isFocused && te === "block" || this._coreBrowserService.isFocused === !1 && n.options.cursorInactiveStyle === "block") && (this._cellColorResolver.result.fg = 50331648 | this._themeService.colors.cursorAccent.rgba >> 8 & 16777215, this._cellColorResolver.result.bg = 50331648 | this._themeService.colors.cursor.rgba >> 8 & 16777215)), g !== 0 && (this._model.lineLengths[a] = y + 1), (this._model.cells[v] !== g || this._model.cells[v + au] !== this._cellColorResolver.result.bg || this._model.cells[v + ou] !== this._cellColorResolver.result.fg || this._model.cells[v + su] !== this._cellColorResolver.result.ext) && (b = !0, h.length > 1 && (g |= cu), this._model.cells[v] = g, this._model.cells[v + au] = this._cellColorResolver.result.bg, this._model.cells[v + ou] = this._cellColorResolver.result.fg, this._model.cells[v + su] = this._cellColorResolver.result.ext, _ = r.getWidth(), this._glyphRenderer.value.updateCell(y, a, g, this._cellColorResolver.result.bg, this._cellColorResolver.result.fg, this._cellColorResolver.result.ext, h, _, i), l)) {
				for (r = this._workCell, y++; y <= f; y++) ee = (a * n.cols + y) * iu, this._glyphRenderer.value.updateCell(y, a, 0, 0, 0, 0, fc, 0, 0), this._model.cells[ee] = 0, this._model.cells[ee + au] = this._cellColorResolver.result.bg, this._model.cells[ee + ou] = this._cellColorResolver.result.fg, this._model.cells[ee + su] = this._cellColorResolver.result.ext;
				y--;
			}
		}
		b && this._rectangleRenderer.value.updateBackgrounds(this._model), this._rectangleRenderer.value.updateCursor(this._model);
	}
	_updateDimensions() {
		!this._charSizeService.width || !this._charSizeService.height || (this.dimensions.device.char.width = Math.floor(this._charSizeService.width * this._devicePixelRatio), this.dimensions.device.char.height = Math.ceil(this._charSizeService.height * this._devicePixelRatio), this.dimensions.device.cell.height = Math.floor(this.dimensions.device.char.height * this._optionsService.rawOptions.lineHeight), this.dimensions.device.char.top = this._optionsService.rawOptions.lineHeight === 1 ? 0 : Math.round((this.dimensions.device.cell.height - this.dimensions.device.char.height) / 2), this.dimensions.device.cell.width = this.dimensions.device.char.width + Math.round(this._optionsService.rawOptions.letterSpacing), this.dimensions.device.char.left = Math.floor(this._optionsService.rawOptions.letterSpacing / 2), this.dimensions.device.canvas.height = this._terminal.rows * this.dimensions.device.cell.height, this.dimensions.device.canvas.width = this._terminal.cols * this.dimensions.device.cell.width, this.dimensions.css.canvas.height = Math.round(this.dimensions.device.canvas.height / this._devicePixelRatio), this.dimensions.css.canvas.width = Math.round(this.dimensions.device.canvas.width / this._devicePixelRatio), this.dimensions.css.cell.height = this.dimensions.device.cell.height / this._devicePixelRatio, this.dimensions.css.cell.width = this.dimensions.device.cell.width / this._devicePixelRatio);
	}
	_setCanvasDevicePixelDimensions(e, t) {
		this._canvas.width === e && this._canvas.height === t || (this._canvas.width = e, this._canvas.height = t, this._requestRedrawViewport());
	}
	_requestRedrawViewport() {
		this._onRequestRedraw.fire({
			start: 0,
			end: this._terminal.rows - 1
		});
	}
	_requestRedrawCursor() {
		let e = this._terminal.buffer.active.cursorY;
		this._onRequestRedraw.fire({
			start: e,
			end: e
		});
	}
}, kd = class extends ol {
	constructor(e, t, n) {
		super(), this.content = 0, this.combinedData = "", this.fg = e.fg, this.bg = e.bg, this.combinedData = t, this._width = n;
	}
	isCombined() {
		return 2097152;
	}
	getWidth() {
		return this._width;
	}
	getChars() {
		return this.combinedData;
	}
	getCode() {
		return 2097151;
	}
	setFromCharData(e) {
		throw Error("not implemented");
	}
	getAsCharData() {
		return [
			this.fg,
			this.getChars(),
			this.getWidth(),
			this.getCode()
		];
	}
};
function Ad(e, t, n = 0) {
	return Math.max(Math.min(e, t), n);
}
var jd = "di$target", Md = "di$dependencies", Nd = /* @__PURE__ */ new Map();
function Pd(e) {
	if (Nd.has(e)) return Nd.get(e);
	let t = function(e, n, r) {
		if (arguments.length !== 3) throw Error("@IServiceName-decorator can only be used to decorate a parameter");
		Fd(t, e, r);
	};
	return t._id = e, Nd.set(e, t), t;
}
function Fd(e, t, n) {
	t[jd] === t ? t[Md].push({
		id: e,
		index: n
	}) : (t[Md] = [{
		id: e,
		index: n
	}], t[jd] = t);
}
Pd("BufferService"), Pd("CoreMouseService"), Pd("CoreService"), Pd("CharsetService"), Pd("InstantiationService"), Pd("LogService");
var Id = Pd("OptionsService");
Pd("OscLinkService"), Pd("UnicodeService"), Pd("DecorationService");
var Ld = {
	trace: 0,
	debug: 1,
	info: 2,
	warn: 3,
	error: 4,
	off: 5
}, Rd = "xterm.js: ", zd = class extends rc {
	constructor(e) {
		super(), this._optionsService = e, this._logLevel = 5, this._updateLogLevel(), this._register(this._optionsService.onSpecificOptionChange("logLevel", () => this._updateLogLevel())), Bd = this;
	}
	get logLevel() {
		return this._logLevel;
	}
	_updateLogLevel() {
		this._logLevel = Ld[this._optionsService.rawOptions.logLevel];
	}
	_evalLazyOptionalParams(e) {
		for (let t = 0; t < e.length; t++) typeof e[t] == "function" && (e[t] = e[t]());
	}
	_log(e, t, n) {
		this._evalLazyOptionalParams(n), e.call(console, (this._optionsService.options.logger ? "" : Rd) + t, ...n);
	}
	trace(e, ...t) {
		this._logLevel <= 0 && this._log(this._optionsService.options.logger?.trace.bind(this._optionsService.options.logger) ?? console.log, e, t);
	}
	debug(e, ...t) {
		this._logLevel <= 1 && this._log(this._optionsService.options.logger?.debug.bind(this._optionsService.options.logger) ?? console.log, e, t);
	}
	info(e, ...t) {
		this._logLevel <= 2 && this._log(this._optionsService.options.logger?.info.bind(this._optionsService.options.logger) ?? console.info, e, t);
	}
	warn(e, ...t) {
		this._logLevel <= 3 && this._log(this._optionsService.options.logger?.warn.bind(this._optionsService.options.logger) ?? console.warn, e, t);
	}
	error(e, ...t) {
		this._logLevel <= 4 && this._log(this._optionsService.options.logger?.error.bind(this._optionsService.options.logger) ?? console.error, e, t);
	}
};
zd = Is([Ls(0, Id)], zd);
var Bd, Vd = class extends rc {
	constructor(e) {
		if (uc && dc() < 16 && !document.createElement("canvas").getContext("webgl2", {
			antialias: !1,
			depth: !1,
			preserveDrawingBuffer: !0
		})) throw Error("Webgl2 is only supported on Safari 16 and above");
		super(), this._preserveDrawingBuffer = e, this._onChangeTextureAtlas = this._register(new X()), this.onChangeTextureAtlas = this._onChangeTextureAtlas.event, this._onAddTextureAtlasCanvas = this._register(new X()), this.onAddTextureAtlasCanvas = this._onAddTextureAtlasCanvas.event, this._onRemoveTextureAtlasCanvas = this._register(new X()), this.onRemoveTextureAtlasCanvas = this._onRemoveTextureAtlasCanvas.event, this._onContextLoss = this._register(new X()), this.onContextLoss = this._onContextLoss.event;
	}
	activate(e) {
		let t = e._core;
		if (!e.element) {
			this._register(t.onWillOpen(() => this.activate(e)));
			return;
		}
		this._terminal = e;
		let n = t.coreService, r = t.optionsService, i = t, a = i._renderService, o = i._characterJoinerService, s = i._charSizeService, c = i._coreBrowserService, l = i._decorationService;
		i._logService;
		let u = i._themeService;
		this._renderer = this._register(new Od(e, o, s, c, n, l, r, u, this._preserveDrawingBuffer)), this._register(dl.forward(this._renderer.onContextLoss, this._onContextLoss)), this._register(dl.forward(this._renderer.onChangeTextureAtlas, this._onChangeTextureAtlas)), this._register(dl.forward(this._renderer.onAddTextureAtlasCanvas, this._onAddTextureAtlasCanvas)), this._register(dl.forward(this._renderer.onRemoveTextureAtlasCanvas, this._onRemoveTextureAtlasCanvas)), a.setRenderer(this._renderer), this._register(ec(() => {
			if (this._terminal._core._store._isDisposed) return;
			let t = this._terminal._core._renderService;
			t.setRenderer(this._terminal._core._createRenderer()), t.handleResize(e.cols, e.rows);
		}));
	}
	get textureAtlas() {
		return this._renderer?.textureAtlas;
	}
	clearTextureAtlas() {
		this._renderer?.clearTextureAtlas();
	}
}, Hd = [
	[768, 879],
	[1155, 1158],
	[1160, 1161],
	[1425, 1469],
	[1471, 1471],
	[1473, 1474],
	[1476, 1477],
	[1479, 1479],
	[1536, 1539],
	[1552, 1557],
	[1611, 1630],
	[1648, 1648],
	[1750, 1764],
	[1767, 1768],
	[1770, 1773],
	[1807, 1807],
	[1809, 1809],
	[1840, 1866],
	[1958, 1968],
	[2027, 2035],
	[2305, 2306],
	[2364, 2364],
	[2369, 2376],
	[2381, 2381],
	[2385, 2388],
	[2402, 2403],
	[2433, 2433],
	[2492, 2492],
	[2497, 2500],
	[2509, 2509],
	[2530, 2531],
	[2561, 2562],
	[2620, 2620],
	[2625, 2626],
	[2631, 2632],
	[2635, 2637],
	[2672, 2673],
	[2689, 2690],
	[2748, 2748],
	[2753, 2757],
	[2759, 2760],
	[2765, 2765],
	[2786, 2787],
	[2817, 2817],
	[2876, 2876],
	[2879, 2879],
	[2881, 2883],
	[2893, 2893],
	[2902, 2902],
	[2946, 2946],
	[3008, 3008],
	[3021, 3021],
	[3134, 3136],
	[3142, 3144],
	[3146, 3149],
	[3157, 3158],
	[3260, 3260],
	[3263, 3263],
	[3270, 3270],
	[3276, 3277],
	[3298, 3299],
	[3393, 3395],
	[3405, 3405],
	[3530, 3530],
	[3538, 3540],
	[3542, 3542],
	[3633, 3633],
	[3636, 3642],
	[3655, 3662],
	[3761, 3761],
	[3764, 3769],
	[3771, 3772],
	[3784, 3789],
	[3864, 3865],
	[3893, 3893],
	[3895, 3895],
	[3897, 3897],
	[3953, 3966],
	[3968, 3972],
	[3974, 3975],
	[3984, 3991],
	[3993, 4028],
	[4038, 4038],
	[4141, 4144],
	[4146, 4146],
	[4150, 4151],
	[4153, 4153],
	[4184, 4185],
	[4448, 4607],
	[4959, 4959],
	[5906, 5908],
	[5938, 5940],
	[5970, 5971],
	[6002, 6003],
	[6068, 6069],
	[6071, 6077],
	[6086, 6086],
	[6089, 6099],
	[6109, 6109],
	[6155, 6157],
	[6313, 6313],
	[6432, 6434],
	[6439, 6440],
	[6450, 6450],
	[6457, 6459],
	[6679, 6680],
	[6912, 6915],
	[6964, 6964],
	[6966, 6970],
	[6972, 6972],
	[6978, 6978],
	[7019, 7027],
	[7616, 7626],
	[7678, 7679],
	[8203, 8207],
	[8234, 8238],
	[8288, 8291],
	[8298, 8303],
	[8400, 8431],
	[12330, 12335],
	[12441, 12442],
	[43014, 43014],
	[43019, 43019],
	[43045, 43046],
	[64286, 64286],
	[65024, 65039],
	[65056, 65059],
	[65279, 65279],
	[65529, 65531]
], Ud = [
	[68097, 68099],
	[68101, 68102],
	[68108, 68111],
	[68152, 68154],
	[68159, 68159],
	[119143, 119145],
	[119155, 119170],
	[119173, 119179],
	[119210, 119213],
	[119362, 119364],
	[917505, 917505],
	[917536, 917631],
	[917760, 917999]
], $;
function Wd(e, t) {
	let n = 0, r = t.length - 1, i;
	if (e < t[0][0] || e > t[r][1]) return !1;
	for (; r >= n;) if (i = n + r >> 1, e > t[i][1]) n = i + 1;
	else if (e < t[i][0]) r = i - 1;
	else return !0;
	return !1;
}
var Gd = class {
	constructor() {
		if (this.version = "6", !$) {
			$ = /* @__PURE__ */ new Uint8Array(65536), $.fill(1), $[0] = 0, $.fill(0, 1, 32), $.fill(0, 127, 160), $.fill(2, 4352, 4448), $[9001] = 2, $[9002] = 2, $.fill(2, 11904, 42192), $[12351] = 1, $.fill(2, 44032, 55204), $.fill(2, 63744, 64256), $.fill(2, 65040, 65050), $.fill(2, 65072, 65136), $.fill(2, 65280, 65377), $.fill(2, 65504, 65511);
			for (let e = 0; e < Hd.length; ++e) $.fill(0, Hd[e][0], Hd[e][1] + 1);
		}
	}
	wcwidth(e) {
		return e < 32 ? 0 : e < 127 ? 1 : e < 65536 ? $[e] : Wd(e, Ud) ? 0 : e >= 131072 && e <= 196605 || e >= 196608 && e <= 262141 ? 2 : 1;
	}
	charProperties(e, t) {
		let n = this.wcwidth(e), r = n === 0 && t !== 0;
		if (r) {
			let e = Af.extractWidth(t);
			e === 0 ? r = !1 : e > n && (n = e);
		}
		return Af.createPropertyValue(0, n, r);
	}
}, Kd = new class {
	constructor() {
		this.listeners = [], this.unexpectedErrorHandler = function(e) {
			setTimeout(() => {
				throw e.stack ? Zd.isErrorNoTelemetry(e) ? new Zd(e.message + "\n\n" + e.stack) : /* @__PURE__ */ Error(e.message + "\n\n" + e.stack) : e;
			}, 0);
		};
	}
	addListener(e) {
		return this.listeners.push(e), () => {
			this._removeListener(e);
		};
	}
	emit(e) {
		this.listeners.forEach((t) => {
			t(e);
		});
	}
	_removeListener(e) {
		this.listeners.splice(this.listeners.indexOf(e), 1);
	}
	setUnexpectedErrorHandler(e) {
		this.unexpectedErrorHandler = e;
	}
	getUnexpectedErrorHandler() {
		return this.unexpectedErrorHandler;
	}
	onUnexpectedError(e) {
		this.unexpectedErrorHandler(e), this.emit(e);
	}
	onUnexpectedExternalError(e) {
		this.unexpectedErrorHandler(e);
	}
}();
function qd(e) {
	Yd(e) || Kd.onUnexpectedError(e);
}
var Jd = "Canceled";
function Yd(e) {
	return e instanceof Xd || e instanceof Error && e.name === Jd && e.message === Jd;
}
var Xd = class extends Error {
	constructor() {
		super(Jd), this.name = this.message;
	}
}, Zd = class e extends Error {
	constructor(e) {
		super(e), this.name = "CodeExpectedError";
	}
	static fromError(t) {
		if (t instanceof e) return t;
		let n = new e();
		return n.message = t.message, n.stack = t.stack, n;
	}
	static isErrorNoTelemetry(e) {
		return e.name === "CodeExpectedError";
	}
};
function Qd(e, t) {
	let n = this, r = !1, i;
	return function() {
		if (r) return i;
		if (r = !0, t) try {
			i = e.apply(n, arguments);
		} finally {
			t();
		}
		else i = e.apply(n, arguments);
		return i;
	};
}
var $d;
((e) => {
	function t(e) {
		return e < 0;
	}
	e.isLessThan = t;
	function n(e) {
		return e <= 0;
	}
	e.isLessThanOrEqual = n;
	function r(e) {
		return e > 0;
	}
	e.isGreaterThan = r;
	function i(e) {
		return e === 0;
	}
	e.isNeitherLessOrGreaterThan = i, e.greaterThan = 1, e.lessThan = -1, e.neitherLessOrGreaterThan = 0;
})($d ||= {});
var ef = class e {
	constructor(e) {
		this.iterate = e;
	}
	forEach(e) {
		this.iterate((t) => (e(t), !0));
	}
	toArray() {
		let e = [];
		return this.iterate((t) => (e.push(t), !0)), e;
	}
	filter(t) {
		return new e((e) => this.iterate((n) => !t(n) || e(n)));
	}
	map(t) {
		return new e((e) => this.iterate((n) => e(t(n))));
	}
	some(e) {
		let t = !1;
		return this.iterate((n) => (t = e(n), !t)), t;
	}
	findFirst(e) {
		let t;
		return this.iterate((n) => !e(n) || (t = n, !1)), t;
	}
	findLast(e) {
		let t;
		return this.iterate((n) => (e(n) && (t = n), !0)), t;
	}
	findLastMaxBy(e) {
		let t, n = !0;
		return this.iterate((r) => ((n || $d.isGreaterThan(e(r, t))) && (n = !1, t = r), !0)), t;
	}
};
ef.empty = new ef((e) => {});
var tf;
((e) => {
	function t(e) {
		return e && typeof e == "object" && typeof e[Symbol.iterator] == "function";
	}
	e.is = t;
	let n = Object.freeze([]);
	function r() {
		return n;
	}
	e.empty = r;
	function* i(e) {
		yield e;
	}
	e.single = i;
	function a(e) {
		return t(e) ? e : i(e);
	}
	e.wrap = a;
	function o(e) {
		return e || n;
	}
	e.from = o;
	function* s(e) {
		for (let t = e.length - 1; t >= 0; t--) yield e[t];
	}
	e.reverse = s;
	function c(e) {
		return !e || e[Symbol.iterator]().next().done === !0;
	}
	e.isEmpty = c;
	function l(e) {
		return e[Symbol.iterator]().next().value;
	}
	e.first = l;
	function u(e, t) {
		let n = 0;
		for (let r of e) if (t(r, n++)) return !0;
		return !1;
	}
	e.some = u;
	function d(e, t) {
		for (let n of e) if (t(n)) return n;
	}
	e.find = d;
	function* f(e, t) {
		for (let n of e) t(n) && (yield n);
	}
	e.filter = f;
	function* p(e, t) {
		let n = 0;
		for (let r of e) yield t(r, n++);
	}
	e.map = p;
	function* m(e, t) {
		let n = 0;
		for (let r of e) yield* t(r, n++);
	}
	e.flatMap = m;
	function* h(...e) {
		for (let t of e) yield* t;
	}
	e.concat = h;
	function g(e, t, n) {
		let r = n;
		for (let n of e) r = t(r, n);
		return r;
	}
	e.reduce = g;
	function* _(e, t, n = e.length) {
		for (t < 0 && (t += e.length), n < 0 ? n += e.length : n > e.length && (n = e.length); t < n; t++) yield e[t];
	}
	e.slice = _;
	function v(t, n = Infinity) {
		let r = [];
		if (n === 0) return [r, t];
		let i = t[Symbol.iterator]();
		for (let t = 0; t < n; t++) {
			let t = i.next();
			if (t.done) return [r, e.empty()];
			r.push(t.value);
		}
		return [r, { [Symbol.iterator]() {
			return i;
		} }];
	}
	e.consume = v;
	async function y(e) {
		let t = [];
		for await (let n of e) t.push(n);
		return Promise.resolve(t);
	}
	e.asyncToArray = y;
})(tf ||= {});
var nf = null;
function rf(e) {
	return nf?.trackDisposable(e), e;
}
function af(e) {
	nf?.markAsDisposed(e);
}
function of(e, t) {
	nf?.setParent(e, t);
}
function sf(e) {
	if (tf.is(e)) {
		let t = [];
		for (let n of e) if (n) try {
			n.dispose();
		} catch (e) {
			t.push(e);
		}
		if (t.length === 1) throw t[0];
		if (t.length > 1) throw AggregateError(t, "Encountered errors while disposing of store");
		return Array.isArray(e) ? [] : e;
	}
	if (e) return e.dispose(), e;
}
function cf(...e) {
	return lf(() => sf(e));
}
function lf(e) {
	let t = rf({ dispose: Qd(() => {
		af(t), e();
	}) });
	return t;
}
var uf = class e {
	constructor() {
		this._toDispose = /* @__PURE__ */ new Set(), this._isDisposed = !1, rf(this);
	}
	dispose() {
		this._isDisposed || (af(this), this._isDisposed = !0, this.clear());
	}
	get isDisposed() {
		return this._isDisposed;
	}
	clear() {
		if (this._toDispose.size !== 0) try {
			sf(this._toDispose);
		} finally {
			this._toDispose.clear();
		}
	}
	add(t) {
		if (!t) return t;
		if (t === this) throw Error("Cannot register a disposable on itself!");
		return of(t, this), this._isDisposed ? e.DISABLE_DISPOSED_WARNING || console.warn((/* @__PURE__ */ Error("Trying to add a disposable to a DisposableStore that has already been disposed of. The added object will be leaked!")).stack) : this._toDispose.add(t), t;
	}
	delete(e) {
		if (e) {
			if (e === this) throw Error("Cannot dispose a disposable on itself!");
			this._toDispose.delete(e), e.dispose();
		}
	}
	deleteAndLeak(e) {
		e && this._toDispose.has(e) && (this._toDispose.delete(e), of(e, null));
	}
};
uf.DISABLE_DISPOSED_WARNING = !1;
var df = uf, ff = class {
	constructor() {
		this._store = new df(), rf(this), of(this._store, this);
	}
	dispose() {
		af(this), this._store.dispose();
	}
	_register(e) {
		if (e === this) throw Error("Cannot register a disposable on itself!");
		return this._store.add(e);
	}
};
ff.None = Object.freeze({ dispose() {} });
var pf = class e {
	constructor(t) {
		this.element = t, this.next = e.Undefined, this.prev = e.Undefined;
	}
};
pf.Undefined = new pf(void 0);
var mf = globalThis.performance && typeof globalThis.performance.now == "function", hf = class e {
	static create(t) {
		return new e(t);
	}
	constructor(e) {
		this._now = mf && e === !1 ? Date.now : globalThis.performance.now.bind(globalThis.performance), this._startTime = this._now(), this._stopTime = -1;
	}
	stop() {
		this._stopTime = this._now();
	}
	reset() {
		this._startTime = this._now(), this._stopTime = -1;
	}
	elapsed() {
		return this._stopTime === -1 ? this._now() - this._startTime : this._stopTime - this._startTime;
	}
}, gf;
((e) => {
	e.None = () => ff.None;
	function t(e, t) {
		return d(e, () => {}, 0, void 0, !0, void 0, t);
	}
	e.defer = t;
	function n(e) {
		return (t, n = null, r) => {
			let i = !1, a;
			return a = e((e) => {
				if (!i) return a ? a.dispose() : i = !0, t.call(n, e);
			}, null, r), i && a.dispose(), a;
		};
	}
	e.once = n;
	function r(e, t, n) {
		return l((n, r = null, i) => e((e) => n.call(r, t(e)), null, i), n);
	}
	e.map = r;
	function i(e, t, n) {
		return l((n, r = null, i) => e((e) => {
			t(e), n.call(r, e);
		}, null, i), n);
	}
	e.forEach = i;
	function a(e, t, n) {
		return l((n, r = null, i) => e((e) => t(e) && n.call(r, e), null, i), n);
	}
	e.filter = a;
	function o(e) {
		return e;
	}
	e.signal = o;
	function s(...e) {
		return (t, n = null, r) => u(cf(...e.map((e) => e((e) => t.call(n, e)))), r);
	}
	e.any = s;
	function c(e, t, n, i) {
		let a = n;
		return r(e, (e) => (a = t(a, e), a), i);
	}
	e.reduce = c;
	function l(e, t) {
		let n, r = new Of({
			onWillAddFirstListener() {
				n = e(r.fire, r);
			},
			onDidRemoveLastListener() {
				n?.dispose();
			}
		});
		return t?.add(r), r.event;
	}
	function u(e, t) {
		return t instanceof Array ? t.push(e) : t && t.add(e), e;
	}
	function d(e, t, n = 100, r = !1, i = !1, a, o) {
		let s, c, l, u = 0, d, f = new Of({
			leakWarningThreshold: a,
			onWillAddFirstListener() {
				s = e((e) => {
					u++, c = t(c, e), r && !l && (f.fire(c), c = void 0), d = () => {
						let e = c;
						c = void 0, l = void 0, (!r || u > 1) && f.fire(e), u = 0;
					}, typeof n == "number" ? (clearTimeout(l), l = setTimeout(d, n)) : l === void 0 && (l = 0, queueMicrotask(d));
				});
			},
			onWillRemoveListener() {
				i && u > 0 && d?.();
			},
			onDidRemoveLastListener() {
				d = void 0, s.dispose();
			}
		});
		return o?.add(f), f.event;
	}
	e.debounce = d;
	function f(t, n = 0, r) {
		return e.debounce(t, (e, t) => e ? (e.push(t), e) : [t], n, void 0, !0, void 0, r);
	}
	e.accumulate = f;
	function p(e, t = (e, t) => e === t, n) {
		let r = !0, i;
		return a(e, (e) => {
			let n = r || !t(e, i);
			return r = !1, i = e, n;
		}, n);
	}
	e.latch = p;
	function m(t, n, r) {
		return [e.filter(t, n, r), e.filter(t, (e) => !n(e), r)];
	}
	e.split = m;
	function h(e, t = !1, n = [], r) {
		let i = n.slice(), a = e((e) => {
			i ? i.push(e) : s.fire(e);
		});
		r && r.add(a);
		let o = () => {
			i?.forEach((e) => s.fire(e)), i = null;
		}, s = new Of({
			onWillAddFirstListener() {
				a || (a = e((e) => s.fire(e)), r && r.add(a));
			},
			onDidAddFirstListener() {
				i && (t ? setTimeout(o) : o());
			},
			onDidRemoveLastListener() {
				a && a.dispose(), a = null;
			}
		});
		return r && r.add(s), s.event;
	}
	e.buffer = h;
	function g(e, t) {
		return (n, r, i) => {
			let a = t(new v());
			return e(function(e) {
				let t = a.evaluate(e);
				t !== _ && n.call(r, t);
			}, void 0, i);
		};
	}
	e.chain = g;
	let _ = Symbol("HaltChainable");
	class v {
		constructor() {
			this.steps = [];
		}
		map(e) {
			return this.steps.push(e), this;
		}
		forEach(e) {
			return this.steps.push((t) => (e(t), t)), this;
		}
		filter(e) {
			return this.steps.push((t) => e(t) ? t : _), this;
		}
		reduce(e, t) {
			let n = t;
			return this.steps.push((t) => (n = e(n, t), n)), this;
		}
		latch(e = (e, t) => e === t) {
			let t = !0, n;
			return this.steps.push((r) => {
				let i = t || !e(r, n);
				return t = !1, n = r, i ? r : _;
			}), this;
		}
		evaluate(e) {
			for (let t of this.steps) if (e = t(e), e === _) break;
			return e;
		}
	}
	function y(e, t, n = (e) => e) {
		let r = (...e) => i.fire(n(...e)), i = new Of({
			onWillAddFirstListener: () => e.on(t, r),
			onDidRemoveLastListener: () => e.removeListener(t, r)
		});
		return i.event;
	}
	e.fromNodeEventEmitter = y;
	function ee(e, t, n = (e) => e) {
		let r = (...e) => i.fire(n(...e)), i = new Of({
			onWillAddFirstListener: () => e.addEventListener(t, r),
			onDidRemoveLastListener: () => e.removeEventListener(t, r)
		});
		return i.event;
	}
	e.fromDOMEventEmitter = ee;
	function te(e) {
		return new Promise((t) => n(e)(t));
	}
	e.toPromise = te;
	function ne(e) {
		let t = new Of();
		return e.then((e) => {
			t.fire(e);
		}, () => {
			t.fire(void 0);
		}).finally(() => {
			t.dispose();
		}), t.event;
	}
	e.fromPromise = ne;
	function re(e, t) {
		return e((e) => t.fire(e));
	}
	e.forward = re;
	function ie(e, t, n) {
		return t(n), e((e) => t(e));
	}
	e.runAndSubscribe = ie;
	class ae {
		constructor(e, t) {
			this._observable = e, this._counter = 0, this._hasChanged = !1;
			let n = {
				onWillAddFirstListener: () => {
					e.addObserver(this);
				},
				onDidRemoveLastListener: () => {
					e.removeObserver(this);
				}
			};
			this.emitter = new Of(n), t && t.add(this.emitter);
		}
		beginUpdate(e) {
			this._counter++;
		}
		handlePossibleChange(e) {}
		handleChange(e, t) {
			this._hasChanged = !0;
		}
		endUpdate(e) {
			this._counter--, this._counter === 0 && (this._observable.reportChanges(), this._hasChanged && (this._hasChanged = !1, this.emitter.fire(this._observable.get())));
		}
	}
	function oe(e, t) {
		return new ae(e, t).emitter.event;
	}
	e.fromObservable = oe;
	function b(e) {
		return (t, n, r) => {
			let i = 0, a = !1, o = {
				beginUpdate() {
					i++;
				},
				endUpdate() {
					i--, i === 0 && (e.reportChanges(), a && (a = !1, t.call(n)));
				},
				handlePossibleChange() {},
				handleChange() {
					a = !0;
				}
			};
			e.addObserver(o), e.reportChanges();
			let s = { dispose() {
				e.removeObserver(o);
			} };
			return r instanceof df ? r.add(s) : Array.isArray(r) && r.push(s), s;
		};
	}
	e.fromObservableLight = b;
})(gf ||= {});
var _f = class e {
	constructor(t) {
		this.listenerCount = 0, this.invocationCount = 0, this.elapsedOverall = 0, this.durations = [], this.name = `${t}_${e._idPool++}`, e.all.add(this);
	}
	start(e) {
		this._stopWatch = new hf(), this.listenerCount = e;
	}
	stop() {
		if (this._stopWatch) {
			let e = this._stopWatch.elapsed();
			this.durations.push(e), this.elapsedOverall += e, this.invocationCount += 1, this._stopWatch = void 0;
		}
	}
};
_f.all = /* @__PURE__ */ new Set(), _f._idPool = 0;
var vf = _f, yf = -1, bf = class e {
	constructor(t, n, r = (e._idPool++).toString(16).padStart(3, "0")) {
		this._errorHandler = t, this.threshold = n, this.name = r, this._warnCountdown = 0;
	}
	dispose() {
		this._stacks?.clear();
	}
	check(e, t) {
		let n = this.threshold;
		if (n <= 0 || t < n) return;
		this._stacks ||= /* @__PURE__ */ new Map();
		let r = this._stacks.get(e.value) || 0;
		if (this._stacks.set(e.value, r + 1), --this._warnCountdown, this._warnCountdown <= 0) {
			this._warnCountdown = n * .5;
			let [e, r] = this.getMostFrequentStack(), i = `[${this.name}] potential listener LEAK detected, having ${t} listeners already. MOST frequent listener (${r}):`;
			console.warn(i), console.warn(e);
			let a = new Cf(i, e);
			this._errorHandler(a);
		}
		return () => {
			let t = this._stacks.get(e.value) || 0;
			this._stacks.set(e.value, t - 1);
		};
	}
	getMostFrequentStack() {
		if (!this._stacks) return;
		let e, t = 0;
		for (let [n, r] of this._stacks) (!e || t < r) && (e = [n, r], t = r);
		return e;
	}
};
bf._idPool = 1;
var xf = bf, Sf = class e {
	constructor(e) {
		this.value = e;
	}
	static create() {
		return new e((/* @__PURE__ */ Error()).stack ?? "");
	}
	print() {
		console.warn(this.value.split("\n").slice(2).join("\n"));
	}
}, Cf = class extends Error {
	constructor(e, t) {
		super(e), this.name = "ListenerLeakError", this.stack = t;
	}
}, wf = class extends Error {
	constructor(e, t) {
		super(e), this.name = "ListenerRefusalError", this.stack = t;
	}
}, Tf = 0, Ef = class {
	constructor(e) {
		this.value = e, this.id = Tf++;
	}
}, Df = 2, Of = class {
	constructor(e) {
		this._size = 0, this._options = e, this._leakageMon = yf > 0 || this._options?.leakWarningThreshold ? new xf(e?.onListenerError ?? qd, this._options?.leakWarningThreshold ?? yf) : void 0, this._perfMon = this._options?._profName ? new vf(this._options._profName) : void 0, this._deliveryQueue = this._options?.deliveryQueue;
	}
	dispose() {
		this._disposed || (this._disposed = !0, this._deliveryQueue?.current === this && this._deliveryQueue.reset(), this._listeners && (this._listeners = void 0, this._size = 0), this._options?.onDidRemoveLastListener?.(), this._leakageMon?.dispose());
	}
	get event() {
		return this._event ??= (e, t, n) => {
			if (this._leakageMon && this._size > this._leakageMon.threshold ** 2) {
				let e = `[${this._leakageMon.name}] REFUSES to accept new listeners because it exceeded its threshold by far (${this._size} vs ${this._leakageMon.threshold})`;
				console.warn(e);
				let t = this._leakageMon.getMostFrequentStack() ?? ["UNKNOWN stack", -1], n = new wf(`${e}. HINT: Stack shows most frequent listener (${t[1]}-times)`, t[0]);
				return (this._options?.onListenerError || qd)(n), ff.None;
			}
			if (this._disposed) return ff.None;
			t && (e = e.bind(t));
			let r = new Ef(e), i;
			this._leakageMon && this._size >= Math.ceil(this._leakageMon.threshold * .2) && (r.stack = Sf.create(), i = this._leakageMon.check(r.stack, this._size + 1)), this._listeners ? this._listeners instanceof Ef ? (this._deliveryQueue ??= new kf(), this._listeners = [this._listeners, r]) : this._listeners.push(r) : (this._options?.onWillAddFirstListener?.(this), this._listeners = r, this._options?.onDidAddFirstListener?.(this)), this._size++;
			let a = lf(() => {
				i?.(), this._removeListener(r);
			});
			return n instanceof df ? n.add(a) : Array.isArray(n) && n.push(a), a;
		}, this._event;
	}
	_removeListener(e) {
		if (this._options?.onWillRemoveListener?.(this), !this._listeners) return;
		if (this._size === 1) {
			this._listeners = void 0, this._options?.onDidRemoveLastListener?.(this), this._size = 0;
			return;
		}
		let t = this._listeners, n = t.indexOf(e);
		if (n === -1) throw console.log("disposed?", this._disposed), console.log("size?", this._size), console.log("arr?", JSON.stringify(this._listeners)), /* @__PURE__ */ Error("Attempted to dispose unknown listener");
		this._size--, t[n] = void 0;
		let r = this._deliveryQueue.current === this;
		if (this._size * Df <= t.length) {
			let e = 0;
			for (let n = 0; n < t.length; n++) t[n] ? t[e++] = t[n] : r && (this._deliveryQueue.end--, e < this._deliveryQueue.i && this._deliveryQueue.i--);
			t.length = e;
		}
	}
	_deliver(e, t) {
		if (!e) return;
		let n = this._options?.onListenerError || qd;
		if (!n) e.value(t);
		else try {
			e.value(t);
		} catch (e) {
			n(e);
		}
	}
	_deliverQueue(e) {
		let t = e.current._listeners;
		for (; e.i < e.end;) this._deliver(t[e.i++], e.value);
		e.reset();
	}
	fire(e) {
		if (this._deliveryQueue?.current && (this._deliverQueue(this._deliveryQueue), this._perfMon?.stop()), this._perfMon?.start(this._size), this._listeners) {
			if (this._listeners instanceof Ef) this._deliver(this._listeners, e);
			else {
				let t = this._deliveryQueue;
				t.enqueue(this, e, this._listeners.length), this._deliverQueue(t);
			}
		}
		this._perfMon?.stop();
	}
	hasListeners() {
		return this._size > 0;
	}
}, kf = class {
	constructor() {
		this.i = -1, this.end = 0;
	}
	enqueue(e, t, n) {
		this.i = 0, this.end = n, this.current = e, this.value = t;
	}
	reset() {
		this.i = this.end, this.current = void 0, this.value = void 0;
	}
}, Af = class e {
	constructor() {
		this._providers = Object.create(null), this._active = "", this._onChange = new Of(), this.onChange = this._onChange.event;
		let e = new Gd();
		this.register(e), this._active = e.version, this._activeProvider = e;
	}
	static extractShouldJoin(e) {
		return !!(e & 1);
	}
	static extractWidth(e) {
		return e >> 1 & 3;
	}
	static extractCharKind(e) {
		return e >> 3;
	}
	static createPropertyValue(e, t, n = !1) {
		return (e & 16777215) << 3 | (t & 3) << 1 | !!n;
	}
	dispose() {
		this._onChange.dispose();
	}
	get versions() {
		return Object.keys(this._providers);
	}
	get activeVersion() {
		return this._active;
	}
	set activeVersion(e) {
		if (!this._providers[e]) throw Error(`unknown Unicode version "${e}"`);
		this._active = e, this._activeProvider = this._providers[e], this._onChange.fire(e);
	}
	register(e) {
		this._providers[e.version] = e;
	}
	wcwidth(e) {
		return this._activeProvider.wcwidth(e);
	}
	getStringCellWidth(t) {
		let n = 0, r = 0, i = t.length;
		for (let a = 0; a < i; ++a) {
			let o = t.charCodeAt(a);
			if (55296 <= o && o <= 56319) {
				if (++a >= i) return n + this.wcwidth(o);
				let e = t.charCodeAt(a);
				56320 <= e && e <= 57343 ? o = (o - 55296) * 1024 + e - 56320 + 65536 : n += this.wcwidth(e);
			}
			let s = this.charProperties(o, r), c = e.extractWidth(s);
			e.extractShouldJoin(s) && (c -= e.extractWidth(r)), n += c, r = s;
		}
		return n;
	}
	charProperties(e, t) {
		return this._activeProvider.charProperties(e, t);
	}
}, jf = [
	[768, 879],
	[1155, 1161],
	[1425, 1469],
	[1471, 1471],
	[1473, 1474],
	[1476, 1477],
	[1479, 1479],
	[1536, 1541],
	[1552, 1562],
	[1564, 1564],
	[1611, 1631],
	[1648, 1648],
	[1750, 1757],
	[1759, 1764],
	[1767, 1768],
	[1770, 1773],
	[1807, 1807],
	[1809, 1809],
	[1840, 1866],
	[1958, 1968],
	[2027, 2035],
	[2045, 2045],
	[2070, 2073],
	[2075, 2083],
	[2085, 2087],
	[2089, 2093],
	[2137, 2139],
	[2259, 2306],
	[2362, 2362],
	[2364, 2364],
	[2369, 2376],
	[2381, 2381],
	[2385, 2391],
	[2402, 2403],
	[2433, 2433],
	[2492, 2492],
	[2497, 2500],
	[2509, 2509],
	[2530, 2531],
	[2558, 2558],
	[2561, 2562],
	[2620, 2620],
	[2625, 2626],
	[2631, 2632],
	[2635, 2637],
	[2641, 2641],
	[2672, 2673],
	[2677, 2677],
	[2689, 2690],
	[2748, 2748],
	[2753, 2757],
	[2759, 2760],
	[2765, 2765],
	[2786, 2787],
	[2810, 2815],
	[2817, 2817],
	[2876, 2876],
	[2879, 2879],
	[2881, 2884],
	[2893, 2893],
	[2902, 2902],
	[2914, 2915],
	[2946, 2946],
	[3008, 3008],
	[3021, 3021],
	[3072, 3072],
	[3076, 3076],
	[3134, 3136],
	[3142, 3144],
	[3146, 3149],
	[3157, 3158],
	[3170, 3171],
	[3201, 3201],
	[3260, 3260],
	[3263, 3263],
	[3270, 3270],
	[3276, 3277],
	[3298, 3299],
	[3328, 3329],
	[3387, 3388],
	[3393, 3396],
	[3405, 3405],
	[3426, 3427],
	[3530, 3530],
	[3538, 3540],
	[3542, 3542],
	[3633, 3633],
	[3636, 3642],
	[3655, 3662],
	[3761, 3761],
	[3764, 3772],
	[3784, 3789],
	[3864, 3865],
	[3893, 3893],
	[3895, 3895],
	[3897, 3897],
	[3953, 3966],
	[3968, 3972],
	[3974, 3975],
	[3981, 3991],
	[3993, 4028],
	[4038, 4038],
	[4141, 4144],
	[4146, 4151],
	[4153, 4154],
	[4157, 4158],
	[4184, 4185],
	[4190, 4192],
	[4209, 4212],
	[4226, 4226],
	[4229, 4230],
	[4237, 4237],
	[4253, 4253],
	[4448, 4607],
	[4957, 4959],
	[5906, 5908],
	[5938, 5940],
	[5970, 5971],
	[6002, 6003],
	[6068, 6069],
	[6071, 6077],
	[6086, 6086],
	[6089, 6099],
	[6109, 6109],
	[6155, 6158],
	[6277, 6278],
	[6313, 6313],
	[6432, 6434],
	[6439, 6440],
	[6450, 6450],
	[6457, 6459],
	[6679, 6680],
	[6683, 6683],
	[6742, 6742],
	[6744, 6750],
	[6752, 6752],
	[6754, 6754],
	[6757, 6764],
	[6771, 6780],
	[6783, 6783],
	[6832, 6846],
	[6912, 6915],
	[6964, 6964],
	[6966, 6970],
	[6972, 6972],
	[6978, 6978],
	[7019, 7027],
	[7040, 7041],
	[7074, 7077],
	[7080, 7081],
	[7083, 7085],
	[7142, 7142],
	[7144, 7145],
	[7149, 7149],
	[7151, 7153],
	[7212, 7219],
	[7222, 7223],
	[7376, 7378],
	[7380, 7392],
	[7394, 7400],
	[7405, 7405],
	[7412, 7412],
	[7416, 7417],
	[7616, 7673],
	[7675, 7679],
	[8203, 8207],
	[8234, 8238],
	[8288, 8292],
	[8294, 8303],
	[8400, 8432],
	[11503, 11505],
	[11647, 11647],
	[11744, 11775],
	[12330, 12333],
	[12441, 12442],
	[42607, 42610],
	[42612, 42621],
	[42654, 42655],
	[42736, 42737],
	[43010, 43010],
	[43014, 43014],
	[43019, 43019],
	[43045, 43046],
	[43204, 43205],
	[43232, 43249],
	[43263, 43263],
	[43302, 43309],
	[43335, 43345],
	[43392, 43394],
	[43443, 43443],
	[43446, 43449],
	[43452, 43453],
	[43493, 43493],
	[43561, 43566],
	[43569, 43570],
	[43573, 43574],
	[43587, 43587],
	[43596, 43596],
	[43644, 43644],
	[43696, 43696],
	[43698, 43700],
	[43703, 43704],
	[43710, 43711],
	[43713, 43713],
	[43756, 43757],
	[43766, 43766],
	[44005, 44005],
	[44008, 44008],
	[44013, 44013],
	[64286, 64286],
	[65024, 65039],
	[65056, 65071],
	[65279, 65279],
	[65529, 65531]
], Mf = [
	[66045, 66045],
	[66272, 66272],
	[66422, 66426],
	[68097, 68099],
	[68101, 68102],
	[68108, 68111],
	[68152, 68154],
	[68159, 68159],
	[68325, 68326],
	[68900, 68903],
	[69446, 69456],
	[69633, 69633],
	[69688, 69702],
	[69759, 69761],
	[69811, 69814],
	[69817, 69818],
	[69821, 69821],
	[69837, 69837],
	[69888, 69890],
	[69927, 69931],
	[69933, 69940],
	[70003, 70003],
	[70016, 70017],
	[70070, 70078],
	[70089, 70092],
	[70191, 70193],
	[70196, 70196],
	[70198, 70199],
	[70206, 70206],
	[70367, 70367],
	[70371, 70378],
	[70400, 70401],
	[70459, 70460],
	[70464, 70464],
	[70502, 70508],
	[70512, 70516],
	[70712, 70719],
	[70722, 70724],
	[70726, 70726],
	[70750, 70750],
	[70835, 70840],
	[70842, 70842],
	[70847, 70848],
	[70850, 70851],
	[71090, 71093],
	[71100, 71101],
	[71103, 71104],
	[71132, 71133],
	[71219, 71226],
	[71229, 71229],
	[71231, 71232],
	[71339, 71339],
	[71341, 71341],
	[71344, 71349],
	[71351, 71351],
	[71453, 71455],
	[71458, 71461],
	[71463, 71467],
	[71727, 71735],
	[71737, 71738],
	[72148, 72151],
	[72154, 72155],
	[72160, 72160],
	[72193, 72202],
	[72243, 72248],
	[72251, 72254],
	[72263, 72263],
	[72273, 72278],
	[72281, 72283],
	[72330, 72342],
	[72344, 72345],
	[72752, 72758],
	[72760, 72765],
	[72767, 72767],
	[72850, 72871],
	[72874, 72880],
	[72882, 72883],
	[72885, 72886],
	[73009, 73014],
	[73018, 73018],
	[73020, 73021],
	[73023, 73029],
	[73031, 73031],
	[73104, 73105],
	[73109, 73109],
	[73111, 73111],
	[73459, 73460],
	[78896, 78904],
	[92912, 92916],
	[92976, 92982],
	[94031, 94031],
	[94095, 94098],
	[113821, 113822],
	[113824, 113827],
	[119143, 119145],
	[119155, 119170],
	[119173, 119179],
	[119210, 119213],
	[119362, 119364],
	[121344, 121398],
	[121403, 121452],
	[121461, 121461],
	[121476, 121476],
	[121499, 121503],
	[121505, 121519],
	[122880, 122886],
	[122888, 122904],
	[122907, 122913],
	[122915, 122916],
	[122918, 122922],
	[123184, 123190],
	[123628, 123631],
	[125136, 125142],
	[125252, 125258],
	[917505, 917505],
	[917536, 917631],
	[917760, 917999]
], Nf = [
	[4352, 4447],
	[8986, 8987],
	[9001, 9002],
	[9193, 9196],
	[9200, 9200],
	[9203, 9203],
	[9725, 9726],
	[9748, 9749],
	[9800, 9811],
	[9855, 9855],
	[9875, 9875],
	[9889, 9889],
	[9898, 9899],
	[9917, 9918],
	[9924, 9925],
	[9934, 9934],
	[9940, 9940],
	[9962, 9962],
	[9970, 9971],
	[9973, 9973],
	[9978, 9978],
	[9981, 9981],
	[9989, 9989],
	[9994, 9995],
	[10024, 10024],
	[10060, 10060],
	[10062, 10062],
	[10067, 10069],
	[10071, 10071],
	[10133, 10135],
	[10160, 10160],
	[10175, 10175],
	[11035, 11036],
	[11088, 11088],
	[11093, 11093],
	[11904, 11929],
	[11931, 12019],
	[12032, 12245],
	[12272, 12283],
	[12288, 12329],
	[12334, 12350],
	[12353, 12438],
	[12443, 12543],
	[12549, 12591],
	[12593, 12686],
	[12688, 12730],
	[12736, 12771],
	[12784, 12830],
	[12832, 12871],
	[12880, 19903],
	[19968, 42124],
	[42128, 42182],
	[43360, 43388],
	[44032, 55203],
	[63744, 64255],
	[65040, 65049],
	[65072, 65106],
	[65108, 65126],
	[65128, 65131],
	[65281, 65376],
	[65504, 65510]
], Pf = [
	[94176, 94179],
	[94208, 100343],
	[100352, 101106],
	[110592, 110878],
	[110928, 110930],
	[110948, 110951],
	[110960, 111355],
	[126980, 126980],
	[127183, 127183],
	[127374, 127374],
	[127377, 127386],
	[127488, 127490],
	[127504, 127547],
	[127552, 127560],
	[127568, 127569],
	[127584, 127589],
	[127744, 127776],
	[127789, 127797],
	[127799, 127868],
	[127870, 127891],
	[127904, 127946],
	[127951, 127955],
	[127968, 127984],
	[127988, 127988],
	[127992, 128062],
	[128064, 128064],
	[128066, 128252],
	[128255, 128317],
	[128331, 128334],
	[128336, 128359],
	[128378, 128378],
	[128405, 128406],
	[128420, 128420],
	[128507, 128591],
	[128640, 128709],
	[128716, 128716],
	[128720, 128722],
	[128725, 128725],
	[128747, 128748],
	[128756, 128762],
	[128992, 129003],
	[129293, 129393],
	[129395, 129398],
	[129402, 129442],
	[129445, 129450],
	[129454, 129482],
	[129485, 129535],
	[129648, 129651],
	[129656, 129658],
	[129664, 129666],
	[129680, 129685],
	[131072, 196605],
	[196608, 262141]
], Ff;
function If(e, t) {
	let n = 0, r = t.length - 1, i;
	if (e < t[0][0] || e > t[r][1]) return !1;
	for (; r >= n;) if (i = n + r >> 1, e > t[i][1]) n = i + 1;
	else if (e < t[i][0]) r = i - 1;
	else return !0;
	return !1;
}
var Lf = class {
	constructor() {
		if (this.version = "11", !Ff) {
			Ff = /* @__PURE__ */ new Uint8Array(65536), Ff.fill(1), Ff[0] = 0, Ff.fill(0, 1, 32), Ff.fill(0, 127, 160);
			for (let e = 0; e < jf.length; ++e) Ff.fill(0, jf[e][0], jf[e][1] + 1);
			for (let e = 0; e < Nf.length; ++e) Ff.fill(2, Nf[e][0], Nf[e][1] + 1);
		}
	}
	wcwidth(e) {
		return e < 32 ? 0 : e < 127 ? 1 : e < 65536 ? Ff[e] : If(e, Mf) ? 0 : If(e, Pf) ? 2 : 1;
	}
	charProperties(e, t) {
		let n = this.wcwidth(e), r = n === 0 && t !== 0;
		if (r) {
			let e = Af.extractWidth(t);
			e === 0 ? r = !1 : e > n && (n = e);
		}
		return Af.createPropertyValue(0, n, r);
	}
}, Rf = class {
	activate(e) {
		e.unicode.register(new Lf());
	}
	dispose() {}
}, zf = [
	["Esc", "Escape"],
	["Tab", "Tab"],
	["Ctrl", "ctrl"],
	["Alt", "alt"],
	["←", "ArrowLeft"],
	["↓", "ArrowDown"],
	["↑", "ArrowUp"],
	["→", "ArrowRight"]
], Bf = [
	["Home", "Home"],
	["End", "End"],
	["PgUp", "PageUp"],
	["PgDn", "PageDown"],
	["Ins", "Insert"],
	["Del", "Delete"],
	["|", "|"],
	["~", "~"],
	["/", "/"],
	["-", "-"],
	["\\", "\\"],
	["`", "`"],
	["{", "{"],
	["}", "}"],
	["[", "["],
	["]", "]"],
	["F1", "F1"],
	["F2", "F2"],
	["F3", "F3"],
	["F4", "F4"],
	["F5", "F5"],
	["F6", "F6"],
	["F7", "F7"],
	["F8", "F8"],
	["F9", "F9"],
	["F10", "F10"],
	["F11", "F11"],
	["F12", "F12"]
], Vf = {
	ArrowUp: "A",
	ArrowDown: "B",
	ArrowRight: "C",
	ArrowLeft: "D",
	Home: "H",
	End: "F"
}, Hf = {
	Insert: 2,
	Delete: 3,
	PageUp: 5,
	PageDown: 6
}, Uf = {
	F1: "OP",
	F2: "OQ",
	F3: "OR",
	F4: "OS",
	F5: "[15~",
	F6: "[17~",
	F7: "[18~",
	F8: "[19~",
	F9: "[20~",
	F10: "[21~",
	F11: "[23~",
	F12: "[24~"
};
function Wf({ ctrl: e, alt: t, shift: n }) {
	return 1 + +!!n + (t ? 2 : 0) + (e ? 4 : 0);
}
function Gf(e, t = {}, n = !1) {
	let r = Wf(t);
	if (e === "Escape") return "\x1B";
	if (e === "Tab") return t.shift ? "\x1B[Z" : "	";
	if (e === "Enter") return "\r";
	if (e === "Backspace") return t.alt ? "\x1B" : "";
	if (Vf[e]) return r > 1 ? `\x1b[1;${r}${Vf[e]}` : `${n ? "\x1BO" : "\x1B["}${Vf[e]}`;
	if (Hf[e]) return `\x1b[${Hf[e]}${r > 1 ? `;${r}` : ""}~`;
	if (Uf[e]) {
		let t = Uf[e];
		return r === 1 ? `\x1b${t}` : t[0] === "O" ? `\x1b[1;${r}${t[1]}` : `\x1b[${t.slice(1, -1)};${r}~`;
	}
	return Kf(e, t);
}
function Kf(e, t = {}) {
	if (t.ctrl && e.length === 1) {
		if (e === " ") return "\0";
		if (e === "?") return "";
		let n = e.toUpperCase().charCodeAt(0) - 64;
		if (n >= 0 && n <= 31) return t.alt ? `\x1b${String.fromCharCode(n)}` : String.fromCharCode(n);
	}
	return t.alt && e.length === 1 ? `\x1b${e}` : e;
}
var qf = class {
	constructor() {
		this.armed = {
			ctrl: !1,
			alt: !1,
			shift: !1
		}, this.locked = {
			ctrl: !1,
			alt: !1,
			shift: !1
		};
	}
	tap(e) {
		this.locked[e] ? (this.locked[e] = !1, this.armed[e] = !1) : this.armed[e] ? this.locked[e] = !0 : this.armed[e] = !0;
	}
	take() {
		let e = { ...this.armed };
		for (let e of Object.keys(this.armed)) this.armed[e] = this.locked[e];
		return e;
	}
	any() {
		return this.armed.ctrl || this.armed.alt || this.armed.shift;
	}
	state(e) {
		return this.locked[e] ? "locked" : this.armed[e] ? "armed" : "off";
	}
	clear() {
		for (let e of Object.keys(this.armed)) this.armed[e] = this.locked[e] = !1;
	}
}, Jf = "\x1B[201~";
function Yf(e, t) {
	let n = String(e || "").replace(/\r?\n/g, "\r");
	return t ? `\x1b[200~${n.split(Jf).join("")}${Jf}` : n;
}
function Xf(e) {
	return /^[A-Za-z0-9_\/.,:@%+=-]+$/.test(e) ? e : `'${String(e).replace(/'/g, "'\\''")}'`;
}
function Zf(e, t, n, r) {
	return `\x1b[<${e ? 64 : 65};${t};${n}M`.repeat(r);
}
function Qf(e, t, n) {
	let r = e + t, i = Math.trunc(r / n) || 0;
	return {
		lines: i,
		carry: r - i * n
	};
}
function $f(e) {
	let t = String(e || "").indexOf(";");
	if (t < 0) return null;
	let n = e.slice(t + 1);
	if (!n || n === "?") return null;
	try {
		return new TextDecoder().decode(Uint8Array.from(atob(n), (e) => e.charCodeAt(0)));
	} catch {
		return null;
	}
}
function ep(e, t, n = "en") {
	if (!e) return "";
	let r = new Intl.RelativeTimeFormat(n, { numeric: "auto" }), i = Math.max(0, Math.round(t - e));
	if (i < 60) return r.format(0, "second");
	let a = Math.floor(i / 60);
	if (a < 60) return r.format(-a, "minute");
	let o = Math.floor(a / 60);
	return o < 24 ? r.format(-o, "hour") : r.format(-Math.floor(o / 24), "day");
}
function tp(e, t = "/home/user") {
	if (e.title) return e.title;
	let n = e.cwd || "";
	return n === t || n === "" ? e.command || "~" : n.replace(/\/+$/, "").split("/").pop() || "/";
}
function np(e, t) {
	let n = /* @__PURE__ */ new Map(), r = e.map((e) => tp(e, t)), i = /* @__PURE__ */ new Map();
	for (let e of r) i.set(e, (i.get(e) || 0) + 1);
	return r.map((e) => {
		if (i.get(e) < 2) return e;
		let t = (n.get(e) || 0) + 1;
		return n.set(e, t), t === 1 ? e : `${e} ${t}`;
	});
}
function rp(e = Math.random) {
	return `t-${Array.from({ length: 8 }, () => Math.floor(e() * 36).toString(36)).join("")}`;
}
//#endregion
//#region src/terminal/theme.js
var ip = {
	background: "#fbfbfc",
	foreground: "#1f2328",
	cursor: "#1f2328",
	cursorAccent: "#fbfbfc",
	selectionBackground: "#5b5bd633",
	black: "#24292f",
	red: "#cf222e",
	green: "#116329",
	yellow: "#9a6700",
	blue: "#0969da",
	magenta: "#8250df",
	cyan: "#1b7c83",
	white: "#6e7781",
	brightBlack: "#57606a",
	brightRed: "#a40e26",
	brightGreen: "#1a7f37",
	brightYellow: "#bf8700",
	brightBlue: "#218bff",
	brightMagenta: "#a475f9",
	brightCyan: "#3192aa",
	brightWhite: "#8c959f"
}, ap = {
	background: "#101114",
	foreground: "#e6e6e6",
	cursor: "#e6e6e6",
	cursorAccent: "#101114",
	selectionBackground: "#74c0fc44",
	black: "#5c5f66",
	red: "#ff6b6b",
	green: "#69db7c",
	yellow: "#ffd43b",
	blue: "#74c0fc",
	magenta: "#e599f7",
	cyan: "#66d9e8",
	white: "#e6e6e6",
	brightBlack: "#868a93",
	brightRed: "#ff8787",
	brightGreen: "#8ce99a",
	brightYellow: "#ffe066",
	brightBlue: "#a5d8ff",
	brightMagenta: "#eebefa",
	brightCyan: "#99e9f2",
	brightWhite: "#ffffff"
};
function op(e) {
	let t = /^#([0-9a-f]{6})$/i.exec(e.trim());
	return t ? t[1] : null;
}
function sp(e) {
	let t = op(e);
	return t ? `#${[
		0,
		2,
		4
	].map((e) => Math.round(parseInt(t.slice(e, e + 2), 16) * .78 + 56.1).toString(16).padStart(2, "0")).join("")}` : e;
}
function cp(e, t) {
	if (e === "light") return ip;
	if (e === "dark") return ap;
	let n = getComputedStyle(t), r = (e, t) => n.getPropertyValue(e).trim() || t, i = ["bg", "fg"].map((e) => r(`--color-term-${e}`, e === "bg" ? ap.background : ap.foreground)), a = Array.from({ length: 8 }, (e, t) => r(`--color-term-fg-${t}`, [
		ap.black,
		ap.red,
		ap.green,
		ap.yellow,
		ap.blue,
		ap.magenta,
		ap.cyan,
		ap.white
	][t])), o = [
		"black",
		"red",
		"green",
		"yellow",
		"blue",
		"magenta",
		"cyan",
		"white"
	], s = {
		background: i[0],
		foreground: i[1],
		cursor: i[1],
		cursorAccent: i[0],
		selectionBackground: `${op(r("--color-accent", "#5b5bd6")) ? r("--color-accent", "#5b5bd6") : "#5b5bd6"}55`
	};
	return o.forEach((e, t) => {
		s[e] = a[t], s[`bright${e[0].toUpperCase()}${e.slice(1)}`] = sp(t === 0 ? sp(a[0]) : a[t]);
	}), s;
}
//#endregion
//#region src/webcap.js
function lp(e) {
	let t = document.createElement("textarea");
	t.value = e, t.setAttribute("readonly", ""), t.style.cssText = "position:fixed;opacity:0;left:-9999px", document.body.appendChild(t), t.select();
	let n = !1;
	try {
		n = document.execCommand("copy");
	} catch {}
	return document.body.removeChild(t), n;
}
function up(e) {
	return navigator.clipboard && window.isSecureContext ? navigator.clipboard.writeText(e).catch(() => {
		if (!lp(e)) throw Error("The browser did not allow copying.");
	}) : lp(e) ? Promise.resolve() : Promise.reject(/* @__PURE__ */ Error("The browser did not allow copying."));
}
function dp() {
	return !navigator.clipboard?.readText || !window.isSecureContext ? Promise.reject(/* @__PURE__ */ Error("Clipboard paste requires HTTPS or localhost.")) : navigator.clipboard.readText();
}
//#endregion
//#region src/terminal/pane.js
var fp = 25e3, pp = class extends EventTarget {
	constructor(e, t) {
		super(), this.ctx = e, this.session = t, this.state = "connecting", this.note = "", this.ws = null, this.queue = "", this.failures = 0, this.disposed = !1, this.timer = null, this.ping = null, this.gone = !1, this.cols = 0, this.rows = 0, this.output = 0, this.closedAt = 0, this.el = document.createElement("div"), this.el.className = "gt-pane", this.el.dataset.session = t, this.el.hidden = !0, this.screen = document.createElement("div"), this.screen.className = "gt-screen", this.el.append(this.screen), e.root.append(this.el);
		let n = e.prefs();
		this.term = new ws({
			fontFamily: getComputedStyle(e.root).getPropertyValue("--font-mono").trim() || "ui-monospace, Menlo, Consolas, monospace",
			fontSize: n.fontSize,
			lineHeight: 1.15,
			cursorBlink: !0,
			cursorStyle: "bar",
			scrollback: 2e3,
			allowProposedApi: !0,
			macOptionIsMeta: !0,
			rightClickSelectsWord: !0,
			smoothScrollDuration: 0,
			theme: cp(n.theme, e.root),
			overviewRuler: { width: 0 }
		}), this.fit = new Ds(), this.term.loadAddon(this.fit), this.term.loadAddon(new Ns((t, n) => e.openLink(n))), this.term.loadAddon(new Rf()), this.term.unicode.activeVersion = "11", this.term.open(this.screen);
		try {
			let e = new Vd();
			e.onContextLoss(() => e.dispose()), this.term.loadAddon(e);
		} catch {}
		this.term.onData((e) => this.input(e)), this.term.onBinary((e) => this.input(e)), this.term.onResize(() => this.sendSize()), this.term.onBell(() => this.dispatchEvent(new Event("bell"))), this.term.onTitleChange((e) => this.dispatchEvent(new CustomEvent("title", { detail: e }))), this.term.parser.registerOscHandler(52, (e) => {
			let t = $f(e);
			return t !== null && up(t).catch(() => {}), !0;
		}), this.term.attachCustomKeyEventHandler((t) => e.key(t, this)), this.resizer = new ResizeObserver(() => this.refit()), this.resizer.observe(this.screen), this.connect();
	}
	get bracketed() {
		return this.term.modes.bracketedPasteMode;
	}
	get application() {
		return this.term.modes.applicationCursorKeysMode;
	}
	get mouse() {
		return this.term.modes.mouseTrackingMode !== "none";
	}
	setState(e, t = "") {
		this.state = e, this.note = t, this.el.dataset.s = e, this.dispatchEvent(new CustomEvent("state", { detail: e }));
	}
	async connect() {
		if (!(this.disposed || this.ws || this.connecting)) {
			this.connecting = !0;
			try {
				await this.dial();
			} finally {
				this.connecting = !1;
			}
		}
	}
	async dial() {
		clearTimeout(this.timer), this.setState("connecting", this.failures ? "Reconnecting…" : ""), this.refit(!0);
		let e;
		try {
			e = await p(this.ctx.base, this.ctx.name, this.session, Math.max(this.term.cols, 20), Math.max(this.term.rows, 5), this.ctx.tickets);
		} catch (e) {
			return this.lost(String(e.message).includes("signed out") ? "Signed out. Reload to sign in." : "Cannot get a ticket for the terminal.", !0);
		}
		this.disposed ? e.close() : (this.ws = e, this.openedAt = 0, e.onopen = () => {
			this.openedAt = Date.now(), this.failures = 0, this.setState("open"), this.sendSize(), this.flush(), this.ping = setInterval(() => {
				e.readyState === 1 && e.send(JSON.stringify({ ping: 1 }));
			}, fp);
		}, e.onmessage = (e) => {
			if (typeof e.data == "string") try {
				let t = JSON.parse(e.data);
				t.error && this.setState("closed", t.error);
			} catch {}
			else this.output += e.data.byteLength, this.term.write(new Uint8Array(e.data)), this.dispatchEvent(new Event("output"));
		}, e.onclose = (t) => {
			clearInterval(this.ping), this.ws === e && (this.ws = null, !this.disposed && (this.closedAt = Date.now(), this.dispatchEvent(new CustomEvent("ended", { detail: t.code })), this.lost(this.state === "closed" && this.note ? this.note : "Disconnected.", !1)));
		}, e.onerror = () => {});
	}
	lost(e, t) {
		if (this.disposed || (this.setState("closed", e), this.gone)) return;
		let n = Math.min(15e3, 600 * 2 ** Math.min(this.failures++, 5));
		this.timer = setTimeout(() => this.connect(), t && e.startsWith("Signed") ? 36e5 : n);
	}
	reconnect() {
		this.disposed || this.ws && this.ws.readyState === 1 || (this.ws?.close(), this.ws = null, this.failures = 0, this.connect());
	}
	probe() {
		if (this.ws && this.ws.readyState === 1) try {
			this.ws.send(JSON.stringify({ ping: 1 }));
		} catch {
			this.reconnect();
		}
		else this.reconnect();
	}
	sendSize() {
		this.ws?.readyState === 1 && this.term.cols && this.ws.send(JSON.stringify({ resize: [this.term.cols, this.term.rows] }));
	}
	refit(e = !1) {
		this.disposed || this.el.hidden || !this.screen.clientWidth || (cancelAnimationFrame(this.frame), this.frame = requestAnimationFrame(() => {
			try {
				this.fit.fit();
			} catch {
				return;
			}
			(e || this.cols !== this.term.cols || this.rows !== this.term.rows) && (this.cols = this.term.cols, this.rows = this.term.rows, this.sendSize());
		}));
	}
	input(e) {
		let t = e;
		e.length === 1 && this.ctx.mods.any() && (t = Kf(e, this.ctx.mods.take())), !this.ctx.intercept?.(this, t) && (this.send(t), this.dispatchEvent(new Event("typed")));
	}
	send(e) {
		return this.ws?.readyState === 1 ? (this.ws.send(new TextEncoder().encode(e)), !0) : (this.queue = (this.queue + e).slice(-4096), !1);
	}
	flush() {
		this.queue && this.ws?.readyState === 1 && (this.ws.send(new TextEncoder().encode(this.queue)), this.queue = "");
	}
	paste(e) {
		e && this.send(Yf(e, this.bracketed)), this.term.focus();
	}
	selection() {
		return this.term.getSelection();
	}
	clear() {
		this.term.clear(), this.send("\f");
	}
	focus() {
		this.term.focus();
	}
	blur() {
		this.term.blur();
	}
	setFont(e) {
		this.term.options.fontSize = e, this.refit(!0);
	}
	setTheme(e) {
		this.term.options.theme = cp(e, this.ctx.root);
	}
	text(e = 4e3) {
		let t = this.term.buffer.active, n = [];
		for (let r = Math.max(0, t.length - e); r < t.length; r++) n.push(t.getLine(r)?.translateToString(!0) ?? "");
		for (; n.length && !n[n.length - 1].trim();) n.pop();
		return n.join("\n");
	}
	show() {
		this.el.hidden = !1, this.refit(!0);
	}
	hide() {
		this.el.hidden = !0;
	}
	end() {
		this.gone = !0, clearTimeout(this.timer);
	}
	dispose() {
		this.disposed = !0, this.gone = !0, clearTimeout(this.timer), clearInterval(this.ping), cancelAnimationFrame(this.frame), this.resizer.disconnect(), this.ws?.close();
		try {
			this.term.dispose();
		} catch {}
		this.el.remove();
	}
}, mp = 320, hp = class {
	constructor(t) {
		this.on = t, this.strip = e("div.gt-tabs.ui-tabstrip", {
			role: "tablist",
			"aria-label": "Terminals"
		}), this.ids = [], this.drag = null;
	}
	render(e) {
		this.ids = e.map((e) => e.id);
		let t = this.strip.scrollLeft;
		this.strip.replaceChildren(...e.map((e) => this.tab(e))), this.strip.scrollLeft = t, this.strip.querySelector("[aria-selected=\"true\"]")?.scrollIntoView({
			block: "nearest",
			inline: "nearest"
		});
	}
	tab(t) {
		let r = e("div.gt-tab", {
			role: "tab",
			tabindex: t.active ? "0" : "-1",
			"aria-selected": String(t.active),
			dataset: {
				id: t.id,
				state: t.state,
				unread: t.unread ? "1" : "0"
			},
			onclick: () => {
				this.dragged || this.on.select(t.id);
			},
			ondblclick: () => this.on.rename(t.id, r),
			oncontextmenu: (e) => {
				e.preventDefault(), this.on.menu(t.id, e);
			},
			onauxclick: (e) => {
				e.button === 1 && (e.preventDefault(), this.on.close(t.id));
			},
			onpointerdown: (e) => this.start(e, r, t.id),
			onkeydown: (e) => this.key(e, t.id)
		}, e("span.gt-dot", { "aria-hidden": "true" }), e("span.gt-title", { text: t.title }), e("button.gt-x", {
			type: "button",
			tabindex: "-1",
			"aria-label": `Close ${t.title}`,
			title: "Close",
			onpointerdown: (e) => e.stopPropagation(),
			onclick: (e) => {
				e.stopPropagation(), this.on.close(t.id);
			}
		}, n("x")));
		return r;
	}
	key(e, t) {
		let n = this.ids.indexOf(t), r = (t) => {
			this.ids[t] && (e.preventDefault(), this.on.select(this.ids[t]), this.strip.querySelector(`[data-id="${this.ids[t]}"]`)?.focus());
		};
		e.key === "ArrowRight" ? r(n + 1) : e.key === "ArrowLeft" ? r(n - 1) : e.key === "Home" ? r(0) : e.key === "End" ? r(this.ids.length - 1) : e.key === "F2" ? this.on.rename(t, e.currentTarget) : e.key === "Delete" && this.on.close(t);
	}
	start(e, t, n) {
		if (e.button !== 0 || e.target.closest(".gt-x")) return;
		let r = e.pointerType !== "mouse", i = {
			id: n,
			el: t,
			x: e.clientX,
			y: e.clientY,
			live: !r,
			timer: null,
			over: null
		};
		this.drag = i, r && (i.timer = setTimeout(() => {
			i.live = !0, t.dataset.drag = "1", navigator.vibrate?.(8);
		}, mp));
		let a = (e) => {
			if (!i.live) {
				Math.hypot(e.clientX - i.x, e.clientY - i.y) > 8 && (clearTimeout(i.timer), o(!0));
				return;
			}
			if (!t.dataset.drag) {
				if (Math.abs(e.clientX - i.x) < 5) return;
				t.dataset.drag = "1";
			}
			e.preventDefault();
			let n = [...this.strip.children].find((t) => {
				let n = t.getBoundingClientRect();
				return e.clientX >= n.left && e.clientX < n.right;
			});
			for (let e of this.strip.children) e.removeAttribute("data-over");
			i.over = n && n !== t ? n : null, i.over && (i.over.dataset.over = e.clientX < i.over.getBoundingClientRect().left + i.over.offsetWidth / 2 ? "before" : "after");
		}, o = (e) => {
			clearTimeout(i.timer), window.removeEventListener("pointermove", a), window.removeEventListener("pointerup", s), window.removeEventListener("pointercancel", c);
			let r = !!t.dataset.drag;
			t.removeAttribute("data-drag");
			let o = i.over;
			for (let e of this.strip.children) e.removeAttribute("data-over");
			if (this.drag = null, e || !r || !o) return;
			let l = this.ids.filter((e) => e !== n), u = l.indexOf(o.dataset.id) + +(o.dataset.over === "after");
			l.splice(u, 0, n), this.dragged = !0, setTimeout(() => {
				this.dragged = !1;
			}, 0), this.on.reorder(l);
		}, s = () => o(!1), c = () => o(!0);
		window.addEventListener("pointermove", a, { passive: !1 }), window.addEventListener("pointerup", s), window.addEventListener("pointercancel", c);
	}
}, gp = "giz-terminal:";
function _p(e, t, n = "") {
	try {
		let r = localStorage.getItem(gp + n + e);
		return r === null ? t : JSON.parse(r);
	} catch {
		return t;
	}
}
function vp(e, t, n = "") {
	try {
		localStorage.setItem(gp + n + e, JSON.stringify(t));
	} catch {}
}
var yp = class {
	constructor(e, t = 100) {
		this.scope = e, this.most = t, this.lines = _p("history", [], e), this.at = this.lines.length;
	}
	add(e) {
		!e.trim() || this.lines[this.lines.length - 1] === e ? this.at = this.lines.length : (this.lines.push(e), this.lines.length > this.most && this.lines.shift(), this.at = this.lines.length, vp("history", this.lines, this.scope));
	}
	step(e) {
		return this.at = Math.min(this.lines.length, Math.max(0, this.at + e)), this.lines[this.at] ?? "";
	}
}, bp = 380, xp = 55, Sp = class {
	constructor(t) {
		this.host = t, this.more = !1, this.el = e("div.gt-keys", {
			role: "toolbar",
			"aria-label": "Keys",
			hidden: !0
		}), this.build();
	}
	build() {
		let t = ([t, n]) => {
			let r = n === "ctrl" || n === "alt", i = e("button.gt-key", {
				type: "button",
				dataset: {
					name: n,
					kind: r ? "mod" : "key"
				},
				"aria-label": n.startsWith("Arrow") ? n.slice(5) : t,
				text: t
			});
			return this.press(i, n, r), i;
		}, n = (e, t, n) => {
			let i = r(e, t, n, { class: "gt-key" });
			return i.addEventListener("pointerdown", (e) => e.preventDefault()), i;
		}, i = e("button.gt-key", {
			type: "button",
			"aria-label": "More keys",
			"aria-expanded": "false",
			dataset: { kind: "more" },
			text: "···",
			onclick: () => this.toggle()
		});
		i.addEventListener("pointerdown", (e) => e.preventDefault()), this.rowOne = e("div.gt-krow", {}, zf.map(t), n("down", "Hide the keyboard", () => this.host.hideKeyboard()), i), this.rowTwo = e("div.gt-krow.gt-more", { hidden: !0 }, n("paste", "Paste", () => this.host.paste()), n("keyboard", "Type a line", () => this.host.compose()), Bf.map(t)), this.el.replaceChildren(this.rowTwo, this.rowOne);
	}
	toggle(e = !this.more) {
		this.more = e, this.rowTwo.hidden = !e, this.el.querySelector("[data-kind=\"more\"]").setAttribute("aria-expanded", String(e)), this.host.onchange();
	}
	press(e, t, n) {
		let r = null, i = null, a = () => {
			if (n) {
				this.host.mods.tap(t), this.paint();
				return;
			}
			let e = this.host.mods.take();
			this.paint();
			let r = this.host.pane();
			this.host.send(Gf(t, e, r?.application));
		}, o = () => {
			clearTimeout(r), clearInterval(i);
		};
		e.addEventListener("pointerdown", (o) => {
			o.preventDefault(), e.setPointerCapture?.(o.pointerId), a(), !n && (t.startsWith("Arrow") || t === "Backspace" || t === "PageUp" || t === "PageDown") && (r = setTimeout(() => {
				i = setInterval(a, xp);
			}, bp));
		});
		for (let t of [
			"pointerup",
			"pointercancel",
			"lostpointercapture"
		]) e.addEventListener(t, o);
	}
	paint() {
		for (let e of ["ctrl", "alt"]) this.el.querySelector(`[data-name="${e}"]`).dataset.state = this.host.mods.state(e);
	}
}, Cp = class {
	constructor(t) {
		this.host = t, this.run = !0, this.listening = null, this.input = e("textarea.gt-input", {
			rows: "1",
			placeholder: "Type a command",
			"aria-label": "Command to send",
			autocapitalize: "off",
			autocomplete: "off",
			autocorrect: "off",
			spellcheck: "false",
			enterkeyhint: "send",
			oninput: () => this.grow(),
			onkeydown: (e) => {
				e.key === "Enter" && !e.shiftKey && !e.isComposing ? (e.preventDefault(), this.submit()) : e.key === "ArrowUp" && !this.input.value.includes("\n") && this.input.selectionStart === 0 ? (e.preventDefault(), this.set(this.host.history.step(-1))) : e.key === "ArrowDown" && !this.input.value.includes("\n") && this.input.selectionStart === this.input.value.length ? (e.preventDefault(), this.set(this.host.history.step(1))) : e.key === "Escape" && this.host.close();
			}
		}), this.runButton = e("button.gt-btn.gt-toggle", {
			type: "button",
			"aria-pressed": "true",
			"aria-label": "Press Enter after the line",
			title: "Press Enter after the line",
			onclick: () => this.toggleRun()
		}, n("enter")), this.mic = t.listen ? r("mic", "Dictate", () => this.dictate()) : null, this.el = e("form.gt-compose", {
			hidden: !0,
			onsubmit: (e) => {
				e.preventDefault(), this.submit();
			}
		}, r("up", "Earlier line", () => this.set(this.host.history.step(-1))), this.input, this.mic, this.runButton, e("button.gt-btn.gt-send", {
			type: "submit",
			"aria-label": "Send",
			title: "Send"
		}, n("send")));
	}
	toggleRun(e = !this.run) {
		this.run = e, this.runButton.setAttribute("aria-pressed", String(e));
	}
	set(e) {
		this.input.value = e, this.grow(), this.input.setSelectionRange(e.length, e.length);
	}
	grow() {
		this.input.style.height = "auto", this.input.style.height = `${Math.min(this.input.scrollHeight, 120)}px`;
	}
	focus() {
		this.input.focus({ preventScroll: !0 });
	}
	submit() {
		let e = this.input.value;
		(e || this.run) && (this.host.history.add(e), this.host.send(e, this.run), this.set(""), this.stop());
	}
	dictate() {
		if (this.listening) {
			this.stop();
			return;
		}
		let e = new this.host.listen();
		e.lang = this.host.lang, e.interimResults = !0, e.continuous = !1;
		let t = this.input.value ? `${this.input.value} ` : "";
		e.onresult = (e) => {
			this.set(t + [...e.results].map((e) => e[0].transcript).join(""));
		}, e.onend = () => {
			this.listening = null, this.mic?.setAttribute("aria-pressed", "false");
		}, e.onerror = () => {}, this.listening = e, this.mic?.setAttribute("aria-pressed", "true");
		try {
			e.start();
		} catch {
			this.listening = null;
		}
	}
	stop() {
		try {
			this.listening?.stop();
		} catch {}
	}
}, wp = 10, Tp = 350, Ep = 480;
function Dp(e, t) {
	let n = /* @__PURE__ */ new Map(), r = null, i = null, a = (e) => e.pointerType === "mouse", o = (o) => {
		if (!a(o)) {
			if (e.setPointerCapture?.(o.pointerId), n.set(o.pointerId, {
				x: o.clientX,
				y: o.clientY
			}), n.size === 2) {
				clearTimeout(r?.timer), r = null;
				let [e, a] = [...n.values()];
				i = {
					d: Math.hypot(e.x - a.x, e.y - a.y),
					size: t.fontSize()
				};
			} else n.size > 2 || (r = {
				x: o.clientX,
				y: o.clientY,
				t: performance.now(),
				moved: !1,
				carry: 0,
				last: o.clientY,
				timer: null
			}, r.timer = setTimeout(() => {
				if (r && !r.moved) {
					let e = r;
					r = null, navigator.vibrate?.(10), t.menu(e.x, e.y);
				}
			}, Ep));
		}
	}, s = (e) => {
		if (a(e) || !n.has(e.pointerId)) return;
		if (n.set(e.pointerId, {
			x: e.clientX,
			y: e.clientY
		}), i && n.size === 2) {
			let [e, r] = [...n.values()];
			t.setFont(Math.max(9, Math.min(28, Math.round(i.size * (Math.hypot(e.x - r.x, e.y - r.y) / i.d)))));
			return;
		}
		if (!r || (!r.moved && Math.hypot(e.clientX - r.x, e.clientY - r.y) > wp && (r.moved = !0, clearTimeout(r.timer)), !r.moved)) return;
		let { lines: o, carry: s } = Qf(r.carry, e.clientY - r.last, t.lineHeight());
		if (r.carry = s, r.last = e.clientY, !o) return;
		let c = t.pane();
		if (!c) return;
		let l = o > 0, u = Math.abs(o);
		c.mouse ? c.send(Zf(l, Math.ceil(c.term.cols / 2), Math.ceil(c.term.rows / 2), u)) : c.term.scrollLines(-o), t.scrolled?.(l);
	}, c = (e) => {
		if (a(e)) return;
		if (n.delete(e.pointerId), i) {
			n.size < 2 && (i = null);
			return;
		}
		if (!r) return;
		clearTimeout(r.timer);
		let o = performance.now() - r.t < Tp, s = !r.moved && o;
		r = null, s && t.focus();
	}, l = (e) => {
		n.delete(e.pointerId), r && clearTimeout(r.timer), r = null, i = null;
	};
	return e.addEventListener("pointerdown", o), e.addEventListener("pointermove", s), e.addEventListener("pointerup", c), e.addEventListener("pointercancel", l), () => {
		e.removeEventListener("pointerdown", o), e.removeEventListener("pointermove", s), e.removeEventListener("pointerup", c), e.removeEventListener("pointercancel", l);
	};
}
//#endregion
//#region src/terminal.js
var Op = 6, kp = [
	"bash",
	"zsh",
	"sh",
	"fish",
	"dash",
	"ash"
], Ap = {
	min: 9,
	max: 28,
	first: 14
}, jp = [
	["console", "Match the console"],
	["dark", "Dark"],
	["light", "Light"]
], Mp = [
	["New terminal", "Alt+Shift+T"],
	["Next / previous terminal", "Alt+Shift+→ / ←"],
	["Search", "Ctrl+Shift+F"],
	["Copy the selection", "Ctrl+Shift+C"],
	["Paste", "Ctrl+Shift+V"],
	["Larger / smaller / normal text", "Ctrl+= / Ctrl+- / Ctrl+0"],
	["Select text while a program uses the mouse", "Hold Shift"]
], Np = [
	"Drag to scroll the history. Tap to type.",
	"Long press for the menu: copy, paste, select text.",
	"Pinch to change the size of the text.",
	"Drag a tab to move it."
], Pp = (e) => new Promise((t) => setTimeout(t, e)), Fp = () => matchMedia("(pointer: coarse)").matches, Ip = class extends HTMLElement {
	connectedCallback() {
		if (!this.started) {
			this.started = !0;
			try {
				this.start();
			} catch (t) {
				console.error(t), this.replaceChildren(e("p.gt-fail", {
					role: "alert",
					text: `The terminal could not start: ${t.message}`
				}));
			}
		}
	}
	disconnectedCallback() {
		this.stop();
	}
	start() {
		let e = this.dataset;
		if (!e.cell || !e.name) throw Error("this page does not say where the Computer is");
		this.unit = e.name, this.base = e.cell, this.home = e.home || "/home/user", this.scope = `${this.unit}:`, this.fallback = /^[a-z0-9_-]{1,63}$/.test(e.session || "") ? e.session : /^[a-z0-9_-]{1,63}$/.test(this.unit) ? this.unit : "main", this.font = Math.min(Ap.max, Math.max(Ap.min, +_p("font", Ap.first))), this.theme = _p("theme", "console"), this.keysPref = _p("keys", null), this.awake = !!_p("awake", !1), this.mods = new qf(), this.history = new yp(this.scope), this.tickets = new c(e.tickets || "", e.ask || "{}", e.first || "", this.opener), this.single = d(this.base), this.control = this.single ? new f() : new u(this.base, this.unit, this.tickets), this.sessions = [], this.known = /* @__PURE__ */ new Set(), this.panes = /* @__PURE__ */ new Map(), this.used = [], this.shown = [], this.active = "", this.unread = /* @__PURE__ */ new Set(), this.seen = /* @__PURE__ */ new Map(), this.hint = 0, this.listed = !1, this.creating = !1, this.full = !1, this.lock = null, this.search = {
			open: !1,
			query: "",
			count: 0
		}, this.build(), this.listen(), this.control.start(), this.firstTimer = setTimeout(() => {
			!this.listed && !this.shown.length && this.openFirst([]);
		}, this.single ? 0 : 1500);
	}
	stop() {
		this.started = !1, clearTimeout(this.firstTimer), this.control?.stop();
		for (let e of this.panes.values()) e.dispose();
		this.panes.clear(), this.lock?.release?.().catch(() => {});
		for (let e of this.offs || []) e();
		this.offs = [];
	}
	build() {
		this.tabs = new hp({
			select: (e) => this.openSession(e),
			close: (e) => this.closeSession(e),
			rename: (e) => this.renameSheet(e),
			reorder: (e) => this.reorder(e),
			menu: (e, t) => this.tabMenu(e, t)
		}), this.chip = e("button.gt-chip", {
			type: "button",
			"aria-haspopup": "dialog",
			"aria-label": "Terminals",
			onclick: () => this.sessionsSheet()
		}), this.status = e("div.gt-status", {
			role: "status",
			"aria-live": "polite",
			hidden: !0
		}), this.jump = e("button.gt-jump", {
			type: "button",
			hidden: !0,
			onclick: () => this.latest()
		}, n("jump"), "Latest"), this.searchBar = this.buildSearch(), this.drop = e("div.gt-drop", { hidden: !0 }, n("upload"), e("p", { text: "Drop files to upload to the terminal's folder" })), this.stage = e("div.gt-stage", { dataset: { split: "0" } }, this.searchBar, this.jump, this.status, this.drop), this.keybar = new Sp({
			send: (e) => this.sendActive(e),
			mods: this.mods,
			pane: () => this.pane(this.active),
			paste: () => this.pasteClipboard(),
			compose: () => this.toggleCompose(),
			hideKeyboard: () => {
				this.pane(this.active)?.blur(), document.activeElement?.blur?.();
			},
			onchange: () => this.fit()
		});
		let t = window.SpeechRecognition || window.webkitSpeechRecognition;
		if (this.compose = new Cp({
			history: this.history,
			close: () => this.toggleCompose(!1),
			listen: t || null,
			lang: navigator.language || "en-US",
			send: (e, t) => this.sendLine(e, t)
		}), this.btn = {
			add: r("plus", "New terminal", () => this.newSession()),
			list: r("list", "All terminals", (e) => this.sessionsSheet(e.currentTarget)),
			search: r("search", "Search", () => this.openSearch()),
			split: r("split", "Split view", () => this.toggleSplit(), {
				"aria-pressed": "false",
				class: "gt-btn gt-wide"
			}),
			type: r("keyboard", "Type a line", () => this.toggleCompose(), { "aria-pressed": "false" }),
			full: r("full", "Full screen", () => this.toggleFull(), { class: "gt-btn gt-wide" }),
			more: r("more", "Menu", (e) => this.mainMenu(e.currentTarget), { "aria-haspopup": "menu" })
		}, this.bar = e("header.gt-bar", { role: "banner" }, this.chip, this.tabs.strip, this.btn.add, this.btn.list, this.btn.search, this.btn.split, this.btn.type, this.btn.full, this.btn.more), this.single) for (let e of [
			this.chip,
			this.tabs.strip,
			this.btn.add,
			this.btn.list,
			this.btn.split
		]) e.hidden = !0;
		this.root = e("div.gt", { dataset: {
			s: "connecting",
			keys: "0",
			compose: "0"
		} }, this.bar, this.stage, this.compose.el, this.keybar.el), this.toast = e("div.gt-toasts", {
			role: "status",
			"aria-live": "polite"
		}), this.fileInput = e("input", {
			type: "file",
			multiple: !0,
			hidden: !0,
			onchange: () => {
				this.upload([...this.fileInput.files]), this.fileInput.value = "";
			}
		}), this.replaceChildren(this.root, this.toast, this.fileInput), this.layer = new i(this.root), this.ctx = {
			base: this.base,
			name: this.unit,
			tickets: this.tickets,
			mods: this.mods,
			root: this.stage,
			prefs: () => ({
				fontSize: this.font,
				theme: this.theme
			}),
			openLink: (e) => window.open(e, "_blank", "noopener,noreferrer"),
			key: (e, t) => this.onKey(e, t),
			intercept: (e, t) => this.intercept(e, t)
		}, this.applyKeys(), this.paintTheme();
	}
	buildSearch() {
		let t = e("input", {
			type: "search",
			placeholder: "Search this terminal",
			"aria-label": "Search this terminal",
			autocomplete: "off",
			spellcheck: "false",
			enterkeyhint: "search",
			oninput: () => this.searchSoon(),
			onkeydown: (e) => {
				e.key === "Enter" ? (e.preventDefault(), this.searchStep(e.shiftKey ? "newer" : "older")) : e.key === "Escape" && (e.preventDefault(), this.closeSearch());
			}
		});
		return this.searchInput = t, this.searchCount = e("span.gt-count", { "aria-live": "polite" }), e("div.gt-search", {
			hidden: !0,
			role: "search"
		}, t, this.searchCount, r("up", "Previous match (older)", () => this.searchStep("older")), r("down", "Next match (newer)", () => this.searchStep("newer")), r("x", "Close search", () => this.closeSearch()));
	}
	listen() {
		let e = (e, t, n, r) => {
			e.addEventListener(t, n, r), (this.offs ||= []).push(() => e.removeEventListener(t, n, r));
		};
		this.control.addEventListener("sessions", (e) => this.onSessions(e.detail)), this.control.addEventListener("state", (e) => {
			this.controlState = e.detail, this.paintStatus();
		}), this.control.addEventListener("problem", (e) => this.say(e.detail)), this.control.addEventListener("signedout", () => this.say("Signed out. Reload the page to sign in again."));
		let t = () => {
			this.control.poke();
			for (let e of this.panes.values()) this.shown.includes(e.session) && e.probe();
			this.wantLock();
		};
		e(document, "visibilitychange", () => {
			document.visibilityState === "visible" && t();
		}), e(window, "online", t), e(window, "pageshow", (e) => {
			e.persisted && t();
		}), e(window, "offline", () => this.paintStatus()), e(document, "fullscreenchange", () => {
			this.full = !!document.fullscreenElement || this.pseudo, this.paintFull(), this.fit();
		}), e(window, "hashchange", () => {
			let e = this.hashIds();
			e[0] && e[0] !== this.active && this.openSession(e[0]);
		}), window.visualViewport && (e(window.visualViewport, "resize", () => this.viewport()), e(window.visualViewport, "scroll", () => this.viewport())), e(window, "resize", () => this.fit()), e(matchMedia("(prefers-color-scheme: dark)"), "change", () => this.paintTheme());
		let n = new MutationObserver(() => this.paintTheme());
		n.observe(document.documentElement, {
			attributes: !0,
			attributeFilter: ["data-theme", "class"]
		}), (this.offs ||= []).push(() => n.disconnect());
		let r = new ResizeObserver(() => {
			this.splitLayout(), this.fit();
		});
		r.observe(this.stage), (this.offs ||= []).push(() => r.disconnect()), e(this.stage, "dragenter", (e) => {
			[...e.dataTransfer?.types || []].includes("Files") && (e.preventDefault(), this.drop.hidden = !1);
		}), e(this.stage, "dragover", (e) => {
			this.drop.hidden || e.preventDefault();
		}), e(this.stage, "dragleave", (e) => {
			(e.target === this.drop || !this.stage.contains(e.relatedTarget)) && (this.drop.hidden = !0);
		}), e(this.stage, "drop", (e) => {
			this.drop.hidden || (e.preventDefault(), this.drop.hidden = !0, this.upload([...e.dataTransfer.files]));
		}), e(this.stage, "paste", (e) => {
			let t = [...e.clipboardData?.files || []];
			t.length && (e.preventDefault(), e.stopPropagation(), this.upload(t));
		}, !0), e(this.stage, "contextmenu", (e) => {
			e.preventDefault(), this.contextMenu(e.clientX, e.clientY);
		}), e(this.stage, "wheel", (e) => {
			e.deltaY < 0 && this.scrolled(!0);
		}, { passive: !0 }), e(this.stage, "focusin", (e) => {
			let t = e.target.closest?.(".gt-pane");
			t && t.dataset.session !== this.active && this.shown.includes(t.dataset.session) && this.setActive(t.dataset.session);
		}), this.offs.push(Dp(this.stage, {
			pane: () => this.pane(this.active),
			lineHeight: () => Math.round(this.font * 1.15),
			fontSize: () => this.font,
			setFont: (e) => this.setFont(e),
			menu: (e, t) => this.contextMenu(e, t),
			focus: () => this.focusTerminal(),
			scrolled: (e) => this.scrolled(e)
		})), this.awake && this.wantLock();
	}
	pane(e) {
		return this.panes.get(e) || null;
	}
	ensurePane(e) {
		let t = this.panes.get(e);
		if (t) return t;
		for (t = new pp(this.ctx, e), t.scrolled = !!this.sessions.find((t) => t.id === e)?.scrolled, this.panes.set(e, t), t.addEventListener("state", () => {
			this.paintTabs(), e === this.active && this.paintStatus();
		}), t.addEventListener("output", () => {
			!this.shown.includes(e) && t.openedAt && Date.now() - t.openedAt > 1500 && !this.unread.has(e) && (this.unread.add(e), this.paintTabs());
		}), t.addEventListener("bell", () => this.bell(e)), t.addEventListener("ended", () => this.ended(e)); this.panes.size > Op;) {
			let t = [...this.panes.keys()].find((t) => !this.shown.includes(t) && t !== e);
			if (!t) break;
			this.dropPane(t);
		}
		return t;
	}
	dropPane(e) {
		this.panes.get(e)?.dispose(), this.panes.delete(e);
	}
	hashIds() {
		let e = /[#&]t=([a-z0-9_,-]+)/.exec(location.hash);
		return e ? e[1].split(",").filter(Boolean).slice(0, 2) : [];
	}
	writeHash() {
		try {
			history.replaceState(null, "", `${location.pathname}${location.search}#t=${this.shown.join(",")}`);
		} catch {}
	}
	onSessions({ sessions: e, now: t }) {
		this.sessions = e, this.clock = t, this.listed = !0;
		let n = e.map((e) => e.id);
		for (let t of e) {
			this.known.add(t.id);
			let e = this.panes.get(t.id);
			e && (e.scrolled = t.scrolled), t.id === this.active && this.seen.set(t.id, t.activity);
		}
		for (let e of [...this.panes.keys()]) this.known.has(e) && !n.includes(e) && this.removed(e);
		!this.shown.length && !this.opening ? this.openFirst(e) : !this.sessions.length && !this.creating && this.newSession(), this.paintTabs(), this.paintJump();
	}
	openFirst(e) {
		this.opening = !0;
		let t = [
			...this.hashIds(),
			_p("last", "", this.scope),
			this.fallback
		].find((t) => t && e.some((e) => e.id === t)) || e[0]?.id;
		if (t) {
			let n = this.hashIds()[1];
			this.openSession(t), n && n !== t && e.some((e) => e.id === n) && this.openSession(n, 1);
		} else this.listed ? this.newSession() : this.openSession(this.fallback);
	}
	setActive(e) {
		this.active = e, this.unread.delete(e);
		let t = this.sessions.find((t) => t.id === e);
		t && this.seen.set(e, t.activity), this.used = [e, ...this.used.filter((t) => t !== e)], vp("last", e, this.scope), this.paintTabs(), this.paintStatus(), this.paintJump();
		for (let t of this.stage.querySelectorAll(".gt-pane")) t.dataset.focus = t.dataset.session === e ? "1" : "0";
	}
	openSession(e, t = 0) {
		this.opening = !0;
		let n = this.ensurePane(e), r = [...this.shown];
		this.shown.length > 1 || t === 1 ? r[+(t === 1 || this.shown.indexOf(this.active) === 1)] = e : r[0] = e, this.shown = [...new Set(r.filter(Boolean))].slice(0, 2);
		for (let e of this.panes.values()) this.shown.includes(e.session) ? e.show() : e.hide();
		return this.stage.dataset.split = this.shown.length > 1 ? this.splitMode() : "0", this.btn.split.setAttribute("aria-pressed", String(this.shown.length > 1)), this.setActive(e), this.writeHash(), this.fit(), this.layer.isOpen || n.focus(), n;
	}
	splitMode() {
		return this.stage.clientWidth >= 900 ? "row" : "col";
	}
	splitLayout() {
		this.shown.length > 1 && (this.stage.dataset.split = this.splitMode());
	}
	toggleSplit() {
		if (this.shown.length > 1) {
			let e = this.active;
			this.shown = [e];
			for (let t of this.panes.values()) t.session === e ? t.show() : t.hide();
			this.stage.dataset.split = "0", this.btn.split.setAttribute("aria-pressed", "false"), this.writeHash(), this.fit(), this.pane(e)?.focus();
			return;
		}
		let e = this.active, t = this.sessions.find((t) => t.id !== e);
		if (!t) Promise.resolve(this.newSession({ slot: 1 })).then(() => this.setActive(e));
		else {
			this.shown = [e, t.id], this.ensurePane(t.id);
			for (let e of this.panes.values()) this.shown.includes(e.session) ? e.show() : e.hide();
			this.stage.dataset.split = this.splitMode(), this.btn.split.setAttribute("aria-pressed", "true"), this.unread.delete(t.id), this.setActive(e), this.writeHash(), this.fit(), this.pane(e)?.focus();
		}
	}
	async newSession({ slot: e = 0 } = {}) {
		if (this.creating) return;
		this.creating = !0;
		let t = rp(), n = this.sessions.find((e) => e.id === this.active);
		try {
			this.control.open && await this.control.request("new", {
				session: t,
				cwd: n?.cwd || ""
			});
		} catch (e) {
			this.say(e.message);
		}
		return this.creating = !1, this.openSession(t, e);
	}
	async closeSession(e, t = !0) {
		let n = this.sessions.find((t) => t.id === e);
		if (!(t && n && !kp.includes(n.command) && n.command && !await this.confirm(`Close ${this.titleOf(e)}?`, `${n.command} is running in it and will stop.`, "Close terminal"))) {
			try {
				await this.control.request("close", { session: e });
			} catch (e) {
				this.say(e.message);
				return;
			}
			this.removed(e);
		}
	}
	async closeAll() {
		if (await this.confirm("Close all terminals?", "Everything running in them stops.", "Close all")) {
			for (let e of this.sessions) try {
				await this.control.request("close", { session: e.id });
			} catch (e) {
				this.say(e.message);
			}
			for (let e of [...this.sessions]) this.removed(e.id, !0);
			this.newSession();
		}
	}
	removed(e, t = !1) {
		if (this.dropPane(e), this.known.delete(e), this.unread.delete(e), this.seen.delete(e), this.sessions = this.sessions.filter((t) => t.id !== e), this.shown = this.shown.filter((t) => t !== e), this.used = this.used.filter((t) => t !== e), !t) {
			if (this.shown.length) {
				this.stage.dataset.split = "0";
				for (let e of this.panes.values()) this.shown.includes(e.session) && e.show();
				this.setActive(this.shown[0]), this.writeHash(), this.fit();
			} else {
				let e = this.used.find((e) => this.sessions.some((t) => t.id === e)) || this.sessions[0]?.id;
				e ? this.openSession(e) : this.newSession();
			}
			this.paintTabs();
		}
	}
	async ended(e) {
		this.control.refresh(), await Pp(900), this.panes.get(e) && this.listed && this.control.open && this.known.has(e) && !this.sessions.some((t) => t.id === e) && this.removed(e);
	}
	async reorder(e) {
		let t = this.sessions.filter((t) => !e.includes(t.id)).map((e) => e.id), n = [...e, ...t];
		this.sessions = n.map((e) => this.sessions.find((t) => t.id === e)).filter(Boolean), this.paintTabs();
		try {
			await this.control.request("order", { sessions: n });
		} catch (e) {
			this.say(e.message);
		}
	}
	async rename(e, t) {
		let n = this.sessions.find((t) => t.id === e);
		n && (n.title = t, n.manual = !!t, this.paintTabs());
		try {
			await this.control.request("rename", {
				session: e,
				title: t
			});
		} catch (e) {
			this.say(e.message);
		}
	}
	titleOf(e) {
		let t = this.sessions.findIndex((t) => t.id === e);
		return t < 0 ? "Terminal" : np(this.sessions, this.home)[t];
	}
	paintTabs() {
		let t = np(this.sessions, this.home), r = this.sessions.map((e, n) => {
			let r = this.panes.get(e.id), i = !this.shown.includes(e.id) && (this.unread.has(e.id) || (this.seen.get(e.id) ?? e.activity) < e.activity && this.seen.has(e.id));
			return {
				id: e.id,
				title: t[n],
				state: r ? r.state : "idle",
				unread: i,
				active: e.id === this.active
			};
		});
		this.active && !r.some((e) => e.id === this.active) && r.push({
			id: this.active,
			title: "Terminal",
			state: this.panes.get(this.active)?.state || "connecting",
			unread: !1,
			active: !0
		}), this.tabs.render(r);
		let i = r.find((e) => e.active);
		this.chip.replaceChildren(e("span.gt-dot", { dataset: { state: i?.state || "idle" } }), e("span.gt-title", { text: i?.title || "Terminal" }), ...r.length > 1 ? [e("span.gt-n", { text: String(r.length) })] : [], n("down")), this.chip.dataset.unread = r.some((e) => e.unread) ? "1" : "0";
		let a = this.pane(this.active)?.state || "connecting";
		this.root.dataset.s = this.dataset.s = a;
	}
	paintStatus() {
		let t = this.pane(this.active), n = "", r = null;
		navigator.onLine ? t && t.state === "closed" ? (n = t.note || "Disconnected.", r = ["Reconnect", () => t.reconnect()]) : t && t.state === "connecting" && t.failures ? n = "Reconnecting…" : this.controlState === "unavailable" && (n = "") : n = "You are offline. What you type is kept until the connection is back.", this.status.hidden = !n, this.status.replaceChildren(...n ? [e("span", { text: n }), ...r ? [e("button", {
			type: "button",
			text: r[0],
			onclick: r[1]
		})] : []] : []), this.root.dataset.s = this.dataset.s = t ? t.state : "connecting";
	}
	paintJump() {
		let e = this.sessions.find((e) => e.id === this.active);
		this.jump.hidden = !(e && e.scrolled || this.hint && Date.now() - this.hint < 4e3);
	}
	paintFull() {
		this.root.dataset.full = this.full ? "1" : "0", this.btn.full.replaceChildren(n(this.full ? "unfull" : "full")), this.btn.full.setAttribute("aria-label", this.full ? "Leave full screen" : "Full screen");
	}
	paintTheme() {
		let e = cp(this.theme, this);
		this.style.setProperty("--gt-bg", e.background), this.style.setProperty("--gt-fg", e.foreground);
		for (let e of this.panes.values()) e.setTheme(this.theme);
	}
	applyKeys() {
		let e = this.keysPref === null ? Fp() : !!this.keysPref;
		this.keybar.el.hidden = !e, this.root.dataset.keys = e ? "1" : "0", this.fit();
	}
	say(t, n = 4e3) {
		let r = e("div.gt-toast", { text: t });
		return this.toast.append(r), setTimeout(() => r.remove(), n), r;
	}
	bell(e) {
		let t = this.pane(e)?.el;
		t && (t.dataset.bell = "1", setTimeout(() => t.removeAttribute("data-bell"), 220)), e !== this.active && (this.unread.add(e), this.paintTabs());
	}
	fit() {
		for (let e of this.shown) this.panes.get(e)?.refit(!0);
	}
	viewport() {
		let e = window.visualViewport;
		if (Math.round(window.innerHeight - e.height - e.offsetTop) > 100 && Fp()) {
			let t = this.getBoundingClientRect().top + window.scrollY;
			this.style.setProperty("--gt-h", `${Math.max(160, Math.floor(e.height - Math.max(0, t - window.scrollY) - 0))}px`), this.root.dataset.kb = "1", (window.scrollY > 0 || e.offsetTop > 0) && window.scrollTo(0, 0);
		} else this.style.removeProperty("--gt-h"), this.root.dataset.kb = "0";
		this.fit();
	}
	intercept(e, t) {
		return !(e.scrolled || this.hint && Date.now() - this.hint < 4e3 && e.session === this.active) || t.length === 0 || !(t[0] >= " " && t[0] !== "" || t[0] === "\r" || t === "\x1B") ? !1 : (this.hint = 0, e.scrolled = !1, this.control.request("latest", { session: e.session }).catch(() => {}).then(() => {
			t !== "\x1B" && t !== "q" && e.send(t);
		}), this.paintJump(), !0);
	}
	sendActive(e) {
		let t = this.pane(this.active);
		t && (this.intercept(t, e) || t.send(e));
	}
	sendLine(e, t) {
		let n = this.pane(this.active);
		if (!n) return;
		let r = e.includes("\n") ? n.bracketed ? e : e.replace(/\n/g, "\r") : e;
		e && this.sendActive(e.includes("\n") && n.bracketed ? `\x1b[200~${e.replace(/\r?\n/g, "\r")}\x1b[201~` : r), t && this.sendActive("\r");
	}
	async pasteClipboard() {
		let e = this.pane(this.active);
		try {
			let t = await dp();
			t && e.paste(t);
		} catch {
			this.say("The browser did not allow reading the clipboard. Use the paste shortcut of your keyboard.", 5e3);
		}
	}
	async copySelection() {
		let e = this.pane(this.active)?.selection();
		if (!e) this.say("Nothing is selected.");
		else try {
			await up(e), this.say("Copied");
		} catch {
			this.say("The browser did not allow copying.");
		}
	}
	focusTerminal() {
		this.compose.el.hidden ? this.pane(this.active)?.focus() : this.compose.focus();
	}
	onKey(e, t) {
		if (e.type !== "keydown") return !0;
		let n = e.ctrlKey || e.metaKey, r = e.key;
		if (e.metaKey && !e.ctrlKey && r.toLowerCase() === "c" || e.ctrlKey && e.shiftKey && r.toLowerCase() === "c") return t.selection() && (e.preventDefault(), this.copySelection()), !1;
		if (e.metaKey && !e.ctrlKey && r.toLowerCase() === "v" || e.ctrlKey && e.shiftKey && r.toLowerCase() === "v") return !1;
		if (e.metaKey && !e.ctrlKey && r.toLowerCase() === "f" || e.ctrlKey && e.shiftKey && r.toLowerCase() === "f") return e.preventDefault(), this.openSearch(), !1;
		if (n && !e.altKey && (r === "=" || r === "+")) return e.preventDefault(), this.setFont(this.font + 1), !1;
		if (n && !e.altKey && r === "-") return e.preventDefault(), this.setFont(this.font - 1), !1;
		if (n && !e.altKey && r === "0") return e.preventDefault(), this.setFont(Ap.first), !1;
		if (e.altKey && e.shiftKey && !n) {
			if (e.code === "KeyT") return e.preventDefault(), this.newSession(), !1;
			if (e.code === "ArrowRight" || e.code === "ArrowLeft") return e.preventDefault(), this.step(e.code === "ArrowRight" ? 1 : -1), !1;
		}
		return !0;
	}
	step(e) {
		let t = this.sessions.map((e) => e.id), n = t[(t.indexOf(this.active) + e + t.length) % t.length];
		n && n !== this.active && this.openSession(n, +(this.shown.indexOf(this.active) === 1));
	}
	setFont(e) {
		this.font = Math.min(Ap.max, Math.max(Ap.min, Math.round(e))), vp("font", this.font);
		for (let e of this.panes.values()) e.setFont(this.font);
	}
	scrolled(e) {
		e && (this.hint = Date.now()), this.paintJump();
	}
	async latest() {
		this.hint = 0, this.jump.hidden = !0;
		try {
			await this.control.request("latest", { session: this.active });
		} catch {}
		let e = this.pane(this.active);
		e && (e.scrolled = !1), e?.focus();
	}
	openSearch() {
		this.search.open = !0, this.searchBar.hidden = !1, this.searchInput.focus(), this.searchInput.select();
	}
	closeSearch() {
		this.search.open = !1, this.searchBar.hidden = !0, clearTimeout(this.searchTimer), this.search.query && this.latest(), this.search.query = "", this.pane(this.active)?.focus();
	}
	searchSoon() {
		clearTimeout(this.searchTimer), this.searchTimer = setTimeout(() => this.searchStep("first"), 280);
	}
	async searchStep(e) {
		let t = this.searchInput.value;
		if (this.search.query = t, !t) this.searchCount.textContent = "";
		else try {
			await this.control.request("search", {
				session: this.active,
				query: t,
				step: e === "first" ? "first" : this.search.started ? e : "first"
			}), this.search.started = !0;
			let n = await this.control.request("count", {
				session: this.active,
				query: t
			});
			this.searchCount.textContent = n.count ? `${n.count} line${n.count === 1 ? "" : "s"}` : "No matches";
		} catch (e) {
			this.searchCount.textContent = e.message;
		}
	}
	chooseFiles() {
		this.fileInput.click();
	}
	async upload(e) {
		if (!e.length) return;
		let t = this.active;
		for (let n of e) {
			let e = n.name && n.name !== "image.png" ? n : new File([n], `pasted-${(/* @__PURE__ */ new Date()).toISOString().replace(/[:.]/g, "-")}.${(n.type.split("/")[1] || "bin").replace("jpeg", "jpg")}`, { type: n.type }), r = this.say(`Uploading ${e.name}…`, 12e4);
			try {
				let n = await this.control.upload(t, e, (t) => {
					r.textContent = `Uploading ${e.name} ${Math.round(t * 100)}%`;
				});
				r.remove(), this.say(`Uploaded to ${n.path}`), this.pane(t)?.send(`${Xf(n.path)} `);
			} catch (t) {
				r.remove(), this.say(`Could not upload ${e.name}: ${t.message}`, 6e3);
			}
		}
	}
	async toggleFull() {
		if (this.full) this.pseudo = !1, document.fullscreenElement && await document.exitFullscreen().catch(() => {}), this.full = !1, this.paintFull(), this.fit();
		else {
			this.full = !0, this.pseudo = !0, this.paintFull();
			try {
				await this.requestFullscreen({ navigationUI: "hide" }), this.pseudo = !1;
			} catch {}
			this.fit();
		}
	}
	async wantLock() {
		if (this.awake && "wakeLock" in navigator && document.visibilityState === "visible") try {
			this.lock = await navigator.wakeLock.request("screen");
		} catch {}
	}
	toggleAwake() {
		this.awake = !this.awake, vp("awake", this.awake), this.awake ? this.wantLock() : (this.lock?.release?.().catch(() => {}), this.lock = null);
	}
	toggleCompose(e = this.compose.el.hidden) {
		this.compose.el.hidden = !e, this.root.dataset.compose = e ? "1" : "0", this.btn.type.setAttribute("aria-pressed", String(e)), e ? this.compose.focus() : (this.compose.stop(), this.pane(this.active)?.focus()), this.fit();
	}
	openLink(e) {
		window.open(e, "_blank", "noopener,noreferrer");
	}
	contextMenu(e, t) {
		let n = this.pane(this.active);
		this.layer.open(a([
			{
				label: "Copy",
				icon: "copy",
				run: () => this.copySelection(),
				disabled: !n?.selection()
			},
			{
				label: "Paste",
				icon: "paste",
				run: () => this.pasteClipboard()
			},
			{
				label: "Select text…",
				icon: "select",
				run: () => this.selectSheet()
			},
			"-",
			{
				label: "Search",
				icon: "search",
				run: () => this.openSearch()
			},
			{
				label: "Upload files…",
				icon: "upload",
				run: () => this.chooseFiles()
			},
			{
				label: "Clear screen",
				icon: "eraser",
				run: () => n?.clear()
			},
			{
				label: "New terminal",
				icon: "plus",
				run: () => this.newSession()
			},
			{
				label: "More…",
				icon: "more",
				run: () => this.mainMenu(this.btn.more)
			}
		], this.layer), {
			anchor: { getBoundingClientRect: () => ({
				bottom: t,
				right: e,
				left: e,
				top: t
			}) },
			label: "Terminal menu",
			onclose: () => n?.focus()
		});
	}
	tabMenu(e, t) {
		this.layer.open(a([
			{
				label: "Rename…",
				icon: "edit",
				run: () => this.renameSheet(e)
			},
			{
				label: "Move left",
				icon: "left",
				disabled: this.sessions.findIndex((t) => t.id === e) <= 0,
				run: () => this.move(e, -1)
			},
			{
				label: "Move right",
				icon: "right",
				disabled: this.sessions.findIndex((t) => t.id === e) >= this.sessions.length - 1,
				run: () => this.move(e, 1)
			},
			{
				label: "Show in the second pane",
				icon: "split",
				run: () => this.openSession(e, 1)
			},
			"-",
			{
				label: "Close terminal",
				icon: "x",
				danger: !0,
				run: () => this.closeSession(e)
			}
		], this.layer), {
			anchor: { getBoundingClientRect: () => ({
				bottom: t.clientY,
				right: t.clientX,
				left: t.clientX,
				top: t.clientY
			}) },
			label: "Terminal"
		});
	}
	move(e, t) {
		let n = this.sessions.map((e) => e.id), r = n.indexOf(e), i = r + t;
		i < 0 || i >= n.length || (n.splice(i, 0, n.splice(r, 1)[0]), this.reorder(n));
	}
	mainMenu(e) {
		let t = this.pane(this.active);
		this.layer.open(a([
			{ head: this.titleOf(this.active) },
			{
				label: "New terminal",
				icon: "plus",
				hint: "Alt+Shift+T",
				run: () => this.newSession()
			},
			{
				label: "All terminals…",
				icon: "list",
				run: () => this.sessionsSheet()
			},
			{
				label: "Split view",
				icon: "split",
				checked: this.shown.length > 1,
				run: () => this.toggleSplit()
			},
			{
				label: "Rename…",
				icon: "edit",
				run: () => this.renameSheet(this.active)
			},
			{
				label: "Close terminal",
				icon: "x",
				run: () => this.closeSession(this.active)
			},
			"-",
			{
				label: "Search",
				icon: "search",
				hint: "Ctrl+Shift+F",
				run: () => this.openSearch()
			},
			{
				label: "Copy",
				icon: "copy",
				hint: "Ctrl+Shift+C",
				run: () => this.copySelection()
			},
			{
				label: "Paste",
				icon: "paste",
				hint: "Ctrl+Shift+V",
				run: () => this.pasteClipboard()
			},
			{
				label: "Select text…",
				icon: "select",
				run: () => this.selectSheet()
			},
			{
				label: "Upload files…",
				icon: "upload",
				run: () => this.chooseFiles()
			},
			{
				label: "Type a line",
				icon: "keyboard",
				checked: !this.compose.el.hidden,
				run: () => this.toggleCompose()
			},
			{
				label: "Key bar",
				icon: "keyboard",
				checked: !this.keybar.el.hidden,
				run: () => {
					this.keysPref = this.keybar.el.hidden, vp("keys", this.keysPref), this.applyKeys();
				}
			},
			"-",
			{
				label: "Larger text",
				icon: "font",
				hint: "Ctrl+=",
				run: () => this.setFont(this.font + 1)
			},
			{
				label: "Smaller text",
				icon: "font",
				hint: "Ctrl+-",
				run: () => this.setFont(this.font - 1)
			},
			{
				label: "Theme…",
				icon: "theme",
				run: () => this.themeSheet()
			},
			{
				label: "Keep the screen on",
				icon: "awake",
				checked: this.awake,
				disabled: !("wakeLock" in navigator),
				run: () => this.toggleAwake()
			},
			{
				label: this.full ? "Leave full screen" : "Full screen",
				icon: this.full ? "unfull" : "full",
				run: () => this.toggleFull()
			},
			"-",
			{
				label: "Clear screen",
				icon: "eraser",
				run: () => t?.clear()
			},
			{
				label: "Reconnect",
				icon: "reconnect",
				run: () => {
					this.control.poke(), t?.reconnect();
				}
			},
			{
				label: "Fit to this window",
				icon: "full",
				run: () => t?.refit(!0)
			},
			"-",
			{
				label: "Close all terminals",
				icon: "trash",
				danger: !0,
				run: () => this.closeAll()
			},
			{
				label: "Help",
				icon: "help",
				run: () => this.helpSheet()
			}
		], this.layer), {
			anchor: e,
			label: "Terminal menu",
			onclose: () => t?.focus()
		});
	}
	sheet(t, n, { anchor: i, wide: a = !1, onclose: o } = {}) {
		return this.layer.open(e("div.gt-sheet", {}, e("header", {}, e("h2", { text: t }), r("x", "Close", () => this.layer.close())), n), {
			anchor: i,
			label: t,
			wide: a,
			onclose: o
		});
	}
	sessionsSheet(t) {
		let i = np(this.sessions, this.home), a = this.sessions.map((t, n) => e("div.gt-srow", { dataset: { active: t.id === this.active ? "1" : "0" } }, e("button.gt-sbtn", {
			type: "button",
			onclick: () => {
				this.layer.close(), this.openSession(t.id);
			}
		}, e("span.gt-dot", { dataset: { state: this.panes.get(t.id)?.state || "idle" } }), e("span.gt-stext", {}, e("b", { text: i[n] }), e("small", { text: [
			t.cwd.replace(this.home, "~"),
			t.command === "bash" ? "" : t.command,
			ep(t.activity, this.clock || Date.now() / 1e3),
			t.attached > 1 ? `${t.attached} devices` : ""
		].filter(Boolean).join(" · ") }))), r("edit", `Rename ${i[n]}`, () => this.renameSheet(t.id)), r("x", `Close ${i[n]}`, () => {
			this.layer.close(), this.closeSession(t.id);
		})));
		this.sheet("Terminals", e("div.gt-slist", {}, a.length ? a : e("p.gt-empty", { text: "No terminals yet." }), e("button.gt-primary", {
			type: "button",
			onclick: () => {
				this.layer.close(), this.newSession();
			}
		}, n("plus"), "New terminal")), {
			anchor: t,
			wide: !0
		});
	}
	renameSheet(t) {
		let n = this.sessions.find((e) => e.id === t), r = e("input", {
			type: "text",
			value: n?.manual ? n.title : this.titleOf(t),
			maxlength: "60",
			"aria-label": "Name",
			autofocus: !0,
			autocomplete: "off",
			spellcheck: "false"
		}), i = () => {
			this.layer.close(), this.rename(t, r.value.trim());
		};
		r.addEventListener("keydown", (e) => {
			e.key === "Enter" && (e.preventDefault(), i());
		}), this.sheet("Rename terminal", e("div.gt-form", {}, r, e("div.gt-actions", {}, e("button", {
			type: "button",
			onclick: () => {
				this.layer.close(), this.rename(t, "");
			},
			text: "Use the folder name"
		}), e("button.gt-primary", {
			type: "button",
			onclick: i,
			text: "Save"
		})))), queueMicrotask(() => r.select());
	}
	confirm(t, n, r) {
		return new Promise((i) => {
			let a = !1, o = (e) => {
				a || (a = !0, i(e));
			};
			this.sheet(t, e("div.gt-form", {}, e("p", { text: n }), e("div.gt-actions", {}, e("button", {
				type: "button",
				onclick: () => {
					this.layer.close();
				},
				text: "Cancel"
			}), e("button.gt-primary.gt-danger", {
				type: "button",
				onclick: () => {
					o(!0), this.layer.close();
				},
				text: r
			}))), { onclose: () => o(!1) });
		});
	}
	themeSheet() {
		this.sheet("Theme", a(jp.map(([e, t]) => ({
			label: t,
			icon: "theme",
			checked: this.theme === e,
			run: () => {
				this.theme = e, vp("theme", e), this.paintTheme();
			}
		})), this.layer));
	}
	selectSheet() {
		let t = this.pane(this.active), n = t ? t.text() : "", r = e("pre.gt-selectable", {
			tabindex: "0",
			text: n
		});
		this.sheet("Select text", e("div.gt-selection", {}, r, e("div.gt-actions", {}, e("button", {
			type: "button",
			text: "Copy all",
			onclick: async () => {
				try {
					await up(n), this.say("Copied");
				} catch {
					this.say("The browser did not allow copying.");
				}
				this.layer.close();
			}
		}), e("button.gt-primary", {
			type: "button",
			text: "Done",
			onclick: () => this.layer.close()
		}))), { wide: !0 }), queueMicrotask(() => {
			r.scrollTop = r.scrollHeight;
		});
	}
	helpSheet() {
		this.sheet("Terminals", e("div.gt-help", {}, e("p", { text: "Each terminal keeps running in your Computer when this page closes. Open the Computer on another device and the same terminals are there." }), e("dl", {}, Mp.flatMap(([t, n]) => [e("dt", { text: t }), e("dd", {}, e("kbd", { text: n }))])), e("ul", {}, Np.map((t) => e("li", { text: t })))), { wide: !0 });
	}
	text() {
		return this.pane(this.active)?.text(1e3) ?? "";
	}
	type(e) {
		this.sendActive(e);
	}
};
customElements.define("vok-terminal", Ip);
//#endregion
