# Relisten (web)

[![Build Status](https://github.com/RelistenNet/relisten-web/actions/workflows/node.js.yml/badge.svg)](https://github.com/RelistenNet/relisten-web/actions/workflows/node.js.yml)

Relisten is a simple free music streaming platform for recorded live concerts.

Visit https://relisten.net to find out more.

## iOS

Our mobile app is on the App Store/Play Store and also open source @ https://github.com/RelistenNet/relisten-mobile

## Sonos

Our Sonos app is on the Sonos store and also open source @ https://github.com/RelistenNet/relisten-sonos

## Development

### To run

```
  #### install node
  #### install pnpm (npm i -g pnpm)
  $ pnpm i
  $ npm start
```

For sign-in and `/account` development, see [docs/browser-session.md](docs/browser-session.md).

### Catalog client keys

Set two runtime environment variables on each deployment. Soundcheck uses the production
catalog, so register both Soundcheck keys in the production API environment.

- `RELISTEN_SERVER_CLIENT_KEY` identifies server reads against `RELISTEN_API_URL`.
- `RELISTEN_BROWSER_CLIENT_KEY` is public in the page HTML. Browsers send it to
  `https://api.relisten.net` for v4 requests, including plays.

Deploy API CORS support for `X-Relisten-Client-Key` before setting the browser key.
Unset values omit the header during rollout. To rotate, restart with the new values and
verify both fingerprints in the API logs. Open tabs keep the previous browser key until reload.

### Commit formatting

Use Node.js 26 and run `pnpm install` to enable the repository’s native Git hooks. Commits use lint-staged and oxfmt to format
and re-stage supported files while preserving unstaged changes. Formatter
ignores and the root `.gitignore` apply. Use `git commit --no-verify` for an
intentional one-off bypass.

## License

AGPL3
