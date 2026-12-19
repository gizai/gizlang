---
description: Accounts, sessions, teams and sign-in in a VokApp app, with the library's identity module.
---
# Accounts and sign-in with VokApp

VokApp's identity module, `Auth`, gives an app its people: accounts, sessions, mailbox
proofs, teams with roles, API tokens, devices, passkeys and sign-in with an external
provider. The library keeps the rules and the rows. Your app writes the routes and the
pages, and it passes the words and the actions to the components.

- Every record is a row in the app's database. `Auth.install` makes the
  tables.
- A session is a row. The cookie holds an opaque id. The database keeps only its digest,
  so a stolen database does not sign anyone in.
- Passwords are an option. An app that does not keep them never stores a hash.

## Configure an owner

Start with the [Todo lab](../labs/todo-app.md). In `app.ts`, keep the imports for `app` and
`Todo` and replace the call to `app` with this configuration. Set `APP_PASSWORD` and
`APP_SESSION_SECRET` in your environment before starting the server.

```ts
const password = process.env.APP_PASSWORD ?? "";
const owner = password === "" ? undefined : {
  email: "owner@example.com",
  name: "Owner",
  password,
  secret: process.env.APP_SESSION_SECRET ?? "",
  title: "Notes",
  origin: process.env.APP_ORIGIN ?? "http://127.0.0.1:8080",
};
app({ tables: [Todo], admin: "/admin", owner }).listen(8080);
```

- `owner` makes the owner's account on the first run and signs it in after that. An account that exists with another
  password is refused, never overwritten: changing `APP_PASSWORD` does not change the stored password.
- With an owner or a native app configured with `app.signIn(people)`, the app serves `Auth.routes` at `/auth/…`, and each page asks as the
  person of the session (or `"public"` when unauthenticated). **Default-deny Gate warning:** enabling sign-in activates
  default-deny policies on every table, so public pages will silently render empty lists until you either mark public
  catalog tables with `@Model.PublicRead` (or `publicRead: true` in TypeScript `schema()`) or grant `Security.Role.viewer()`
  via `Policy.grant(principal, { space: app.space, type: "table", key: "table_name" }, ...)` executed with `db.write`.

In native Vok, `account` returns the owner's ID. Pass that ID and the other five required fields to
`signIn`. Keep the returned application. Supply a session secret from your environment and a mail
provider for sign-in links.

```vok sketch
function withOwner(
    app: Pages.Application, password: string, secret: bytes,
    mail: (served: Pages.Served) => Pages.Mailing effects { io, fail }
): Pages.Application throws string {
    const owner = app.account("owner@example.com", "Owner", password);
    const people: Pages.People = {
        title: "Notes", origin: "https://notes.example.com", password: true,
        secret, owner, mail
    };
    return app.signIn(people);
}
```

Protect route folders in `_middleware.vok` with `Pages.requireSignIn(props)` and `Pages.hasRole(props, target, role)`.

```vok
import * as Http from "vok/http";
import * as Pages from "@vok/app/pages";
import * as Security from "vok/security";

export function before(props: Pages.Props): Option<Http.Response> {
    const redirect = Pages.requireSignIn(props);
    if (redirect !== undefined) { return redirect; }
    const orders: Security.ResourceRef = { space: "app", type: "table", key: "orders" };
    if (!Pages.hasRole(props, orders, Security.Role.manager())) {
        return Http.text(403, "Manager role required.");
    }
    return undefined;
}
```
- The owner signs in with the password; no sign-in link is mailed. Configure HTTPS and your public origin
  (`APP_ORIGIN`) before public deployment.

The rest of this guide is the `Auth` module itself, for an app that writes its own routes.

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
| `team_domains` | A mail domain a team claimed, its TXT token, and when it was verified |
| `team_sso` | A team's single sign-on: its OpenID Connect issuer, endpoints, client id and the sealed client secret |

## Sign-in in one call

`Auth.routes(site)` gives an app its sign-in pages. The following is an integration fragment; `Ctx`, `send`,
`secret` and `routes` belong to the host app. Use the complete example above for a runnable program:

```ts
const site: Auth.Site<Ctx> = {
    prefix: "/auth", home: "/", origin: "https://notes.example", title: "Notes", password: false, secret,
    db: (c) => c.db, sys: (c) => sys, shell: (c) => c.shell,
    mail: (c, to, link, purpose) => send(c, to, purpose === "login" ? "Your sign-in link" : "Confirm your email", link),
};
routes.push(...Auth.routes(site));
```

- `GET /auth/sign-in` shows the `SignIn` panel. Without passwords it has one button, which mails a link.
- `POST /auth/link` mails a one-use link to the address. A new address gets an account. The page says the same for any
  address, so it does not tell who has an account.
- `GET /auth/link?token=…` signs the person in, sets the session cookie and goes to `home`.
- Each sign-in goes to its `next` (`?next=PATH` on a page, a hidden field in each form) when that is a path of this app;
  else it goes to `home`.
- With `password: true`, `POST /auth/sign-in` checks the password, and the panel offers the link as a second button.
- With `password: true`, `GET /auth/sign-up` makes an account with a name, an email and a password
  (`POST /auth/sign-up`). The person is signed in at once, and a mailed link (`GET /auth/verify?token=…`) proves the
  address. `POST /auth/verify` mails a new link to the signed-in person.
- With `password: true`, the panel links to `GET /auth/reset`, which mails a one-use reset link (`POST /auth/reset`, the
  same answer for any address). The link's page sets a new password, ends every other session and signs the person in.
- With two-factor sign-in on, the password or the link opens a second page, and `POST /auth/two-factor` takes the code.
- The panel also has a passkey button. The page kernel asks the device, and `POST /auth/passkey` signs in with its
  answer. A passkey needs the person verified on the device, so it skips the second step.
- `GET /auth/passkeys` lists the passkeys of the person signed in, with a form that adds one on this device
  (`POST /auth/passkeys`) and a remove for each (`POST /auth/passkeys/remove`).
- With `providers` (below), the panel has a button for each, and `GET /auth/NAME` starts its sign-in. The
  provider comes back to `GET /auth/NAME/callback` on `origin`, which links the identity and signs the person in
  (with the second step, when on).
- `GET /auth/security` is the signed-in person's security page: it turns two-factor sign-in on (an authenticator's link,
  its key, then its code), makes a new backup code (shown once) and turns it off with a code; it links to the passkeys.
- `POST /auth/sign-out` ends this session, clears the cookie and goes to the sign-in page.
- With `email: false`, a person signs in only with a provider, a passkey or a team's single sign-on: the panel has no
  email form, and the link, sign-up, verify and reset pages are not served.
- `vouched` makes the account of a provider's identity, when the app does more than `Auth.signInWithIdentity` (a
  workspace for a new account, the provider's token). `admit` is the app's own check of a person whom any sign-in found,
  before the second step and the session: a response stops the sign-in.
- `Auth.person(site, context, request, now)` is the signed-in person of a request, or nothing. A page checks it.

The link starts with `origin`, never with the request's `Host`, which a client chooses. Call `Auth.install(db)` once
before serving.

## Accounts and passwords

- `Auth.signUp(db, email, name, password, now)` makes an account. An empty password
  makes an account that signs in by link, by passkey or by provider only.
- `Auth.signIn(db, email, password)` checks a password. A failed sign-in gives the same
  message whether the address exists or not. The store counts the failures of an address, so
  every process sees them: after 10 within 15 minutes, `signIn` refuses that address with a
  429 and `Auth.SIGN_IN_PAUSED` until the window ends. A right password clears the count.
- `Auth.linkFor(db, email, purpose, now)` makes a one-use proof for `verify`, `login`
  or `reset`, and returns the raw value to send by mail. The database keeps its digest.
- `Auth.verifyMailbox`, `Auth.signInWithLink` and `Auth.resetPassword` use a proof. A reset
  also ends every session of the person, and it gives the person, to sign in.
- `Auth.linkOpen(db, raw, purpose, now)` says whether a link is live without using it, for a
  page that shows the form the link opens.
- `Auth.insertPerson(db, person)` adds an account with the id it already has (an importer's
  principal id and its hash). The address is kept in lower case, and a taken one is refused.

## Sessions and devices

- `Auth.startSession(db, person, label, now)` makes a session and returns its token.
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

- `Auth.Teams.create(db, person, name, reserved, now)` makes a team, with the founder as
  its owner.
- `Auth.Teams.invite(db, actor, team, role, now)` returns the raw invitation once. The
  database keeps its digest. `Auth.Teams.invited(db, raw, now)` names its team while it works, and
  `Auth.Teams.join(db, person, raw, now)` accepts it, once.
- `Auth.Teams.holds(db, person, team, needed)` answers the one policy a route checks: whether the person
  holds at least that role in the team. `Auth.Gate.allows(member, needed)` answers the same for a member row
  that the route has already (from `Auth.Teams.membership`).
- A stored role is read in one way, `Security.heldRole(text)` of `vok/security`: a text that is no role
  holds nothing.

## API tokens

- `Auth.newApiToken(db, person, name, expires, now)` returns the token once. Show it
  with a `Tokens` component when `fresh` is set; the app never shows it again.
- `Auth.tokensOf(db, person)` lists the tokens. A row names its token by `digest`, and
  `Auth.revokeApiToken(db, person, digest, now)` revokes one.
- `Auth.keysOf(db, person, now)` lists the keys that the person made and that work now. It leaves out the tokens
  that a client holds for the person.
- An app that has keys of its own form (its own prefix, or keys moved from another service) keeps them in the same
  table. `Auth.keepApiToken(db, person, name, digest, hint, expires, now)` stores one by a digest that the app
  computes, and `Auth.apiTokenBy(db, digest, now)` reads it while it works.

## Passkeys

- `Auth.Passkey.challenge(secret, now)` makes the challenge for a ceremony. It lasts five
  minutes and keeps no table: its time and random bytes are sealed with an HMAC under the app
  secret.
- `Auth.addPasskey(...)` checks an attestation (`none` or self-attested `packed`) and stores
  the key. `Auth.signInWithPasskey(...)` checks the assertion and refuses a signature counter
  that does not grow.
- Three algorithms are accepted: EdDSA on Ed25519 (-8), ES256 on P-256 (-7) and RS256 (-257).
  A key of another type is refused at registration.
- `Auth.passkeysOf(db, person)` lists a person's passkeys, and `Auth.removePasskey(db, person, id)` forgets one.
- The page kernel runs the browser side. A form with `data-passkey` (`get` on the `SignIn` panel,
  `create` on the `Passkeys` component) gets the device's answer and posts it. Without a script, or
  in a browser without passkeys, the form says so.

## Sign-in with a provider

vokapp's `OAuth` runs the authorization code flow with PKCE (S256), a one-use state and an
OpenID nonce.

- `OAuth.start(secret, provider, callback, next)` returns the URL to send the browser to
  and the cookie to set with `OAuth.setCookie`. The cookie is signed with the app secret and
  lasts ten minutes.
- On the callback, `OAuth.flowOf(secret, cookie, provider, state)` checks the cookie and the
  state. The cookie is single use: clear it whatever the answer.
- `OAuth.started(secret, cookie)` reads a flow this browser started, its signature checked,
  before the provider answers: a page reads where the sign-in goes after.
- `OAuth.exchange(provider, callback, code, flow)` exchanges the code on the server and
  returns the `Identity` the provider vouches for. A provider with an ID token (OpenID
  Connect) gives its subject and verified email in that token. GitHub gives them from its
  profile and its primary verified email. The identity also holds the provider's access token
  and the time it ends, for an app that calls the provider's API as the person.
- `Auth.signInWithIdentity(db, identity, now)` finds the person. A linked subject is its
  person. Otherwise a verified account of the address is linked; an unverified one is taken
  over, as the mailbox owner, with its password and sessions ended; a new address makes an
  account. The link is kept, so a person can sign in with several providers.

The provider's endpoints and client are the app's configuration. `OAuth.Provider` holds them: `OAuth.google(client,
secret)` and `OAuth.github(client, secret)` make the two known ones, and `OAuth.oidc(name, issuer, authorize, token,
client, secret)` a company's single sign-on (Okta, Entra ID, Keycloak: any OpenID Connect issuer). `Auth.Site.providers`
(or `Pages.People`'s last field) lists the ones the sign-in page offers.

An enterprise SSO connection is a provider of its own, named `Auth.ssoProvider(connection)`
(`sso:` and the connection id). The directory's sync calls `Auth.linkSso(db, connection,
subject, person, email, active, profile, now)` for each user. A link that is not active
refuses sign-in, so a user the directory removed cannot sign in with it. The profile is kept as
JSON text.

Directory groups give team roles. `Teams.mapGroup(db, connection, group, team, role)` maps a
group to a role an invitation can give (never owner). `Teams.syncGroups(db, person, connection,
groups, now)` makes the person's directory memberships what their groups map to now: each mapped team at the
strongest role its groups give, added, raised or lowered, and removed when no group maps its team any more. A
membership the person or another connection gave is never changed, and a group never gives owner, so a team keeps
its owners.

### A team's own single sign-on

With `Auth.Site.sso` (or `Pages.People.sso`) on, each team can sign its people in with its own OpenID Connect issuer.
The sign-in page then links to `PREFIX/sso`, which asks for the work email and sends the browser to the issuer of
the team that holds its domain. A team's managers set it up at `PREFIX/teams/TEAM/sso`.

- **Domains.** `Teams.claimDomain` gives a token. The team proves the domain with a TXT record
  `gizstack-verify=TOKEN` at `_gizstack.DOMAIN`, and `Teams.verifyDomain` checks it. A domain belongs to one
  team. A claim that is not verified never blocks the domain's owner, who takes it over. `Auth.Site.texts`
  answers for DNS in a test; otherwise `sys.texts` reads it.
- **The issuer.** `Teams.setSso` saves the issuer, its endpoints and the client. A public client (PKCE alone) is the
  default. A confidential client's secret is sealed with AES-256-GCM under a key derived from the site secret, with the
  team id as associated data. The page never shows the secret again. Saving checks each verified domain's record
  again, and a domain that no longer proves itself is unverified.
- **Who signs in.** `Auth.teamSignIn` admits only an address whose domain the team verified, with a verified email
  claim. An address anywhere else is refused before any account is found or linked, so a team's issuer cannot sign
  in or take over an outside account. The person joins the team as `Teams.SSO_ROLE` (viewer) the first time.
  Managers change the role after.

## Two-factor sign-in

`app/auth/totp.vok` is RFC 6238 with HMAC-SHA1, six digits and thirty-second steps, the codes
that common authenticator apps make.

- `start(db, person, now)` makes a new secret, in base32, for the app to show. It is off
  until `confirm(db, person, code, now)` checks a code of it. A person who has it on must turn
  it off first.
- A code is accepted once per step: a code of a step that was used already is refused.
- `newBackupCode(db, person)` returns a backup code once; only its digest is kept, and it
  signs in once. `disable(db, person)` turns the sign-in off.
- `challenge(key, person, now)` makes the second step's challenge, good for five minutes;
  `complete(db, key, challenge, code, now)` checks the code or the backup code and returns the
  person.

The routes and the second page are the app's. `Auth.signIn` checks the password only.

## OpenID Connect issuer

`app/auth/oidc.vok` is the issuer of this app for OpenID Connect: the code flow with PKCE (S256),
an ID token (ES256), an access token and a refresh token that rotates on each use. The config
is the JSON file that `VOKCLOUD_OIDC` names; `OidcConfig` is its shape. The app reads it once with
`Oidc.load(path)`, which also reads the key file the config names (the greatest `kid` signs,
and every key is published).

- `Oidc.discovery(issuer)` and `Oidc.jwks(issuer)` are the documents the app serves at
  `/.well-known/openid-configuration` and `/.well-known/jwks.json`.
- `Oidc.authorize(db, issuer, ask, now)` makes a one-use code for the person the app has
  signed in. It returns the redirect address with the code. An unknown client or redirect
  address is refused, and nothing is sent to that address.
- `oidcToken(db, issuer, req, now)` answers the token request: the `authorization_code` or the
  `refresh_token` grant. A public client (`secretDigest` "") sends no secret; every client uses PKCE.
- `oidcUserinfo(db, token, now)` reads the claims of an access token from `oidcToken`.
- `Oidc.register(db, body, now)` registers a public client from a dynamic client registration
  request (RFC 7591), as an MCP client does: its name and redirect addresses (HTTPS, or HTTP to this
  computer). It answers the registration; the client then uses PKCE and sends no secret. A registered
  client needs no `openid` scope. The discovery document names `/oauth/register`.
- A program that cannot receive a redirect signs in by a code (RFC 8628): `deviceStart` gives it the code to show,
  `deviceWaiting` and `deviceAllow` serve your page `/oauth/device`, where the signed-in person allows it, and the token
  endpoint answers `authorization_pending` until then. Such a client registers with no redirect address.

## Carried sessions

A refresh session of another sign-in system moves as the SHA-256 (hex) of its refresh cookie, not
the cookie. `importCarried(db, refreshToken, person, now, expires)` keeps one. At a request that
carries the `refreshToken` cookie, `adoptRefresh(db, refreshToken, now)` gives a new session
of the person, once: the row is used up in the same step. The caller sets the session cookie and
clears `refreshToken`. A person signed out after the import gets nothing.

## Sub-namespaces

`OAuth` is exported from vokapp itself. `Auth.Teams`, `Auth.Gate`, `Auth.Passkey`, `Auth.Totp`,
`Auth.Oidc` and `Auth.Password` are the files of `app/auth/`. An app that stores its own account
rows in its own transaction hashes a new password with `Auth.Password.credential(password)`
and checks one with `Auth.Password.matches`, so every new hash is Argon2id.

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
| `Passkeys` | The passkeys, and a form that adds one on this device | `addAction`, `removeAction` |
| `Devices` | The open devices, with a revoke for each other device and a sign-out of all | `revokeAction`, `signOutAction` |

The components take their styles from VokApp's parts and tokens, so they match the rest of the app's pages.

## Limits

- `Auth.routes` covers the mailed link, the password, two-factor sign-in, passkeys and providers. An app writes the
  routes for teams and the directory sync with the functions above.

## Next steps

- [VokApp guide](app.md): pages, actions and live data.
- [Models and policies](model.md): who can read and change a record.
