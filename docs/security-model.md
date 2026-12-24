# Security Model

Status: Approved 2026-12-23.

## 1. What we protect

Room control, session privacy, licensed media, admin access, and running costs. Guests give only a display name. From Phase 14, also purchases and paid access; card details never reach Kantayo.

## 2. Identity

| Actor | Identity |
| --- | --- |
| Guest, host, display | Supabase anonymous user, created silently in the browser |
| Paying host (Phase 14) | Permanent Supabase user, converted from the anonymous one |
| Admin | Permanent Supabase user with multi-factor login, listed in `app_admins` |

- Anonymous sign-in must be called **from the browser**. From the server, every guest would share one IP limit.
- The default of [30 anonymous sign-ins per hour per IP](https://supabase.com/docs/guides/auth/rate-limits) is too low for a large party behind one router or a carrier sharing addresses. Raise it (proposed: 300) and protect sign-in with Cloudflare Turnstile.
- Being signed in proves nothing about a room. Every request checks membership in the database.
- The server verifies the JWT itself and never trusts an unverified cookie session.

## 3. Pairing

### Room code

| | QR token | PIN |
| --- | --- | --- |
| Form | Session ID, version and HMAC-SHA256 signature | 6 random digits |
| Guessable | No | Yes, so rate limited |
| Ends when | Session ends or the host rotates | Same, and after 12 hours |

- The QR opens `/join#t=...`. A URL fragment is not sent to servers or in referrer headers. Joining replaces the address, so the token does not stay in the browser history.
- The signature uses a server secret, so tokens need no storage and can be shown again after a TV refresh.
- PIN and QR grant **guest** only.

### Host code

A separate signed token: single use, valid for 10 minutes, visible only when requested from the TV. Using it raises a version number under the session lock, so two people scanning together cannot both succeed.

A host who loses their phone gets a new code from the TV menu. Physical access to the TV is therefore equal to host access, which matches how a living room works. It is not suitable for a KTV venue; that needs staff accounts.

### PIN guessing

There are one million PINs. With 1,000 active rooms, each guess has a 0.1% chance of hitting some room. Defences: failure limits per user and IP, a service-wide failure alert that switches on Turnstile, join locking, rotation, and guest removal. A successful guess grants only guest access in a room the attacker cannot see. If room numbers grow well beyond this, move to longer codes.

## 4. Authorisation

| Action | Guest | Host | Display | Admin |
| --- | --- | --- | --- | --- |
| View room | Yes | Yes | Yes | Summary only |
| Reserve | By room rules | Yes | Yes | No |
| Cancel | Own only | Any | Any | No |
| Move, lock, control, skip | No | Yes | Yes | No |
| Remove guests, end session | No | Yes | Yes | End only |
| Report playback, get media | No | No | With lease | No |
| Show a new host code | No | No | Yes | No |
| Manage library | No | No | No | Yes |

Checks run inside the same transaction as the change, after the lock.

## 5. Database access

- Browsers use the publishable key for Auth and Realtime only.
- `cmd_*` functions can be executed only with the secret key, which exists only in server code.
- That key bypasses Row Level Security, so its use is limited: one server module may import it, a lint rule blocks others, and the acting user ID always comes from the verified token.
- `security definer` functions set a fixed `search_path`.
- Details in [database-design.md](database-design.md#6-row-level-security).

## 6. Threats

| Threat | Mitigation |
| --- | --- |
| Guest calls host endpoints | Role checked in the database function |
| Guest edits or cancels others' songs | Ownership check |
| Double tap or replayed request | `commandId` log |
| Skip and song end collide | `expectedPlaybackId` |
| Listening to another room | Private channels with a membership policy |
| Sending fake events | No browser insert policy on `realtime.messages` |
| Removed guest keeps listening | New channel topic |
| Removed guest rejoins with a new identity | Host rotates the code; the interface offers this when removing |
| Cross-site request forgery | `SameSite=Lax` cookies and an Origin check |
| Script injection through names or lyrics | React escaping, no raw HTML, Content Security Policy |
| Malicious upload | Admin only, type sniffing, private bucket, separate storage origin |
| Copying media URLs | Short expiry, issued only for the current and next song. Not DRM |
| Offensive display names | Host can rename or remove; length and control-character limits |
| Mass anonymous accounts | Turnstile, limits, cleanup |
| Cost attack | Limits, spend caps, usage alerts |
| Fake or repeated payment webhook | Signature check, unique event ID, confirmation with the provider |
| Changed price | Amount set by the server and compared with the amount paid |
| Shared paid account | One active session per account |

## 7. Secrets

| Variable | Exposure |
| --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | Public. A path such as `/supabase` in local development only |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public |
| `NEXT_PUBLIC_APP_URL` | Public |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | Public |
| `SUPABASE_URL` | Server only |
| `SUPABASE_SECRET_KEY` | Server only |
| `PAIRING_TOKEN_SECRET` | Server only |
| `YOUTUBE_API_KEY` | Server only, optional. Restrict it to the YouTube Data API v3. Sent in a header, so that logs never hold it |

The Turnstile secret is configured in Supabase Auth. Its use on joins adds `TURNSTILE_SECRET_KEY`, server only.

- Sign-in cookies can be read by scripts, because the Supabase browser client manages them. This makes the Content Security Policy in Phase 12 important.
- Variables are validated at start-up. If one is missing or malformed, every request fails and the log names the variable, never its value.
- `.env.example` lists names only. Real values live in Vercel and a password manager.
- Each environment has different secrets.
- Rotating `PAIRING_TOKEN_SECRET` invalidates all QR codes, so do it at a quiet time.

## 8. Privacy

- Collect a display name and anonymous usage. No contact details from guests.
- IP addresses are used for rate limits as keyed hashes and deleted within 24 hours.
- Logs exclude display names, tokens, PINs and signed URLs.
- Singer names are cleared from history after 30 days.
- Publish a privacy notice and review obligations under the Philippine Data Privacy Act before launch.

## 9. Checks before release

- [ ] A guest token fails on every host and admin endpoint
- [ ] A member of room A cannot read, join or change room B
- [ ] Direct database calls with the publishable key return nothing
- [ ] No server secret in the browser bundle
- [ ] Rate limits verified against a real deployment
- [ ] Security headers and Content Security Policy verified
