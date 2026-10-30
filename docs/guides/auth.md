---
description: Accounts, sessions, teams and sign-in in a GizWeb app, with the library's identity module.
---
# Accounts and sign-in with GizWeb

GizWeb's identity module, `Auth`, gives an app its people: accounts, sessions, mailbox
proofs, teams with roles, API tokens, devices, passkeys and sign-in with an external
provider. The library keeps the rules and the rows. Your app writes the routes and the
pages, and it passes the words and the actions to the components.

- Every record is a row in the app's database (GizDB or SQL). `Auth.install` makes the
  tables.
- A session is a row. The cookie holds an opaque id. The database keeps only its digest,
  so a stolen database does not sign anyone in.
- Passwords are an option. An app that does not keep them never stores a hash.
- The working example is `tests/web/auth/run.giz`. It runs every rule below against a
  GizDB folder.

## Run a complete sign-in app

After [installing the toolchain](../quickstart.md), copy the
[sign-in example](https://github.com/gizai/gizlang/tree/main/examples/web/sign-in) into an empty project folder.
It contains the complete `main.giz`, including database setup, account provisioning, sign-in routes, a protected
page and sign-out. Set a password and a stable session secret in that folder:

```sh
export APP_PASSWORD='choose-a-local-password'
export APP_SESSION_SECRET='choose-a-stable-secret-of-at-least-32-characters'
giz run main.giz
```

1. Open `http://127.0.0.1:8080/`. The guest is redirected to `/auth/sign-in`.
2. Sign in as `owner@example.com` with `APP_PASSWORD`. The private page appears.
3. Press **Sign out**. Opening `/` again requires sign-in.
4. Restart the app with the same settings: the account remains in `data/auth`.

This is a local example. It uses password sign-in and explicitly refuses mail delivery; the email-link path does
not pretend to send mail. Configure HTTPS, your public origin and a real mail sender before public deployment.
Changing the environment password does not overwrite the stored account's password.

The complete example:

```typescript gizlang file="examples/web/sign-in/main.giz"
// A local password sign-in example. Configure a real mail sender before enabling links.
import {System} from "gizlang:system";
import * as Http from "gizlang:http";
import * as Web from "gizweb";
import * as Auth from "gizweb:auth/main";
import * as Data from "gizdb:data";
import * as Embedded from "gizdb:embedded";
import {parseI64} from "gizlang:text";

type Context = {sys: System; db: Data.Db;};

function main(sys: System): i64 {
    const secret = sys.environment("APP_SESSION_SECRET") ?? "";
    const password = sys.environment("APP_PASSWORD") ?? "";
    if (secret.length < 32 || password.length < 12) {
        sys.printError("Set APP_SESSION_SECRET (32+ characters) and APP_PASSWORD (12+ characters).");
        return 2;
    }
    const port = parseI64(sys.environment("APP_PORT") ?? "8080").valueOr(8080);
    const origin = `http://127.0.0.1:${port}`;
    const shell = Web.shell("en", [], Web.uiStyle());
    const serving = {...Web.serving(), threads: 1};
    return Web.listen(sys, port, shell, serving, (own: System) => {
        const store = Embedded.open(own, "data/auth").mapErr(e => { own.printError(e.message); return e; })!;
        const db = Data.connect(store, undefined, "app").mapErr(e => { own.printError(e.message); return e; })!;
        Auth.install(db);
        // Provision once; an existing account with a different password is refused.
        match (Auth.signIn(own, db, "owner@example.com", password)) {
            Result.ok(person) => {}
            Result.err(reason) => { Auth.signUp(own, db, "owner@example.com", "Owner", password, own.time()); }
        }
        const context: Context = {sys: own, db: db};
        const site: Auth.Site<Context> = {
            prefix: "/auth", home: "/", origin: origin, title: "Private notes",
            password: true, secret: utf8(secret),
            db: (c) => c.db, sys: (c) => c.sys, shell: (c) => shell,
            mail: (c, to, link) => false
        };
        let routes = Auth.routes(site);
        routes.push(Web.route("GET", "/", (c: Context, request: Http.Request, params: Http.Params): Http.Response => {
            const person = Auth.person(site, c, request, c.sys.time());
            if (person === undefined) {
                return Http.Response(303, [Http.Header("location", "/auth/sign-in")], b"");
            }
            return Web.page(request, shell, "Private notes", utf8(
                "<h1>You are signed in</h1><form method=\"post\" action=\"/auth/sign-out\"><button>Sign out</button></form>"
            ), "no-store");
        }));
        const router = Http.router(routes);
        return (request: Http.Request): Http.Response => Web.serve(router, context, request);
    });
}
```

## The tables

| Table | Holds |
| --- | --- |
| `users` | A person: email, name, password hash and salt (empty when the app keeps no passwords), created, signed-out time, verified time |
| `sessions` | A session: the digest of its token, the person, the device label, created, last seen, expiry, revoked time |
| `orgs`, `members`, `invites` | A team, who is in it with which role, and invitations (stored as digests) |
| `account_tokens` | A mailbox proof: a verification, a sign-in link or a password reset, each one use, with its own expiry |
| `api_tokens` | An API token (`t.` prefix, bearer), by digest, with its name, last characters, expiry and revoke |
| `passkeys` | A passkey: its credential id, its COSE algorithm, its COSE public key and its signature counter |
| `identities` | A provider's subject (provider and subject) linked to a person, with whether the link is active and the directory's profile |
| `two_factor` | A person's authenticator secret (base32), the digest of their backup code, whether two-factor sign-in is on and the last step used |
| `group_roles` | A directory group of a connection, mapped to a team and a role |

## Sign-in in one call

`Auth.routes(site)` gives an app its sign-in pages. The following is an integration fragment; `Ctx`, `send`,
`secret` and `routes` belong to the host app. Use the complete example above for a runnable program:

```ts
const site: Auth.Site<Ctx> = {
    prefix: "/auth", home: "/", origin: "https://notes.example", title: "Notes", password: false, secret,
    db: (c) => c.db, sys: (c) => c.sys, shell: (c) => c.shell,
    mail: (c, to, link) => send(c, to, "Your sign-in link", link),
};
routes.push(...Auth.routes(site));
```

- `GET /auth/sign-in` shows the `SignIn` panel. Without passwords it has one button, which mails a link.
- `POST /auth/link` mails a one-use link to the address. A new address gets an account. The page says the same for any
  address, so it does not tell who has an account.
- `GET /auth/link?token=…` signs the person in, sets the session cookie and goes to `home`.
- With `password: true`, `POST /auth/sign-in` checks the password, and the panel offers the link as a second button.
- `POST /auth/sign-out` ends this session and clears the cookie.
- `Auth.person(site, context, request, now)` is the signed-in person of a request, or nothing. A page checks it.

The link starts with `origin`, never with the request's `Host`, which a client chooses. Call `Auth.install(db)` once
before serving.

## Accounts and passwords

- `Auth.signUp(sys, db, email, name, password, now)` makes an account. An empty password
  makes an account that signs in by link, by passkey or by provider only.
- `Auth.signIn(sys, db, email, password)` checks a password. A failed sign-in gives the same
  message whether the address exists or not. The store counts the failures of an address, so
  every process sees them: after 10 within 15 minutes, `signIn` refuses that address with a
  429 and `Auth.SIGN_IN_PAUSED` until the window ends. A right password clears the count.
- `Auth.linkFor(sys, db, email, purpose, now)` makes a one-use proof for `verify`, `login`
  or `reset`, and returns the raw value to send by mail. The database keeps its digest.
- `Auth.verifyMailbox`, `Auth.signInWithLink` and `Auth.resetPassword` use a proof. A reset
  also ends every session of the person, and it gives the person, to sign in.
- `Auth.linkOpen(db, raw, purpose, now)` says whether a link is live without using it, for a
  page that shows the form the link opens.
- `Auth.insertPerson(db, person)` adds an account with the id it already has (an importer's
  principal id and its hash). The address is kept in lower case, and a taken one is refused.

## Sessions and devices

- `Auth.startSession(sys, db, person, label, now)` makes a session and returns its token.
  Set it as the cookie named `Auth.COOKIE` (`__Host-s`).
- `Auth.current(db, secret, request, now)` reads the cookie or a bearer token. It answers
  the person, or nothing for a session that is revoked, expired or signed out.
  `Auth.personOf(db, secret, token, now)` answers the same for a token the app already has.
  `Auth.personById(db, id)` reads a person by id. A new person's id is a random UUID.
- `Auth.signOut(db, token, now)` ends this device. `Auth.signOutEverywhere(db, person, now)`
  ends all of them.
- `Auth.devicesOf(db, person, now)` lists the open sessions, newest first. A row names its
  session by `digest`, and `Auth.revokeDevice(db, person, digest, now)` ends one. Another
  person's digest changes nothing.
- A session that is not used for a while is still valid until its expiry. The last-seen
  time is updated at most once a minute.

## Teams and roles

`Auth.Teams` holds the rules of a team and `Auth.Gate` reads them. The roles are `owner`,
`manager`, `editor`, `viewer` and `commenter`. A manager invites people and changes the roles
of people who are not owners. Only an owner changes an owner, and a team keeps at least one
owner.

- `Auth.Teams.create(sys, db, person, name, reserved, now)` makes a team, with the founder as
  its owner.
- `Auth.Teams.invite(sys, db, actor, team, role, now)` returns the raw invitation once. The
  database keeps its digest. `Auth.Teams.invited(db, raw, now)` names its team while it works, and
  `Auth.Teams.join(db, person, raw, now)` accepts it, once.
- `Auth.Gate.allows(member, needed)` answers the one policy a route checks. Pass it the member row
  from `Auth.Teams.membership`, when the person is in the team.

## API tokens

- `Auth.newApiToken(sys, db, person, name, expires, now)` returns the token once. Show it
  with a `Tokens` component when `fresh` is set; the app never shows it again.
- `Auth.tokensOf(db, person)` lists the tokens. A row names its token by `digest`, and
  `Auth.revokeApiToken(db, person, digest, now)` revokes one.

## Passkeys

- `Auth.Passkey.challenge(sys, secret, now)` makes the challenge for a ceremony. It lasts five
  minutes and keeps no table: its time and random bytes are sealed with an HMAC under the app
  secret.
- `Auth.addPasskey(...)` checks an attestation (`none` or self-attested `packed`) and stores
  the key. `Auth.signInWithPasskey(...)` checks the assertion and refuses a signature counter
  that does not grow.
- Three algorithms are accepted: EdDSA on Ed25519 (-8), ES256 on P-256 (-7) and RS256 (-257).
  A key of another type is refused at registration.
- The browser side (the call to `navigator.credentials`) is the app's script. The `SignIn`
  component has no passkey button yet.

## Sign-in with a provider

gizweb's `OAuth` runs the authorization code flow with PKCE (S256), a one-use state and an
OpenID nonce.

- `OAuth.start(sys, secret, provider, callback, next)` returns the URL to send the browser to
  and the cookie to set with `OAuth.setCookie`. The cookie is signed with the app secret and
  lasts ten minutes.
- On the callback, `OAuth.flowOf(secret, cookie, provider, state)` checks the cookie and the
  state. The cookie is single use: clear it whatever the answer.
- `OAuth.started(secret, cookie)` reads a flow this browser started, its signature checked,
  before the provider answers: a page reads where the sign-in goes after.
- `OAuth.exchange(sys, provider, callback, code, flow)` exchanges the code on the server and
  returns the `Identity` the provider vouches for. A provider with an ID token (OpenID
  Connect) gives its subject and verified email in that token. GitHub gives them from its
  profile and its primary verified email. The identity also holds the provider's access token
  and the time it ends, for an app that calls the provider's API as the person.
- `Auth.signInWithIdentity(sys, db, identity, now)` finds the person. A linked subject is its
  person. Otherwise a verified account of the address is linked; an unverified one is taken
  over, as the mailbox owner, with its password and sessions ended; a new address makes an
  account. The link is kept, so a person can sign in with several providers.

The provider's endpoints and client are the app's configuration. `OAuth.Provider` holds them.

An enterprise SSO connection is a provider of its own, named `Auth.ssoProvider(connection)`
(`sso:` and the connection id). The directory's sync calls `Auth.linkSso(db, connection,
subject, person, email, active, profile, now)` for each user. A link that is not active
refuses sign-in, so a user the directory removed cannot sign in with it. The profile is kept as
JSON text.

Directory groups give team roles. `Teams.mapGroup(db, connection, group, team, role)` maps a
group to a role an invitation can give (never owner). `Teams.syncGroups(db, person, connection,
groups, now)` puts the person in the mapped teams. A group only raises a role, never lowers one,
and never changes an owner, so a group removed from the directory keeps its roles.

## Two-factor sign-in

`web/auth/totp.giz` is RFC 6238 with HMAC-SHA1, six digits and thirty-second steps, the codes
that common authenticator apps make.

- `start(sys, db, person, now)` makes a new secret, in base32, for the app to show. It is off
  until `confirm(db, person, code, now)` checks a code of it. A person who has it on must turn
  it off first.
- A code is accepted once per step: a code of a step that was used already is refused.
- `newBackupCode(sys, db, person)` returns a backup code once; only its digest is kept, and it
  signs in once. `disable(db, person)` turns the sign-in off.
- `challenge(key, person, now)` makes the second step's challenge, good for five minutes;
  `complete(db, key, challenge, code, now)` checks the code or the backup code and returns the
  person.

The routes and the second page are the app's. `Auth.signIn` checks the password only.

## OpenID Connect issuer

`web/auth/oidc.giz` is the issuer of this app for OpenID Connect: the code flow with PKCE (S256),
an ID token (ES256), an access token and a refresh token that rotates on each use. The config
is the JSON file that `GIZSTACK_OIDC` names; `OidcConfig` is its shape. The app reads it once with
`Oidc.load(sys, path)`, which also reads the key file the config names (the greatest `kid` signs,
and every key is published).

- `Oidc.discovery(issuer)` and `Oidc.jwks(issuer)` are the documents the app serves at
  `/.well-known/openid-configuration` and `/.well-known/jwks.json`.
- `Oidc.authorize(sys, db, issuer, ask, now)` makes a one-use code for the person the app has
  signed in. It returns the redirect address with the code. An unknown client or redirect
  address is refused, and nothing is sent to that address.
- `oidcToken(sys, db, issuer, req, now)` answers the token request: the `authorization_code` or the
  `refresh_token` grant. A public client (`secretDigest` "") sends no secret; every client uses PKCE.
- `oidcUserinfo(db, token, now)` reads the claims of an access token from `oidcToken`.
- `Oidc.register(sys, db, body, now)` registers a public client from a dynamic client registration
  request (RFC 7591), as an MCP client does: its name and redirect addresses (HTTPS, or HTTP to this
  computer). It answers the registration; the client then uses PKCE and sends no secret. A registered
  client needs no `openid` scope. The discovery document names `/oauth/register`.

## Carried sessions

A refresh session of another sign-in system moves as the SHA-256 (hex) of its refresh cookie, not
the cookie. `importCarried(db, refreshToken, person, now, expires)` keeps one. At a request that
carries the `refreshToken` cookie, `adoptRefresh(sys, db, refreshToken, now)` gives a new session
of the person, once: the row is used up in the same step. The caller sets the session cookie and
clears `refreshToken`. A person signed out after the import gets nothing.

## Import the sub-modules by file

`OAuth` is exported from gizweb itself. `Auth.Teams`, `Auth.Gate`, `Auth.Passkey` and `Auth.Totp` are exported from
`web/auth/main.giz`, but a checked program cannot reach them through `Auth`: the compiler
does not resolve a namespace that is re-exported with `export * as`. Import
the file, as `tests/web/auth/run.giz` does (`web/auth/team.giz`, `web/auth/gate.giz`,
`web/auth/passkey.giz`, `web/auth/totp.giz`). The functions are the same.

## Components

Each component renders with its words from the caller, and needs no script. A form posts to
the action the app gives it. A manager sees the controls of a team, and a viewer does not.

| Component | Shows | Forms it posts |
| --- | --- | --- |
| `SignIn` | An email (and a password, when `password` is on), an optional link button, and the providers | `action`, `linkAction` |
| `Account` | The name, the address and whether it is verified | a rename, a reset (when `resetAction` is set), a sign-out |
| `Members` | The members of a team with their roles; for a manager, the change, the removal and an invitation | `changeAction`, `removeAction`, `inviteAction` |
| `Menu` | The teams to switch to: `label` is the current team, `links` the teams and `current` the href of the team in the page | none (links) |
| `Tokens` | The API tokens, and the fresh one once | `createAction`, `revokeAction` |
| `Devices` | The open devices, with a revoke for each other device and a sign-out of all | `revokeAction`, `signOutAction` |

The components take their styles from GizWeb's parts and tokens, so they match the rest of the app's pages.

## Limits

- There is no passkey browser script or sign-in button for it.
- Two-factor sign-in has no second page and no `SignIn` step.
- A person stays in a team when their group leaves the directory.
- `Auth.routes` covers the mailed link and the password. An app writes the routes for passkeys, providers, teams and
  two-factor sign-in with the functions above.

## Next steps

- [GizWeb guide](web.md): pages, actions and live data.
- [Models and policies](model.md): who can read and change a record.
