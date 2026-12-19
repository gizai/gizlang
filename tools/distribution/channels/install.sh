#!/bin/sh
# SPDX-FileCopyrightText: 2026 Giz Inc.
# SPDX-License-Identifier: Apache-2.0

# Install Vok: curl -fsSL https://vok.sh/install | sh
# Profiles: --profile @PROFILES_PIPE@ (default: @DEFAULT_PROFILE@; use --profile ai for native GPU inference)
#
# This script downloads the official installer for your platform from its
# content address, checks its SHA-256 against that address and runs it. The
# installer verifies the release signature and every file hash before it
# activates the version. Nothing needs root. Docs: https://vok.sh/docs/quickstart
#
# Options (sh -s -- OPTION...):
#   --profile PROFILE      install profile: @PROFILES_CSV@ (default: @DEFAULT_PROFILE@)
#   --full                 shorthand for --profile full (install all public components up front)
#   --with C1,C2,...       install additional components up front (e.g. llm,db,compiler)
#   --yes                  approve component downloads without interactive prompting
#   --version VERSION      install this published version (default: the newest)
#   --no-modify-path       do not add the bin directory to shell profiles
#   --installer FILE       use this downloaded installer (the npm and Homebrew
#                          packages carry it); its SHA-256 is checked the same way
#   --if-missing           do nothing when this version is installed already
#                          (the package wrappers run it before each command)
# Environment: @VARIABLES@_INSTALL (default ~/@HOME@), VOK_INSTALL_PROFILE, VOK_YES=1, NO_MODIFY_PATH=1, NO_NEXT=1
#   (no next command: the npm package runs the one it was given).
#
# Everything runs inside main(), called on the last line, so a download that
# is cut off does nothing.

set -u

SITE="https://vok.sh"
PLATFORM="https://vok.sh"
DOCS="$PLATFORM/docs/quickstart"
# The access token this script was served for (the server writes it here), or empty.
ACCESS=''

# Published installers: target, version, installer SHA-256.
# Generated from $SITE/api/releases when this script was served.
releases() {
	cat <<'RELEASES'
@RELEASES@
RELEASES
}

say() { printf '%s\n' "$*"; }
fail() { printf '@COMMAND@-install: %s\n' "$*" >&2; exit 1; }

detect_target() {
	os=$(uname -s)
	arch=$(uname -m)
	case "$arch" in
		x86_64 | amd64) arch=x86_64 ;;
		aarch64 | arm64) arch=aarch64 ;;
		*) fail "unsupported CPU architecture: $arch. Supported platforms: $PLATFORM/download" ;;
	esac
	case "$os" in
		Linux)
			# The Linux release is static, its LLVM too: one release runs on glibc and musl (Alpine) alike.
			target="$arch-unknown-linux-gnu" ;;
		Darwin)
			target="$arch-apple-darwin" ;;
		MINGW* | MSYS* | CYGWIN* | Windows_NT)
			fail "on Windows, run in PowerShell: irm $SITE/install.ps1 | iex" ;;
		*) fail "unsupported operating system: $os. Supported platforms: $PLATFORM/download" ;;
	esac
}

# Sets digest and version from the table, or explains what exists.
select_release() {
	digest=""
	[ -n "$(releases)" ] || fail "no Vok release supports this install script yet. Download an installer: $PLATFORM/download"
	found=$(releases | while read -r t v d; do
		if [ "$t" = "$target" ] && { [ -z "$wanted" ] || [ "$v" = "$wanted" ]; }; then say "$v $d"; break; fi
	done)
	if [ -n "$found" ]; then version=${found% *}; digest=${found#* }; return; fi
	available=$(releases | while read -r t v d; do if [ "$t" = "$target" ]; then printf ' %s' "$v"; fi; done)
	if [ -n "$available" ]; then fail "$name $wanted is not published for $target. Published:$available"; fi
	platforms=$(releases | while read -r t v d; do printf '\n  %s' "$t"; done)
	[ -n "$platforms" ] || fail "no $name release supports this install script yet. Release status: $PLATFORM/download"
	fail "no $name release for $target yet. Published platforms:$platforms
Release status: $PLATFORM/download"
}

download() { # URL FILE
	if command -v curl >/dev/null 2>&1; then
		curl_bar="-sS"
		if [ -t 2 ] && [ -z "${CI:-}" ] && [ -z "${NO_NEXT:-}" ]; then curl_bar="--progress-bar"; fi
		if [ -n "$KEY" ]; then curl --proto '=https' --tlsv1.2 --compressed -fL $curl_bar --retry 3 -H "Authorization: Bearer $KEY" -o "$2" "$1"
		else curl --proto '=https' --tlsv1.2 --compressed -fL $curl_bar --retry 3 -o "$2" "$1"; fi
	elif command -v wget >/dev/null 2>&1; then
		if [ -n "$KEY" ]; then wget --https-only -q --header="Authorization: Bearer $KEY" -O "$2" "$1"
		else wget --https-only -q -O "$2" "$1"; fi
	elif command -v node >/dev/null 2>&1; then
		# The npm package runs this script, so Node.js is there even where curl and wget are not (node:*-slim, a minimal WSL).
		node -e 'const [u, f, k] = process.argv.slice(1);
const https = require("https"), fs = require("fs");
const origin = new URL(u).origin;
function get(at, left) {
	if (!at.startsWith("https://")) { console.error("not https: " + at); process.exit(1); }
	const headers = k && new URL(at).origin === origin ? { Authorization: "Bearer " + k } : {};
	https.get(at, { headers }, (r) => {
		if (r.statusCode >= 300 && r.statusCode < 400 && r.headers.location && left > 0) {
			r.resume();
			return get(new URL(r.headers.location, at).toString(), left - 1);
		}
		if (r.statusCode !== 200) { console.error("HTTP " + r.statusCode + " for " + at); process.exit(1); }
		r.pipe(fs.createWriteStream(f)).on("error", (e) => { console.error(e.message); process.exit(1); });
	}).on("error", (e) => { console.error(e.message); process.exit(1); });
}
get(u, 5);' "$1" "$2" "$KEY"
	else
		fail "curl, wget or node is required"
	fi
}

sha256() {
	if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | cut -d ' ' -f 1
	elif command -v shasum >/dev/null 2>&1; then shasum -a 256 "$1" | cut -d ' ' -f 1
	elif command -v openssl >/dev/null 2>&1; then openssl dgst -sha256 -r "$1" | cut -d ' ' -f 1
	else fail "sha256sum, shasum or openssl is required to check the installer"
	fi
}

shorten_home() {
	case "$1" in
		"${HOME:-/nonexistent}"/*) printf '~%s' "${1#"$HOME"}" ;;
		*) printf '%s' "$1" ;;
	esac
}

add_line() { # FILE LINE ENV: append LINE, unless FILE reads the file ENV already
	if [ -f "$1" ] && grep -qF "\"$3\"" "$1"; then return; fi
	if printf '\n%s\n' "$2" >>"$1"; then
		short_p=$(shorten_home "$1")
		changed="${changed:+$changed }$short_p"
		if [ -z "${first_changed:-}" ]; then first_changed="$1"; fi
	fi
}

# One line in each profile sources $root/env, which adds bin to PATH once.
modify_path() {
	bin="$root/bin"
	cat >"$root/env" <<ENV
# Added by the $name installer.
case ":\${PATH}:" in *":$bin:"*) ;; *) export PATH="$bin:\$PATH" ;; esac
ENV
	cat >"$root/env.fish" <<ENV
# Added by the $name installer.
if not contains -- "$bin" \$PATH; set -gx PATH "$bin" \$PATH; end
ENV
	# A removed toolchain leaves this line behind: an unguarded one fails in each new shell, and a desktop login stops at it.
	line="[ ! -f \"$root/env\" ] || . \"$root/env\""
	zshrc="${ZDOTDIR:-$HOME}/.zshrc"
	os_now=$(uname -s 2>/dev/null || echo "")
	first_changed=""
	for rc_file in "$HOME/.profile" "$HOME/.bashrc" "$HOME/.bash_profile" "$zshrc"; do
		case "$rc_file" in
			"$HOME/.profile" | "$HOME/.bashrc") [ "$os_now" != "Darwin" ] || [ -f "$rc_file" ] || continue ;;
			"$HOME/.bash_profile") [ -f "$rc_file" ] || continue ;;
			"$zshrc") [ -f "$rc_file" ] || command -v zsh >/dev/null 2>&1 || continue ;;
		esac
		add_line "$rc_file" "$line" "$root/env"
	done
	if command -v fish >/dev/null 2>&1 || [ -d "$HOME/.config/fish" ]; then
		mkdir -p "$HOME/.config/fish/conf.d"
		fishline="test -f \"$root/env.fish\"; and source \"$root/env.fish\""
		fishrc="$HOME/.config/fish/conf.d/$command.fish"
		add_line "$fishrc" "$fishline" "$root/env.fish"
	fi
	# Link into ~/.local/bin when it is on PATH (or already exists) and has no conflicting non-vok binary,
	# so the command works immediately in non-login shells and CI containers without sourcing a profile.
	local_bin="$HOME/.local/bin"
	if [ -d "$local_bin" ] || case ":$PATH:" in *":$local_bin:"*) true ;; *) false ;; esac; then
		if mkdir -p "$local_bin" 2>/dev/null; then
			target_link="$local_bin/$command"
			if [ ! -e "$target_link" ] || [ -L "$target_link" ]; then
				ln -sf "$bin/$command" "$target_link" 2>/dev/null || true
			fi
		fi
	fi
	# Pick the source hint from the actually edited files (matching the active shell when that file was edited).
	case "${SHELL:-}" in
		*/zsh) rc=$zshrc ;;
		*/fish) rc=${fishrc:-$HOME/.profile} ;;
		*/bash) rc="$HOME/.bashrc" ;;
		*) rc="$HOME/.profile" ;;
	esac
	short_rc=$(shorten_home "$rc")
	case " $changed " in
		*" $short_rc "*) ;;
		*) [ -n "$first_changed" ] && rc="$first_changed" ;;
	esac
}

# The installer, `@COMMAND@ upgrade` and package reads send this token to vok.sh.
store_access() {
	[ -n "$ACCESS" ] || return 0
	config="${XDG_CONFIG_HOME:-$HOME/.config}/vokcloud"
	(umask 077 && mkdir -p "$config" && tmp=$(mktemp "$config/access-token.XXXXXX") && printf '%s\n' "$ACCESS" >"$tmp" && mv "$tmp" "$config/access-token") || fail "cannot store the access token in $config"
}

# A script not served with a key (npm, or a rerun) takes the key the way access.vok does: VOK_ACCESS_TOKEN, else the
# file. Only the downloads below use it, and only from $SITE. A value outside the token alphabet is refused whole, as
# access.vok refuses it, so a bad value is never sent.
resolve_access() {
	KEY=$ACCESS
	if [ -z "$KEY" ]; then KEY=$(printf '%s' "${VOK_ACCESS_TOKEN:-}" | tr -d ' \t\r\n'); fi
	if [ -z "$KEY" ] && [ -n "${HOME:-}" ]; then
		token_file="${XDG_CONFIG_HOME:-$HOME/.config}/vokcloud/access-token"
		if [ -r "$token_file" ]; then KEY=$(tr -d ' \t\r\n' <"$token_file" 2>/dev/null); fi
	fi
	case "$KEY" in *[!0-9a-z_]*) KEY='' ;; esac
}

main() {
	wanted=""
	local_installer=""
	profile="${VOK_INSTALL_PROFILE:-@DEFAULT_PROFILE@}"
	with_components=""
	auto_yes=0
	case "${VOK_YES:-0}" in 1|true|TRUE|yes|YES) auto_yes=1 ;; esac
	if_missing=0
	path_changes=1
	if [ -n "${NO_MODIFY_PATH:-}" ]; then path_changes=0; fi
	while [ $# -gt 0 ]; do
		case "$1" in
			--profile) [ $# -ge 2 ] || fail "--profile needs a value (@PROFILES_CSV@)"; profile=$2; shift 2 ;;
			--full) profile="full"; shift ;;
			--with) [ $# -ge 2 ] || fail "--with needs a comma-separated component list"; with_components=$2; shift 2 ;;
			--yes | -y) auto_yes=1; shift ;;
			--version) [ $# -ge 2 ] || fail "--version needs a value"; wanted=$2; [ "$wanted" = "latest" ] && wanted=""; shift 2 ;;
			--no-modify-path) path_changes=0; shift ;;
			--if-missing) if_missing=1; shift ;;
			--installer) [ $# -ge 2 ] || fail "--installer needs a value"; local_installer=$2; shift 2 ;;
			-h | --help) say "Usage: curl -fsSL $SITE/install | sh -s -- [--profile @PROFILES_PIPE@] [--full] [--with C1,C2] [--yes] [--version VERSION] [--no-modify-path]"; say "Docs: $DOCS"; exit 0 ;;
			*) fail "unknown option: $1 (see $DOCS)" ;;
		esac
	done
	case "$profile" in
		@PROFILES_PIPE@) ;;
		*) fail "unknown --profile: $profile (expected: @PROFILES_CSV@)" ;;
	esac
	name=Vok; command=@COMMAND@; variable=@VARIABLES@_INSTALL; root="${@VARIABLES@_INSTALL:-}"; home=@HOME@
	if [ -z "$root" ]; then
		[ -n "${HOME:-}" ] || fail "HOME is not set; set $variable to the installation directory"
		root="$HOME/$home"
		# An install from before the Vok rename lives in ~/.giz. Its installer upgrades it there, and a Vok installer
		# moves it to ~/.vok with all its files (former.vok), so the old home is the root until it has moved.
		if [ ! -e "$root" ] && [ -e "$HOME/.giz/bin/giz" ]; then root="$HOME/.giz"; fi
	fi
	if [ "$wanted" = latest ]; then wanted=""; fi
	case "$root" in
		/*) ;;
		*) fail "$variable must be an absolute path: $root" ;;
	esac
	case "$root" in
		*[\"\$\`\\]*) fail "$variable cannot contain quotes, \$, backquotes or backslashes: $root" ;;
	esac

	detect_target
	select_release
	if [ "$if_missing" = 1 ]; then
		for installed in "$root/versions/toolchain-$target-$version-"*; do
			if [ -f "$installed/release.json" ]; then exit 0; fi
		done
	fi

	work=$(mktemp -d 2>/dev/null || mktemp -d -t @COMMAND@) || fail "cannot create a temporary directory"
	trap 'rm -rf "$work"' EXIT
	trap 'rm -rf "$work"; exit 130' INT
	trap 'rm -rf "$work"; exit 143' TERM
	installer="$work/$command-installer"
	if [ -n "$local_installer" ]; then
		cp "$local_installer" "$installer" || fail "cannot read the installer $local_installer"
	else
		resolve_access
		if ! download "$SITE/objects/sha256/$digest" "$installer"; then
			fail "the installer download failed: $SITE/objects/sha256/$digest (check network or retry; if private access is required, set VOK_ACCESS_TOKEN)"
		fi
	fi
	actual=$(sha256 "$installer")
	[ "$actual" = "$digest" ] || fail "the installer SHA-256 is $actual, not $digest; nothing was installed"
	chmod u+x "$installer"

	store_access
	mkdir -p "$root" || fail "cannot create $root"
	# Self-heal any stale or mismatched bin/vok inside an owned Vok root before running the verified installer.
	if [ -e "$root/bin/vok" ] && { [ "$root" = "${HOME}/@HOME@" ] || [ -f "$root/active-toolchain" ] || [ -f "$root/.vok-install" ] || [ -d "$root/versions" ]; }; then
		rm -f "$root/bin/vok" 2>/dev/null || true
	fi
	# The installer's own report is for a direct run; here the one summary line below says it.
	report=$("$installer" --root "$root") || { printf '%s\n' "$report" >&2; fail "the installer failed; the previous version, if any, stays active"; }
	# A release from before the Vok rename names its command giz.
	if [ ! -e "$root/bin/$command" ] && [ -e "$root/bin/giz" ]; then command=giz; fi

	changed=""
	# A root in the temporary folder outside the home (a trial install) goes away: a shell profile that sources it
	# would fail in every later shell, so the profiles stay as they are.
	case "$root" in "$HOME"/*) ;; "${TMPDIR:-/tmp}"/* | /tmp/*) path_changes=0 ;; esac
	if [ "$path_changes" = 1 ]; then modify_path; fi
	@VARIABLES@_VERSION="$version" "$root/bin/$command" --version >/dev/null || fail "$root/bin/$command does not run on this computer"
	printf 'vok %s\n' "$version" >"$root/.vok-install" 2>/dev/null || true
	if [ -n "$with_components" ]; then
		case "$with_components" in *[!a-z0-9,_-]*) fail "invalid --with component list: $with_components" ;; esac
	fi
	if [ "$profile" != "minimal" ] || [ -n "$with_components" ]; then
		set --
		if [ "$profile" != "minimal" ]; then set -- "$@" --profile "$profile"; fi
		if [ -n "$with_components" ]; then set -- "$@" "$with_components"; fi
		# Explicitly requesting --profile ai|dev|full or --with on the install script is explicit consent (piped stdin has no TTY).
		set -- "$@" --yes
		@VARIABLES@_VERSION="$version" "$root/bin/$command" component add "$@" || fail "component installation failed for profile=$profile"
	fi
	shown=$(shorten_home "$root")
	# Measure only the installed version + bin (avoid scanning user data/models/apps inside $root).
	kb=$(du -sk "$root/bin" "$root/versions/toolchain-$target-$version-"* 2>/dev/null | awk '{s+=$1} END {print s+0}')
	if [ "${kb:-0}" -ge 1024 ]; then
		size_text="$(( (kb + 512) / 1024 )) MB"
	else
		size_text="${kb:-0} KB"
	fi
	check="✓"
	if [ -t 1 ] && [ -z "${NO_COLOR:-}" ]; then check=$(printf '\033[32m✓\033[0m'); fi
	say "$check $name $version installed ($size_text in $shown)"
	# PATH text only when a profile changed: under --no-modify-path (the npm package) the command is already found.
	if [ -n "$changed" ]; then
		say "  Added $shown/bin to PATH in: $changed (run: source $(shorten_home "$rc"))"
	fi
	if [ -z "${NO_NEXT:-}" ]; then
		say ""
		say "  First build: compiler and native tools (Linux x64: about 100 MiB download, over 320 MiB on disk). See vok component list."
		say "  Next:  vok init hello && cd hello && vok run main.vok"
		say "     or: vok serve qwen3.5-0.8b"
		say "  Docs:  $DOCS"
	fi
}

main "$@"
