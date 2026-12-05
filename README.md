# DANNYREESE70 LIVE

A free live radio music-review show for independent artists, running at **[liveonairradiomusicreview.com](https://liveonairradiomusicreview.com)**.

Artists submit songs. The songs play in full on a nightly live show (4:00 PM to midnight CT, and later if the queue is still going). The crowd votes 1 to 10 while each song plays. A 24/7 radio stream sits alongside the live show.

This repository is a public, sanitized snapshot of the show website: the page generator, the public pages, the Cloudflare Pages Functions, the D1 migrations, the minute cron worker, and the domain / live-chat worker.

## Features

Confirmed from this code and the public site:

- Free submissions, up to 10 songs per artist per day, accepted 24/7 (including during the live show)
- Optional **Cut the Line** ($10), **Super Cut the Line** ($40), and one optional **Extra Song** ($5)
- Every queued song plays in full; the day's queue is finished even if that runs past midnight
- Live voting on a 1–10 scale for the whole time a song is on, including replays, with no account required
- Live lineup, queue, and leaderboard
- Live chat (Cloudflare Durable Object)
- Artist coaching packages (with optional Workers AI write-ups)
- Show sponsorships and optional tips for the hosts
- Confirmation, reminder, on-air, and results email
- 24/7 radio stream (Caster.fm), with a cron watchdog that can wake a sleeping server
- Explicit-lyrics notice; hate speech and threats are not allowed

## Architecture

```mermaid
flowchart LR
  subgraph Listeners["Artists and listeners"]
    U[Browser]
  end

  subgraph Cloudflare
    W["Domain worker\nliveonairradiomusicreview.com\nChat Durable Object"]
    P["Cloudflare Pages\nstatic show pages +\nPages Functions /api/show"]
    CR["Cron worker\n* * * * *"]
    D1[("D1 SHOWDB")]
    KV[("KV SHOWAUDIO")]
    AI["Workers AI"]
  end

  subgraph External
    SQ[Square Checkout]
    BV[Brevo Email]
    RA["Caster.fm radio"]
  end

  U --> W
  W -->|static pages and API proxy| P
  W -->|WebSocket chat| W
  P --> D1
  P --> KV
  P --> SQ
  P --> BV
  P --> AI
  CR -->|tick, sponsor reminders| P
  CR --> D1
  CR -->|watch / wake stream| RA
```

| Piece | Role |
| :--- | :--- |
| `src/show.py` + `src/js/show-*.js` | Generates the public pages (live show, submit, vote, coaching, sponsor, terms) |
| `site/` | Built public pages, styles, images, and host audio clips |
| `functions/api/show/` | Submissions, voting, lineup/state, checkout, radio, tips, sponsors, staff hooks |
| `functions/_lib/showcore.js` | Show clock, lineup, votes, results, order settlement |
| `migrations/` | D1 schema for shows, votes, sponsors, listeners, and related tables |
| `cron-worker/` | Every-minute tick, radio watchdog, unpaid-sponsor reminders, related jobs |
| `domain-redirect/` | Custom-domain worker for the show site and the live-chat Durable Object |

Payments go through Square (`functions/_lib/showsq.js`) using the `SQUARE_TOKEN` secret. Transactional email goes through Brevo (`BREVO_API_KEY`). Tick and proxy auth use `SHOW_TICK_KEY`. None of those values are in this repository.

## What's in this snapshot — and what isn't

This is the show website, cleaned for a public repo. Secrets were removed or pointed at environment variables. Personal inboxes were replaced with `host@example.com` or the public sender `songs@dannyreese70.com`. Cloudflare resource IDs in Wrangler files are placeholders you fill in for your own account.

**Not included** (on purpose):

- Production secrets, tokens, and credential dotfiles
- The custom-song / gift-card / ringtone code that shares the artist-site Pages project
- Operational box-side broadcast tools (encoder, TTS, Icecast source), which are coupled to private stream credentials
- Staff preview secrets and backups

The running production show still uses those private bindings and tools. This repo is the public, reviewable core.

## How it's deployed

The live site is a **Cloudflare Pages** project with Functions, plus two Workers.

1. Put secret values into Cloudflare (never into git): `SHOW_TICK_KEY`, `SQUARE_TOKEN`, `BREVO_API_KEY`, `DANNY_EMAIL`, `SESSION_KEY`, `ADMIN_KEY`, and any YouTube or Caster tokens the cron worker needs.
2. Create a D1 database and a KV namespace, then put their IDs into `wrangler.toml` and `cron-worker/wrangler.toml`.
3. Apply migrations: `npx wrangler d1 migrations apply SHOWDB --local` (and the remote equivalent when you intend to).
4. Deploy Pages from this directory (the Functions directory is included automatically when `wrangler.toml` points at `site/`):

   ```bash
   npx wrangler pages deploy site --project-name=dannyreese70-live-show
   ```

5. Deploy the domain / chat worker and the cron worker:

   ```bash
   cd domain-redirect && npx wrangler deploy
   cd ../cron-worker && npx wrangler deploy
   ```

Production currently serves the show on `liveonairradiomusicreview.com` via the domain worker, with the Pages project as the origin for HTML and `/api/show/*`.

## License

MIT © Danny Reese
