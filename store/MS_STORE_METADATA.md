# SubWatch — Microsoft Store Metadata (EN)

> All user-visible store copy is English. Product name: **SubWatch**. Publisher: **LxStudio**.

## Identity

| Field | Value |
|---|---|
| Product name | SubWatch — Local subscription manager with renewal reminders |
| Publisher | LxStudio |
| Category | Finance |
| Age rating | Everyone (E) — no adult content, no data collection beyond local processing |
| Primary language | English (United States) |
| Price tier | Free with optional one-time Pro upgrade ($14 one-time) via Paddle (out-of-band) |

## PWABuilder inputs

| Field | Value |
|---|---|
| App URL | https://lm203688.github.io/subwatch-lx/ |
| Web manifest URL | https://lm203688.github.io/subwatch-lx/manifest.webmanifest |
| Package name | com.lxstudio.subwatch |
| Publisher display name | LxStudio |
| Support URL | https://lm203688.github.io/subwatch-lx/ |

## Short description (49 chars, limit 100)

> Local subscription manager with renewal reminders

## Long description

Track your subscriptions in a local table, rate each one's value with your own key, and export renewal reminders as ICS. See your annual subscription cost at a glance. No bank connection, no servers, no accounts, no telemetry.

**Everything is stored on your device.** No servers, no accounts, no telemetry. AI features use your own key (Google Gemini); requests go directly from your app to that provider — we are not in the middle.

**Free** — no account, no sign-up:
- Up to 10 subscriptions + manual entries
- up to 20 AI value ratings per month

**Pro (one-time, via Paddle)**: Everything in Free, no monthly limits ($14 once).

**FAQ**

- **Does it connect to my bank?** No. v1 works from data you enter yourself. That is a privacy win: we never ask for bank access.
- **Where is my subscription list stored?** On your device in IndexedDB. Nothing is uploaded to us; AI sends only the current subscription from your browser to your provider.
- **Does it use AI?** Optionally — value ratings with your own Gemini key. Requests go directly from your browser to Google; we are not in the middle.
- **What does Pro cost?** $14 one-time, no subscription.

## Keywords (8)

subscription, renewal, reminder, cancel, unused, spending, budget, finance

## Screenshots (1920×1080, English captions — CAPTURE ON A REAL DEVICE BEFORE SUBMITTING)

| File | Caption |
|---|---|
| `screenshots/01-shot1.png` | Subscription table: name, amount, cycle, next renewal, category |
| `screenshots/02-shot2.png` | Monthly and annual cost at a glance |
| `screenshots/03-shot3.png` | AI value rating from your own key (keep, review, cancel) |
| `screenshots/04-shot4.png` | ICS renewal reminders for your calendar |
| `screenshots/05-shot5.png` | CSV export of the subscription list |

## Icons

- 44×44 (store), 50×50, 120×120, 192×192, 512×512 (repo `icons/`, all generated at assembly).
- Design: product icon glyph, no text.

## Legal / privacy URLs (live)

- Privacy policy: https://lm203688.github.io/subwatch-lx/pages/privacy.html
- Terms of service: https://lm203688.github.io/subwatch-lx/pages/terms.html
- Refund policy: https://lm203688.github.io/subwatch-lx/pages/refund.html

## Release notes

v1.0.0 initial release.

## Open item — out-of-band Paddle (O3)

The Pro upgrade is purchased through **Paddle** (out-of-band checkout), not Microsoft IAP. This path is validated live on PicPress Pro and TextLoom (both MSIX + out-of-band Paddle). If certification flags in-app payments, submit the free-tier store build and keep the PWA (with Paddle Pro) as the full version.
