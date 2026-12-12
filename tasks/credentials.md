# Credentials

What each credential in this project is, where it lives, what protects it, and
what to do if it leaks. Written on 2026-12-12, the day the repository became
public and the day the first exposure was measured rather than assumed.

A credential that is written in the source of a public repository is not a
credential. It is a published string.

| Credential | Where it lives | What protects it | If it leaks |
|---|---|---|---|
| Supabase **secret** key (service role) | `.env` only | It was **revoked** — it is no longer on the project. The project is `INACTIVE` and its hostname no longer resolves. | Nothing to rotate: the credential is already dead. Check `api.supabase.com/v1/projects/<ref>/api-keys` — if a secret key is listed, that is a live one. |
| Supabase **publishable** key | `.env`, `VITE_SUPABASE_*` | Row-level security on the tables. This is a client identifier by design. | Rotate in the dashboard; nothing else depends on it. |
| Firebase **Web** API key | `.env` as `FIREBASE_API_KEY` and `VITE_FIREBASE_API_KEY` | Google's own documentation: a Firebase Web key is a **client identifier**, not a secret — it ships in browser apps. It is restricted to Firebase APIs only, and the Firestore rules deny client writes. | Restrict or rotate it in the Cloud console (API Keys API). Because it is public by design, the rules — not the key — are what protect the data. |
| Google OAuth (`credentials.json`, `token.json`) | local only, never committed | The keychain and the local file system. | Re-authorise: `node scripts/google_reauth.js`. |
| Telegram bot token / session | `.env`, `scripts/userbot.js` | The file system; the session string is in the env, not the source. | Re-authenticate with `node scripts/userbot.js`; revoke the bot token with BotFather. |
| Cloudflare, GitHub | local config (`~/.wrangler`, `gh auth`) | The local machine. | `wrangler login`; `gh auth login`. |

## What the repository guarantees

- No credential literal is committed. `git grep -E "(sb_secret_|AIza[0-9A-Za-z_-]{35})"` over
  the working tree returns nothing; the two that were committed in history are the
  Supabase secret key (revoked, above) and the Firebase web key (a client identifier).
- `.env` is ignored, and every script reads its key from the environment and
  **refuses to run** without it, rather than quietly measuring nothing.
- GitHub **push protection** and secret scanning are on for this repository.

## What is still open

Reads. `firestore.rules` allows public reads — the directory is public by design
and the snapshot pipeline reads it — so anyone with the (public) Firebase key can
read the `companions` collection: twelve thousand listings with phone numbers,
LINE and Telegram links and raw message text, plus `page_views`.

Closing that means moving every reader to the Admin SDK with a service account,
which obeys no rules and is never in a browser. Until that happens, the reader
scripts in `scripts/` and their live copies in `../air-dnd/scripts/` run with a
key that the whole world has.
