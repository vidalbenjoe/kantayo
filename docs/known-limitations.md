# Known Limitations

Status: Phase 0. These are accepted or expected limits of the design. Add discovered ones as work proceeds.

## Product

| Limitation | Reason | Possible later answer |
| --- | --- | --- |
| Songs can be reserved but not played | The player follows in Phase 6. Until then nothing starts by itself, and Skip never appears | Phases 6 and 7 |
| The playback history cannot be viewed yet | It is recorded only | Phases 8 and 11 |
| The songbook holds only invented sample songs | No licensed content yet | See D5 |
| No popular catalogue at first | Licensing takes time | Licensor or producer agreements |
| Internet required | Cloud design | Offline edition |
| Phones are not microphones | Browser audio delay is too high for singing | Not planned |
| Favourites are lost when browser data is cleared or after 60 inactive days | Guests have no account | Optional accounts |
| Anyone at the TV can become host | Suits a home | Staff accounts for venues |
| No payments during the beta | Learn first, sell after | Phase 14 |
| GCash plans may need manual renewal | Automatic GCash renewal is not confirmed | Prepaid periods with reminders |
| First come first served, no rotation | MVP scope | Singer rotation |

## TV

| Limitation | Reason | Possible later answer |
| --- | --- | --- |
| TVs older than about 2019 (Samsung) or 2020 (LG) are unsupported | Browser engines before Chromium 63, see [ADR-0014](decisions/0014-lightweight-tv-player.md) | HDMI now, native TV apps later |
| Needs one press before sound | Browser autoplay rules | None in a browser |
| May need another press after refresh | Same | None in a browser |
| Some remotes behave as mouse pointers | TV browser design | Native TV apps |
| Volume control changes Kantayo's level, not the TV's | Browsers cannot control the TV | Native TV apps |
| Sound delay differs by speaker | Hardware | Manual offset exists; automatic calibration later |

## Media

| Limitation | Reason |
| --- | --- |
| No transcoding; files must already be compatible | Keeps the MVP simple |
| Media links can be copied until they expire | Signed URLs are not DRM |
| No YouTube songs | Its policy forbids charging users to watch embedded videos |
| No pitch or tempo change | MVP scope |

## Technical

| Limitation | Effect |
| --- | --- |
| Song answers are cached for up to two minutes on the network | A withdrawn song can stay visible that long. Reserving will check again |
| Three lint plugins inside `eslint-config-next` do not yet declare ESLint 10 support | `pnpm install` prints a peer warning. Linting works |
| No Turnstile check yet | PIN guessing is limited per person and address, but there is no service-wide protection. Required before public release (Phase 12) |
| Old anonymous users and ended rooms are not deleted yet | Planned for Phase 11 |
| Rate limits trust `x-forwarded-for` | Correct on Vercel. A self-hosted server needs a proxy that sets it |
| Realtime broadcasts are best effort | A lost message is noticed at the next one, or within 60 seconds on phones and 15 on the TV |
| Someone who closes their phone is shown as here for up to three and a half minutes | Online marks refresh once a minute |
| All commands in a room run one at a time | Invisible at party size; not intended for thousands in one room |
| Free plan supports about 12 full rooms at once | Upgrade before beta |

## Local development

| Limitation | Effect |
| --- | --- |
| Windows Firewall may block other devices from local Supabase | A TV or phone cannot connect live to port 55321. `tools/tv-proof` passes the connection through Node instead. The app does the same for sign-in and live updates through its `/supabase` path |

## Not verified in Phase 0

- Behaviour on more than one real TV. Only a 2019 Samsung has been tested, and only with the check page, not the app.
- Whether TV browser apps use the same engine as the manufacturers' published web-app engines.
- Price, Philippine rights and OPM coverage of Stingray or any other licensor.
- Who grants mechanical, synchronisation and lyrics rights in the Philippines.
- Automatic GCash renewal, final payment fees, and Stripe availability for a Philippine company.
- Philippine consumer and online-selling rules, and how VAT thresholds apply to StrataLabs.
- Whether a 2019 TV trusts the security certificates used by Vercel and Supabase. Check as soon as staging exists.
- Trademark and domain availability.
- Vercel's official wording on commercial use of the Hobby plan.
- Cost estimates, which rest on assumed usage.
- SQL and code samples, which are design sketches and have not been run.
