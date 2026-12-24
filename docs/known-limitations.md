# Known Limitations

Status: Phase 0. These are accepted or expected limits of the design. Add discovered ones as work proceeds.

## Product

| Limitation | Reason | Possible later answer |
| --- | --- | --- |
| Rejected or unfinished uploads can leave files in storage | Nothing cleans them up yet | Phase 11 |
| Lyrics timing cannot be edited in Kantayo | Files must come with their times | A lyrics editor, after the MVP |
| The next song is not loaded in advance | The announcement hides 4 seconds of loading | Preloading, if slow connections need it |
| 40 sample songs share three generated videos, and three have our own lyrics with beeps for music | No licensed content yet | See D5 |
| The playback history cannot be viewed yet | It is recorded only | Phases 8 and 11 |
| No popular catalogue at first | Licensing takes time | Licensor or producer agreements |
| Internet required | Cloud design | Offline edition |
| Phones are not microphones | Browser audio delay is too high for singing | Not planned |
| Favourites are lost when browser data is cleared or after 60 inactive days | Guests have no account | Optional accounts |
| The turn notice needs the page to be open | Nothing reaches a locked phone. The TV also names the next singer | Push notifications, if home tests show the need |
| Titles of saved YouTube songs may be older than 30 days | YouTube wants them refreshed. This happens only when the video is found again | A daily job, Phase 12 |
| Terms, privacy and content pages are drafts | No lawyer has seen them, and there is no contact address | Before the public beta, Phase 12 |
| Anyone at the TV can become host | Suits a home | Staff accounts for venues |
| No payments during the beta | Learn first, sell after | Phase 14 |
| Hosts must buy again each year themselves | No automatic renewal, by the owner's choice | Reminder before the pass ends |
| First come first served, no rotation | MVP scope | Singer rotation |

## TV

The player's own limits for browsers and media are in [player.md](player.md#5-limitations).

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
| YouTube songs are for the free beta only | Its policy forbids charging users to watch embedded videos, see [ADR-0016](decisions/0016-youtube-in-free-beta.md) |
| About 95 new YouTube searches a day for all rooms together | Google's default limit. Saved results and pasted links still work after that |
| Pasted videos need not be karaoke | Nobody checks them. Hosts can remove them from the queue |
| At an address like `192.168.1.5`, YouTube refuses many karaoke videos (error 150) | YouTube wants the page to have a name. This affects only tests at home: the TV's start screen offers the same address through sslip.io, a public naming service. Some routers block such names |
| YouTube on the owner's 2019 TV is not confirmed | It played on Chromium 64, which is close, but YouTube may stop supporting old browsers at any time |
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
| Windows Firewall may block other devices from local Supabase | A TV or phone cannot connect live to port 55321. The app does the same for sign-in and live updates through its `/supabase` path |

## Not verified in Phase 0

- Behaviour on more than one real TV. Only a 2019 Samsung has been tested, and only with the check page, not the app.
- Whether TV browser apps use the same engine as the manufacturers' published web-app engines.
- Price, Philippine rights and OPM coverage of Stingray or any other licensor.
- Who grants mechanical, synchronisation and lyrics rights in the Philippines.
- Final payment fees, and Stripe availability for a Philippine company.
- Philippine consumer and online-selling rules, and how VAT thresholds apply to StrataLabs.
- Whether a 2019 TV trusts the security certificates used by Vercel and Supabase. Check as soon as staging exists.
- Trademark and domain availability.
- Vercel's official wording on commercial use of the Hobby plan.
- Cost estimates, which rest on assumed usage.
- SQL and code samples, which are design sketches and have not been run.
