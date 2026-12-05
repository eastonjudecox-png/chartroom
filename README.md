# Chartroom

Chartroom is a static, client-side paper trading and trading-education app. It is a new product with its own layout, names, and mark. Orders are simulated on this device. There is no real money, no order routing, no wallet connection, and no referral link to an exchange.

**Simulated trading for education. Not financial advice. No real money.**

## Features

- Markets list for BTC, ETH, and SOL perps, plus index-style HIP-3 instruments when Hyperliquid’s `xyz` dex publishes them. Those are shown as **US 500** and **US 100**, not under trademarked index names.
- Candlestick chart with 1m, 5m, 15m, 1h, 4h, and 1D intervals, volume, crosshair, and optional pattern labels (doji, hammer, shooting star, engulfing, morning star, evening star).
- Paper perp ticket: market and limit, long and short, leverage, stop-loss, take-profit, estimated liquidation, margin, and fees. Limits, stops, and targets fill when price crosses. Markets fill at the mid.
- Positions with unrealized P&L, full and partial close, and a history of fills and closed trades. CSV export includes journal notes.
- Memes: a high-risk Solana token feed with new and trending tabs, search, a candle chart, and spot buys/sells on the same paper balance. No leverage on memes. No buy links.
- Learn: short explainers plus a searchable glossary. Trading terms on the ticket open a tap tooltip.
- Beginner paper trading stays free. When Firebase config is present, a Google sign-in gate sits in front of the desk and the session persists in this browser. The owner uid gets Premium. Everyone else sees Pay for Premium. If the Firebase config is missing, the gate stays off.
- Risk check on the ticket: margin as a share of the paper account, notional, liquidation distance, and money at risk if the stop fills, including estimated fees. Warns above a configurable share of the account (default 2%) and when no stop is set.
- Trade journal sheet after an open and after a close. Skip is allowed. Notes are editable in History and Journal.
- Paper account in a chosen currency (default 10,000 CAD) with a live USD conversion rate on screen.
- Convenience passcode (4–6 digits). Only a salted PBKDF2 hash is stored. The app locks after inactivity and when you return to it. This is not strong security.
- Installable on a phone home screen. A service worker caches the app shell, not market data.

## Architecture

```
src/config        App name, colors, fees, endpoints, instruments
src/data          Market-data adapters behind small interfaces
  hyperliquid.ts  Public info API parser and client
  fx.ts           USD conversion
  marketHub.ts    One Hyperliquid polling loop
  memes/          Pump.fun, GeckoTerminal, and DexScreener
src/engine        Pure simulation: P&L, fees, liquidation, triggers, patterns
src/storage       Versioned local schema, migration hook, passcode hash
src/glossary      Tooltip and glossary copy
src/content       Learn articles
src/ui            Shell, screens, chart, formatting
```

The simulation does not talk to the network. `src/engine` is covered by unit tests (`npm test`). A future subscription product can plug in at the edges without rewriting the matcher:

- **Auth:** replace the device passcode gate. Do not treat the passcode hash as an account password.
- **Billing:** `hasPremium()` in `src/premium/entitlement.ts` is the only entitlement check. It returns false until a server verifies payment. The checkout link is `VITE_PREMIUM_CHECKOUT_URL` (`PREMIUM_CHECKOUT_URL`). Do not treat a local flag as paid.
- **Sync:** `AccountStore` already speaks to a small `KeyValueStorage`. A signed-in sync adapter can replace `localStorage` and run `migrate()` on payloads from the server. The schema version is the hook.

## Market data

Fetched in the browser. No API keys.

| Use | Source | Why |
| --- | --- | --- |
| Perp mids, 24h change, candles | `POST https://api.hyperliquid.xyz/info` | Public, CORS `*`. `allMids`, `metaAndAssetCtxs`, `candleSnapshot`. |
| Index-style perps | Same API with `dex: "xyz"` | Discovered at runtime. `xyz:SP500` is shown as US 500. `xyz:XYZ100` is shown as US 100. Delisted names are skipped. |
| USD to account currency | Frankfurter (`api.frankfurter.dev`), then `open.er-api.com` | Both are public and allow browser origins. The rate is shown in the header. |
| Meme lists and candles | GeckoTerminal public API | Pump.fun’s frontend API (`frontend-api-v3.pump.fun`) answers browser origins with **403 Not allowed by CORS**. The older `frontend-api.pump.fun` host did not resolve. Chartroom still tries Pump.fun once per session, then uses GeckoTerminal Solana new and trending pools (`include=base_token`) and pool OHLCV. |
| Meme fallback and search | DexScreener public API | Used when GeckoTerminal fails. Token profiles, boosts, `tokens/v1/solana`, and search. Outbound website and social links in those payloads are dropped. |

Hyperliquid calls share one queue with about 1.1 seconds between requests, and back off after HTTP 429. GeckoTerminal calls are spaced to about 30 per minute. Lists are cached in memory and refreshed about every 35 seconds. The service worker does not cache these responses.

If candle history for a meme token is missing, the chart falls back to a line of prices polled while that token is open, and the chart says so.

## Configuration

Tunables live in `src/config/index.ts`: name, disclaimer, colors, storage key, starting balance, currency, taker/maker/meme fees, meme slippage, maintenance margin, leverage cap, risk warning thresholds, inactivity, and endpoints.

Brand colors are copied onto CSS variables at startup. To rebrand:

1. Change `config.colors`, `appName`, and the disclaimer strings.
2. Replace `public/brand/icon.svg`, `public/brand/logo.svg`, and `public/favicon.svg`.
3. Run `npm run icons` to rebuild the 32, 180, 192, and 512 PNG icons.
4. Glossary and lessons are plain data in `src/glossary/terms.ts` and `src/content/learn.ts`.

Default paper costs: taker 0.045%, maker 0.015%, meme fee 0.10%, meme slippage 1%.

## Sign-in

Firebase Auth is optional. If `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, or `VITE_FIREBASE_APP_ID` is missing, the app logs a warning and opens with no sign-in gate.

When those four values are set:

- The desk stays behind a loading state until `onAuthStateChanged` reports a user. There is no flash of the app before that.
- Google is the primary button. GitHub is a second button on the same Firebase project.
- The session uses `browserLocalPersistence` (IndexedDB). It survives reloads and browser restarts. Sign-out, or clearing site data for this origin, removes it. It is not `sessionStorage`.
- Settings shows the signed-in email and Firebase uid, and a Sign out button.
- Premium is granted when the uid equals `VITE_OWNER_UID`, or when `entitlements/{uid}` has `premium: true`. Other signed-in people still see Pay for Premium.
- The convenience passcode is skipped only for the owner uid. Other people still get the device lock.
- The client can still be modified to show Pro controls. `firestore.rules` is what stops someone from writing their own entitlement. Deploy those rules and create the owner document from the Firebase console (rules deny client writes).

### Firebase setup

1. Create a Firebase project.
2. Authentication → Sign-in method → enable Google.
3. Authentication → Settings → Authorized domains → add `eastonjudecox-png.github.io` (and `localhost` for local dev).
4. Project settings → Your apps → add a Web app. Copy `apiKey`, `authDomain`, `projectId`, and `appId`.
5. Add those four as repository variables: `VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_APP_ID`. The Pages workflow reads them at build time. Until they are set, the live site stays ungated.
6. Sign in once, open Settings, and copy the Firebase uid shown there (it is also printed in the browser console).
7. Add repository variable `VITE_OWNER_UID` with that uid, then rebuild. That uid gets Premium and skips the device passcode.
8. Create a Firestore database and deploy `firestore.rules` (`entitlements/{uid}` is readable by that user and not writable from the client). In the console, create `entitlements/{that uid}` with field `premium` = `true`. Console writes bypass the client rules.
9. Optional GitHub button: enable the GitHub provider in Firebase, create a GitHub OAuth App, and set the callback URL to `https://PROJECT_ID.firebaseapp.com/__/auth/handler`. Skip this if you only want Google.
10. Re-run the Pages workflow so the new variables are baked into the client. The live site stays ungated until that deploy.

## Passcode

The lock is a convenience so a shared screen is not left open on the paper desk. The app stores a random salt and a PBKDF2-SHA-256 hash (120,000 iterations), not the digits. Anyone who can open developer tools can clear site data and remove the lock. Do not reuse a banking PIN.

## Local development

```bash
npm install
npm test
npm run dev
```

Dev server base path is `/`. Production builds for GitHub Pages use `/chartroom/` when `GITHUB_PAGES=true`.

```bash
npm run build
npm run preview
```

## Deploy

The workflow in `.github/workflows/pages.yml` runs tests, builds with `GITHUB_PAGES=true`, and deploys `dist` with `actions/upload-pages-artifact` and `actions/deploy-pages`.

In the repository settings, set **Pages → Build and deployment → Source** to **GitHub Actions**. The published URL this repo is set up for is:

https://eastonjudecox-png.github.io/chartroom/

## Roadmap notes for a subscription version

The current build is intentionally local:

- Sign-in, when configured, identifies a person. It does not bill them. Premium for the owner uid is an allowlist, not a payment check.
- No server, so there is nothing to sync.
- The paper book, journal, and settings are one versioned JSON document.

A later paid version can add sign-in, a billing provider, and sync as adapters around `AccountStore` and the lock screen. The matching engine, pattern detector, and data-source interfaces can stay. Market data should remain public and keyless in the client, or move behind a server you operate if a vendor requires a secret. Secrets do not belong in this static app.
