# Browser sessions (sign-in and `/account`)

Accounts live in the Relisten **User Service** (`RelistenUserService` in the
RelistenApi repo), not in this app. The web app only reads the session and
forwards a few routes to the User Service.

Plain `pnpm dev` needs nothing extra. `/account` there always shows you signed out
(server-side lookups go to relisten.net), and its sign-in link 404s. Sign-in needs the User Service reachable _same-origin_
on the one local origin it accepts, `https://web.relisten.localhost:5173`, because
its cookies are `__Host-` cookies (HTTPS, bound to one origin).

Browser sessions use `/auth/session/*`, `/api/user/v1/csrf` and `/v1/me`. The same
proxies forward `/v1/history/plays:batch` to the User Service.

- **Production:** Traefik, in front of relisten.net.
- **PR previews:** the preview gateway.
- **Local development:** a dev-only Vite plugin in `vite.session.ts`, when
  `pnpm dev:session` is running.

## One-time setup

You need the .NET 10 SDK and a RelistenApi checkout next to this one
(`../RelistenApi`, or set `RELISTEN_API_CHECKOUT`).

```sh
brew install mkcert nss           # nss (certutil) is only needed so Firefox trusts the CA
brew install --cask dotnet-sdk@10
pnpm setup:browser-session
```

The setup script:

- trusts a local CA with mkcert;
- issues one certificate for `localhost`, `web.relisten.localhost` and
  `accounts.relisten.localhost`;
- writes the User Service's .NET user-secrets. These are the certificate paths, the
  CA path, and a stable OpenIddict client secret. The User Service won't start
  locally without them.

The files live in `~/Library/Application Support/Relisten/local-browser-session-tls`
on macOS and `${XDG_DATA_HOME:-~/.local/share}/relisten/local-browser-session-tls`
elsewhere (override with `RELISTEN_LOCAL_TLS_DIR`). Rerunning the script is safe: it reuses
the client secret, because the local database stores a hash of it.

Firefox keeps its own trust store. If it shows "Something doesn't look right",
install `nss`, rerun `mkcert -install`, and restart Firefox.

## Running

```sh
cd ../RelistenApi && ./start-local-databases.sh
cd ../RelistenApi && local-dev/accounts.sh dummy   # or `google` for your real account
pnpm dev:session
```

Open <https://web.relisten.localhost:5173/account> and sign in with a development
persona. `dev:session` runs Node with `--use-system-ca`, so server-side `fetch`
trusts the mkcert CA.

Locally the User Service listens on `https://accounts.relisten.localhost:5443`
(account API) and `https://localhost:5443` (sign-in issuer).

## Testing playback

Before loading the player, intercept `.mp3` and `.flac` requests and both play endpoints,
even in a signed-in test.

- `POST /v1/history/plays:batch` records signed-in listening history and counts the play toward popularity.
- `POST /api/v4/live/play` counts guest plays. An expired session also takes this path if the CSRF request returns 401.

After five seconds of listening, expect one play. If the account upload loses its
reply, expect one retry with the same request body and CSRF token. Neither attempt
should send a guest play.

## Code map

- `vite.session.ts`: the `dev:session` HTTPS options and the dev-only Vite
  plugin that forwards the session paths to the local User Service.
- `scripts/setup-browser-session.mjs` and `scripts/localTlsDir.mjs`: the
  one-time setup and the TLS directory it shares with the dev server.
- `src/data/session.ts`: `getCurrentUser()` reads `__Host-relisten_session` and
  asks `/v1/me`, deduped per request. An outage throws `SessionUnavailableError`
  so the error boundary renders it, rather than showing the user as signed out.
  The same file has the CSRF-protected sign-out and switch-account calls, which
  return an outcome (`navigate`, `expired`, `rejected`, `unavailable`) instead of
  throwing. Every call times out after 10s.
- `src/features/account/`: the `/account` page, the sign-out / switch-account
  forms, and their server actions. The nav's account link ("Sign In" / "My
  Account") keys on `sessionCookie` (`src/lib/session/sessionCookie.ts`), which
  only checks that the cookie is present.
- `src/lib/session/config.ts`: origins and hosts, switched by
  `RELISTEN_WEB_SESSION=1` (set by `dev:session`). Server-side calls go to the local
  accounts host under `dev:session`, otherwise to relisten.net. Previews set
  `RELISTEN_USER_SERVICE_URL` to their in-cluster gateway route, which supplies
  the preview's origin. `RELISTEN_WEB_ORIGIN` and `RELISTEN_AUTH_ORIGIN` override
  the others.
- `src/lib/searchParams/sessionSearchParams.ts`: builds the sign-in URLs. Every
  Sign In links to `/account?return_to=…` (`signInHref`), the sign-in page, where
  the visitor chooses Apple or Google. Only its buttons link to
  `/auth/session/start?return_to=…&provider=apple|google` (`providerSignInHref`).
  They are plain links that work without JS. With JS, a click records the
  provider in localStorage (`src/features/account/lastSignInProvider.ts`) so the
  page can mark it "Last Used": Apple and Google sign-ins are separate accounts,
  and the web never learns which provider a session came from.
- Switch Account: the User Service ends the session and returns to
  `/account?return_to=/account&select_account=true`, so the visitor chooses a
  provider again. `select_account` goes through to Google's account chooser.
- `src/domain/account.ts`: the parts of `Relisten.Accounts.Contracts` (RelistenApi)
  that the web reads, mirrored by hand.
