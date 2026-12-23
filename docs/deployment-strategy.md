# Deployment Strategy

Status: Approved 2026-12-23. Nothing is deployed. Prices checked 2026-12-23; confirm before subscribing.

## 1. Environments

| Environment | App | Database | Data |
| --- | --- | --- | --- |
| Local | `pnpm dev` | Supabase CLI in Docker | Seed data |
| Preview | Vercel preview per pull request | Shared staging project | Fake data only |
| Staging | Vercel, fixed address | Staging project | Fake data and test media |
| Production | Vercel | Separate production project | Real |

Production and staging never share a database, keys, storage or secrets. Vercel's preview environment holds staging values only, so a preview cannot reach production.

## 2. Region

Supabase in Singapore (`ap-southeast-1`), with Vercel functions in Singapore (`sin1`). Functions far from the database would add a long round trip to every command.

## 3. Release flow

```mermaid
flowchart LR
    PR[Pull request] --> CI[Lint, types, tests, build]
    CI --> PV[Preview]
    PV --> M[Merge to main]
    M --> SM[Migrate staging]
    SM --> SD[Deploy staging]
    SD --> E2E[Smoke tests]
    E2E --> AP{Manual approval}
    AP --> PM[Migrate production]
    PM --> PD[Deploy production]
```

- Migrations run before the app and must work with the previous version of the app.
- App rollback: promote the previous Vercel deployment. Database rollback: a new forward migration.
- A deployment must not interrupt a party. Open pages keep working because API and event changes are additive; the TV refreshes only when idle.

## 4. Portability to Docker

Rules that keep self-hosting possible:
- Standard Node runtime. Add Next.js standalone output when a Docker image is first built.
- Scheduled jobs in Postgres, not Vercel Cron.
- No Vercel-only storage, key-value or configuration services in application code.
- Storage behind an adapter.

Supabase can also be self-hosted, though running it is significant work. The goal is portability, not a supported self-hosted product.

## 5. Monitoring

| Concern | Tool |
| --- | --- |
| Errors in browser and server | Sentry |
| Request logs | Structured JSON in Vercel logs with `requestId`, `sessionId`, `code` |
| Database and Realtime | Supabase reports |
| Uptime | External check on `/api/health` |

Alerts: error spike, failed-join spike, repeated media failures, Realtime connections above 70% of quota, egress above 70% of quota.

Product measures come from `playbacks` and session tables, so no advertising tracker is needed.

## 6. Backups

- Supabase Pro keeps daily backups for 7 days. The Free plan has none.
- Database backups do not include media files. Keep master copies of all media and lyrics outside Supabase.
- Test a restore into a temporary project before launch.

## 7. Cost

### Fixed monthly cost

| Stage | Vercel | Supabase | Total |
| --- | --- | --- | --- |
| Development, Phases 1 to 11 | Hobby, $0 | Local plus Free, $0 | $0 |
| Private beta and launch | Pro, $20 per seat | Pro, $25, including one small project | **About $45** |
| Paid staging as well | | One more project, $10 | **About $55** |

Plus a domain. Hobby is generally understood to be for non-commercial use, but Phase 0 confirmed this only through Vercel community answers. Check the current terms, and move to Pro before the product earns money or serves the business. Free Supabase projects pause after a week without activity.

Selling access makes the service commercial, so paid hosting plans are required from the first sale. Payment fees are extra; see [monetisation.md](monetisation.md#7-payment-design).

### Usage estimate

Assumes 1,000 sessions a month, each three hours, 45 songs and 16 devices. These are estimates, not measurements.

| Item | Native audio | Hosted video | Included in Supabase Pro |
| --- | --- | --- | --- |
| Media per session | 270 MB | 3.4 GB | |
| Media per month | 270 GB | 3,375 GB | 250 GB |
| Extra on Supabase at $0.09 per GB | **About $2** | **About $281** | |
| Extra on [Cloudflare R2](https://developers.cloudflare.com/r2/pricing/) | $0 | $0 for egress | |
| Realtime messages | 4.6 million | Same | 5 million |
| Monthly active users | Up to 16,000 | Same | 100,000 |
| Vercel function calls | About 3.7 million, roughly $2.20 | Same | |

**What this means:** native playback keeps infrastructure cheap. Hosted video is the one thing that can make it expensive, and moving video to R2 fixes that. Content licensing will likely cost far more than infrastructure.

### Controls

Supabase spend cap on, Vercel spend limit set, alerts at 70%, and a system setting for the maximum number of active sessions.

## 8. Before the first sale

- [ ] Payment provider account verified for StrataLabs
- [ ] Webhook secrets separate for test and live
- [ ] Song licences explicitly cover a paid service
- [ ] Tax registration, invoicing and refund policy confirmed by professionals
- [ ] A real purchase and refund completed by the owner

## 9. Before the first deployment

- [ ] Accounts belong to StrataLabs, not a personal login, with multi-factor login
- [ ] Domain chosen and trademark checked
- [ ] Secrets set per environment
- [ ] `HIDE_DEV_PAGES=1` set for the production build
- [ ] Anonymous sign-in limit raised and Turnstile enabled
- [ ] Realtime public access disabled in the Supabase dashboard. It is a setting there, not part of the migrations
- [ ] Regions confirmed
- [ ] Backup restore tested
