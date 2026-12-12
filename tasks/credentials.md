# Credentials

What each credential in this project is, where it lives, what protects it, and
what to do if it leaks. Written on 2026-12-12, the day the repository became
public and the day the first exposure was measured rather than assumed.

A credential that is written in the source of a public repository is not a
credential. It is a published string.

| Credential | Where it lives | What protects it | If it leaks |
|---|---|---|---|
| **Firestore service account** (`otop-firestore-admin`) | `~/.config/otop/firebase-admin.json` (mode 600), named by `FIREBASE_ADMIN_CREDENTIALS` | IAM: `roles/datastore.user` on `sub-i-platform-v3`, and nothing else. A service account obeys no Firestore rules, so the rules cannot protect it — the role is the whole boundary. | Delete the key in the IAM console, create another, and put the new path in `.env`. One key exists; the others were deleted. |
| Supabase **secret** key (service role) | `.env` only | It was **revoked** — it is no longer on the project. The project is `INACTIVE` and its hostname no longer resolves. | Nothing to rotate: the credential is already dead. Check `api.supabase.com/v1/projects/<ref>/api-keys` — if a secret key is listed, that is a live one. |
| Supabase **publishable** key | `.env`, `VITE_SUPABASE_*` | Row-level security on the tables. This is a client identifier by design. | Rotate in the dashboard; nothing else depends on it. |
| Firebase **Web** API key | `.env` as `FIREBASE_API_KEY` and `VITE_FIREBASE_API_KEY` | Google's own documentation: a Firebase Web key is a **client identifier**, not a secret — it ships in browser apps. It is API-restricted to Firebase only, and `firestore.rules` now denies it every read and every write. | Restrict or rotate it in the Cloud console (API Keys API). The key is public by design; the rules, not the key, are what protect the data. |
| Google OAuth (`credentials.json`, `token.json`) | local only, never committed | The keychain and the local file system. | Re-authorise: `node scripts/google_reauth.js`. |
| Telegram bot token / session | `.env`, `scripts/userbot.js` | The file system; the session string is in the env, not the source. | Re-authenticate with `node scripts/userbot.js`; revoke the bot token with BotFather. |
| Cloudflare, GitHub | local config (`~/.wrangler`, `gh auth`) | The local machine. | `wrangler login`; `gh auth login`. |

## The database is closed to clients

`firestore.rules` says `allow read, write: if false;` for every document. A
client key may read nothing and write nothing — checked, not assumed:

```
client read   -> 403 DENIED
client write  -> 403 DENIED
client delete -> 403 DENIED
service account read   -> 14,473 documents
service account write  -> wrote and read back, then removed its own probe
```

Scripts read and write through the Admin SDK (`scripts/lib/firestore-admin.js`),
which authenticates as the service account and obeys no rules. Without
`FIREBASE_ADMIN_CREDENTIALS` a script fails loudly rather than quietly reading
nothing.

## What the repository guarantees

- No credential literal is committed. Searching the working tree for a Supabase
  secret key, and for a Google API key (the literal `AIza` followed by 35
  characters), returns nothing; the two that were committed in history are the
  Supabase secret key (revoked, above) and the Firebase web key (a client
  identifier).
- `.env` is ignored, and every script reads its key from the environment and
  **refuses to run** without it, rather than quietly measuring nothing.
- GitHub **push protection** and secret scanning are on for this repository.

## What is still open

- **The browser cannot read Firestore.** The public site never did — it reads the
  published `public/data.json` — but two admin components
  (`src/components/admin/PopularListings.jsx`, `src/components/admin/AdminDashboard.jsx`)
  query the database directly and will now be refused. No Air-DnD deployment is
  live, so nothing breaks today; if one is deployed, those two views need a
  server-side read instead.
- **The page-view tracker cannot write.** `src/lib/tracker.js` writes `page_views`
  and `signals` from the browser; the write is refused, and the tracker turns
  itself off after the first refusal rather than asking the API the same
  question on every page. So the browser collects no analytics, and the admin
  dashboard that reads them is empty. Both now say so: the dashboard states
  that the numbers are *unknown, not zero* rather than rendering an empty day,
  and the listing table says the names could not be loaded instead of showing
  ids that look like unresolved names. Restoring the analytics needs a
  server-side writer — a service account behind an endpoint — not a browser key.
- **The Firestore read budget is finite, and a full pass is most of it.** The
  collection holds 14,473 documents; a full pass costs 14,473 reads. Measured:
  a full pass succeeded twice, and after a few more passes even a
  single-document read came back `RESOURCE_EXHAUSTED: Quota exceeded` — which
  reads like a broken credential and is not one. The budget resets daily.
  `readAll()` pages at 500 documents and paces the pages so they cannot spend
  one window's reads at once. Read the directory once and serve the snapshot;
  do not re-read it because a script ran twice.
