# Sabai Sabai — Community Intelligence Platform

This is a **real-time community intelligence system** that mines information from Telegram channels, extracts structured data using AI, and presents it as a living dashboard. The massage/spa directory is the proof-of-concept case study. The real goal is a generalizable platform for **any domain where community-sourced information creates value** — citizen reporting, healthcare directories, job marketplaces, demand-supply matching.

---

## The Vision

The system demonstrates that one person, owning zero hardware, can build and operate a real-time data collection and intelligence platform using only AI services and free-tier cloud infrastructure. Citizens or community members send information through messaging platforms (Telegram in this case). The system automatically extracts, normalizes, deduplicates, and presents that information as actionable intelligence for decision-makers who need to mobilize resources — whether to solve problems, serve clients, or understand market dynamics.

The massage parlor case study was chosen because: easy to find data sources, high posting volume, rich structured information (names, locations, phone numbers, hours, photos), and provides a safe sandbox to develop content screening (spam, pornography, trolling) before applying the system to more consequential domains.

---

## Who Built This

**Dr Non Arkaraprasertkul** — PhD Anthropologist (Harvard), Architect (MIT), Modern Chinese Studies (Oxford). Senior Expert at Thailand's depa. Not a software engineer — relies entirely on Codex for development. Thinks architecturally, designs from first principles, evaluates on live deployed URLs.

---

## Architecture

### Data Pipeline (Backend)

Everything runs on the station (the always-on Mac with the 7 TB drive at
`/Volumes/Data`). Supabase and Firestore are retired: nothing on the public
site or in the intake needs either.

```
Telegram channels (12 configured)
    ↓ every 30 seconds · LaunchAgent org.nonarkara.airdnd-intake
scripts/telegram_scraper.js
    ↓ stores the whole batch in channel_messages BEFORE any filtering
    ↓ clusters, parses, screens, merges by phone number
    ↓ an advert with a phone number counts even without a photo
Postgres `airdnd` on localhost  +  photos in /Volumes/Data/AirDnD/photos
    ↓ every 2 minutes · LaunchAgent org.nonarkara.airdnd-publish
scripts/publish_snapshot.sh   (pulls origin/main first, so a merge is a release)
    ↓ data.json, feed.json, photo galleries
    ↓ data/market.json (every run) · research, patterns, sociology (daily)
    ↓ build → Cloudflare Pages → verifies the live bytes
    ↓ scripts/ops_watch.mjs messages the owner on Telegram when it stops working
Static site. The browser reads published files and never queries a database.
```

Rules for statistics (`src/lib/market_stats.js`): one business is one vote; a
figure in baht is not a price if the words around it say discount, wage or
deposit; every figure carries its count and dates; no worker names, ever.

### Key Files

| File | Purpose |
|------|---------|
| `scripts/telegram_scraper.js` | Main data pipeline: polls Telegram, extracts, enriches, archives |
| `scripts/listing_pipeline.js` | Normalization, dedup, quality gate |
| `scripts/lib/photo_library.js` | One file per picture, named by its SHA-256. `photo_files` table, near-duplicate grouping |
| `scripts/build_photo_library.js` | Files the photos already on disk, a minute at a time. Never deletes an original |
| `scripts/resolve_map_links.js` | Opens each shop's own Google Maps link for its address, phone and point |
| `src/lib/shops.js` | Turns adverts into shops: one door, one phone, one shop |
| `scripts/publish_snapshot.sh` | Publisher: refresh, statistics, build, deploy, verify the live build is ours |
| `scripts/update_intake.sh` | Brings the intake clone up to main and restarts it |
| `scripts/build_market_stats.js` | Writes `public/data/market.json` (`src/lib/market_stats.js` computes) |
| `src/App.jsx` | Loads `data.json` and `market.json` once, routes, theme |
| `src/components/Shell.jsx` / `Desk.jsx` | The one frame every page uses |
| `src/pages/` | `Places` (map), `Photos`, `Findings`, `Health`, `About` |
| `src/papers/` | The long papers, English only, styled by `src/styles/doc.css` |
| `src/text/` | Every word on screen in English, Thai and Chinese |

---

## Design (December 2026)

`STYLE.md` holds the chosen style and wins over any general rule. In short:

- **One frame.** 48 px bar, 384 px rail, stage. Both panes fill the window and
  the page itself never scrolls. The bar, rail and stage share two vertical lines.
- **The rail is an index, the stage is the evidence**: a map, a sheet of photos,
  one chart, one table or one paper.
- **No ruled lines, cards, shadows, gradients or rounded boxes.** Space and the
  change of ground separate things.
- **50 to 70 characters a line** (`--measure`). Space left beside text gets a
  second column, a chart or a contents list, never a longer line.
- **Amber means open now.** Navy means selected, or press this.
- **A pin is a door.** The map shows the point the shop's own Google Maps link
  opens, a circle where only the area is known, and nothing otherwise.
- `test/anti_slop.test.js` guards these.

---

## Content Screening

The system collects everything but displays only safe content:

- **All data saved** — photos, raw text, metadata all kept in Supabase for model training
- **`is_safe_image` flag** on each listing — defaults to `true`, set to `false` by:
  - Automated text-pattern detection (Thai + English explicit keywords)
  - Manual flagging via Supabase admin
- **Frontend gates** — CompanionCard, CompanionModal, and HeroSection all check `isSafeImage` before rendering any image
- **Flagged listings still show** — name, phone, hours, contact info all visible, only the photo is hidden

This screening system is a prototype for the larger goal: filtering trolling, spam, misinformation, and inappropriate content from citizen-reported data before it reaches decision-makers.

---

## Deduplication Strategy

Three-layer dedup, checked in order:

1. **Phone-based** (strongest signal) — same phone number = same business, regardless of post name. Catches cases like LOUISSPA posting under 18 different staff names.
2. **Exact name+location** — identical business name at identical location
3. **Fuzzy name** — normalized name comparison (strips Thai prefixes like ร้าน, requires 10+ char match for substring)

Phone-based dedup was the critical insight from analyzing the collected data. Without it, one business with phone 0838506969 created 18 separate entries.

---

## Deployment

| Platform | Use | Cost |
|----------|-----|------|
| **Cloudflare Pages** | Frontend static hosting | Free |
| **Supabase** | PostgreSQL + Storage + Realtime | Free tier |
| **Google Sheets** | Data backup (Apps Script hourly refresh) | Free |
| **Google Drive** | Photo backup | Free |
| **Telegram API** | Data source (scraper) + notifications (bot) | Free |
| **Google Gemini** | AI extraction and enrichment | Free tier |

Total monthly cost: **$0**

The daemon runs locally via macOS launchd (`~/Library/LaunchAgents/com.sabai.scraper.plist`). For production: deploy worker to Render (render.yaml configured).

### Deploying to Cloudflare Pages

```bash
# Refresh snapshot from Supabase
node -e "... (pull from companions table, write to public/data.json)"

# Build
npx vite build

# Add SPA redirect
echo "/*    /index.html   200" > dist/_redirects

# Deploy
npx wrangler pages deploy dist --project-name sabaisabai-airdnd
```

Live URL: `https://sabaisabai-airdnd.pages.dev`

### Photo file counts — the pipeline owns them, not you

Cloudflare Pages has a 20k-file deploy cap. This has been "fixed" five separate
times by agents writing ad-hoc prune/photo-sync workarounds (vite prune,
dist prune, syncing photos into `public/images`, vercelignore). Do not write
another. The build chain owns the solve:

- `npm run build` runs `verify:snapshot -- --quiet` first and fails the deploy
  if the snapshot is dishonest (missing photo files, stale, phantom channels).
- Photo galleries come from `data.json`; there is no separate gallery index.
- Photo storage/archiving is `scripts/photo_storage.js` + `scripts/stage_snapshot_photos.js`.

If a photo count or file-limit problem appears, fix it in the pipeline (or
report it), never by a one-off script that prunes or re-locates assets.

### Deploying the scraper to Render

The `render.yaml` has two services:
- `airdnd-platform` (web) — serves the built frontend
- `airdnd-live-intake` (worker) — runs `npm run scrape:watch` continuously

---

## Database Schema (Supabase)

### companions (listings)
Core fields: `id`, `name`, `location`, `city`, `price`, `description`, `image_url`, `tags`, `metrics`
Contact: `phone`, `hours`, `line_url`, `telegram_url`, `maps_url`
BI: `raw_text`, `source_message_ids`, `photo_urls`, `drive_photo_urls`, `user_rating`, `service_tags`, `discussion_notes`
Meta: `source_channel`, `mention_count`, `is_safe_image`, `latitude`, `longitude`, `created_at`, `updated_at`

### channel_messages (raw archive)
Every Telegram message stored regardless of listing extraction. Classified by `message_type`: listing, discussion, feedback, admin, spam, unknown.

### photo_archive (photo metadata)
Every photo with: `original_filename`, `stored_filename`, `supabase_url`, `local_path`, `file_size_bytes`, `media_type`

### page_views (visitor tracking)
Session-based analytics with geolocation.

---

## Environment Variables (.env)

```
TELEGRAM_BOT_TOKEN=...
GEMINI_API_KEY=...
TELEGRAM_API_ID=...
TELEGRAM_API_HASH=...
TELEGRAM_SESSION=... (from userbot.js interactive auth)
TELEGRAM_NOTIFY_CHAT_ID=... (owner's Telegram user ID for push notifications)
VITE_SUPABASE_URL=https://fehdtfncbutesgadjsxp.supabase.co
VITE_SUPABASE_ANON_KEY=...
VITE_SUPABASE_SERVICE_ROLE_KEY=...
GOOGLE_DRIVE_FOLDER_ID=...
GOOGLE_SHEET_ID=...
```

Google OAuth: `credentials.json` + `token.json` (refresh via `node scripts/google_reauth.js`)
Supabase Management API: token via `npx supabase login`

---

## How To Resume Work

1. **Check scraper**: `ps aux | grep telegram_scraper` — if not running, start with `./scripts/daemon.sh`
2. **Check data freshness**: compare Supabase timestamps vs `public/data.json`
3. **Refresh snapshot**: pull from Supabase → write to `data.json` → build → deploy
4. **Re-auth Telegram**: if AUTH_KEY_DUPLICATED, run `node scripts/userbot.js`
5. **Re-auth Google**: if token expired, run `node scripts/google_reauth.js`

---

## What This System Can Become

The massage directory is Case Study #1. The same architecture applies to:

- **Citizen Reporting Platform** — citizens send reports (potholes, flooding, safety issues) via Telegram → AI extracts location, severity, category → dashboard shows where to mobilize resources
- **Healthcare Directory** — community health groups share clinic info → structured directory with contact details, hours, specializations
- **Job Marketplace** — workers and employers post in industry channels → matched listings with skills, locations, pay rates
- **Restaurant/Food Discovery** — food community groups share recommendations → real-time directory with photos, prices, locations
- **Any community that talks about supply can be turned into a platform that connects demand**

The key insight: the AI extraction pipeline (Telegram → Gemini → structured data) is domain-agnostic. Change the source channels, adjust the extraction prompt, and the same system mines intelligence from any community.

---

## Red Dot Design Award

This project is being submitted to Red Dot Award: Brands & Communication Design 2026 (digital interfaces category). Entry deadline: May 8, 2026. The narrative: "Community intelligence at zero marginal cost."

What judges should notice:
- The horizontal data rows (no one does this for a directory)
- Space Grotesk numerals on instrument-panel dark background
- Thai script mixed with Western typographic precision
- The `/methodology` page explaining the AI-as-a-Service concept
- Zero decoration — every pixel earns its place

---
> **Workspace core:** also obey `/Users/nonarkara/Projects/AGENTS.md` — the one-page shared law for every agent (anti-regression, design non-negotiables, Thai rules, CDPT, commit attribution). This project file adds detail; it never loosens those laws.

<!-- non-slop:start -->
## Design quality: Non-Slop
Before any UI, page, dashboard, deck or visual work, read `.non-slop/AGENTS.md` and follow it.
`STYLE.md` lists this repo's deliberate choices: it wins over every generic rule, and nothing listed there is stripped.
Check with `node .non-slop/bin/non-slop.mjs scan .` (and `render <url>` when Playwright is installed). A different agent or person reviews; never self-review.
<!-- non-slop:end -->
