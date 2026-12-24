# Monetisation

Status: Approved 2026-12-23, changed 2026-12-24. The owner sells Kantayo through a one-year pass, paid once with no automatic renewal, and dropped the 48-hour Party Pass and the subscriptions ([ADR-0015](decisions/0015-one-year-pass.md)). No prices are set. Tax and consumer-law points need an accountant and lawyer.

## 1. Principles

1. **The host pays. Guests never do,** and never need an account.
2. We sell **access to the hosted service**, not ownership of songs. Songs may leave when a licence ends.
3. Never interrupt a song or a party for payment.
4. Buying happens on the phone. Nobody types a card number with a TV remote.
5. Access depends on an **entitlement** record, never directly on a payment provider.

## 2. Proposed offers

| Offer | Payment | Access | Suits |
| --- | --- | --- | --- |
| Free | None | Short sessions with a small starter catalogue | Trying it |
| **One-year pass** | One time, never renewed automatically | Everything for 12 months from payment | Families |

Proposed limits, to be tested in the beta:

| | Free | Paid |
| --- | --- | --- |
| Songs per session | 5 | Unlimited |
| Catalogue | Starter songs | Full |
| Guests | 5 | 30 |
| Active sessions per account | 1 | 1 |

Prices should be set after the beta and after licensing terms are known.

## 3. Why a one-year pass

The server is paid for every month. With endless access, only new buyers would bring in money while old ones kept costing it. A yearly pass keeps the simple "pay once" message and lets returning hosts share the cost.

- The year starts when payment is confirmed. Buying again early adds 12 months to the current end date.
- Remind hosts before the pass ends. Never charge them automatically.
- Tell buyers before they pay when access ends, that songs may leave, and what happens if the service closes.

At the estimated launch hosting cost of about $45 a month, roughly ₱31,000 a year at an assumed ₱58 to the dollar, a ₱499 pass would need about 63 buyers a year. That price is only an example, and the figure leaves out payment fees, tax, support and licences.

### Usage cost

Technology cost is small. For one three-hour native-audio session, beyond the included allowances:

| Item | Estimate |
| --- | --- |
| Media, 270 MB at $0.09 per GB | $0.024 |
| Realtime, 4,600 messages at $2.50 per million | $0.012 |
| Function calls | $0.002 |
| **Total** | **About $0.04** |

A family singing four times a month for ten years would cost roughly **$18**, excluding support and fixed fees. These figures assume Vercel and Supabase prices. Recalculate them if the owner runs Kantayo on their own server (D18).

**Song licensing is the real risk.** Licensors may charge per play, per subscriber or as a yearly minimum. The price of a year must cover it. Seek agreements with a fixed cost, or include only songs StrataLabs owns. Selling later song packs separately is one way to pay for new licences; it is not approved.

## 4. Effect on YouTube

YouTube's policy says API clients [must not charge users to watch content in an embedded YouTube player](https://developers.google.com/youtube/terms/developer-policies). Requiring a login is allowed; requiring payment is not.

A one-time payment for access is still a payment. If hosts must pay for a session, any YouTube song inside it is effectively behind payment. **YouTube is therefore on only during the free beta** (D20, [ADR-0016](decisions/0016-youtube-in-free-beta.md)). Before the pass goes on sale it must be switched off, or be free for every host. Keeping it would have meant offering every YouTube song without limits in the free tier, giving away the main product.

## 5. Effect on licensing

- Tell every licensor from the first conversation that Kantayo is a paid, commercial service sold as a one-year pass. Terms for a free service will not cover it.
- Ask for the fee basis: per play, per subscriber, revenue share or minimum guarantee. Prefer a fixed fee, because buyers pay one price for the year.
- Household plans do not license public use. Terms must exclude bars, restaurants and events open to the public until a venue product exists.

## 6. Accounts and the TV

```mermaid
sequenceDiagram
    actor H as Host
    participant P as Host phone
    participant S as Kantayo server
    participant X as Payment provider
    participant TV as TV
    H->>P: Scan the host QR
    P->>S: Claim host
    Note over TV,S: Session starts on the free plan
    H->>P: Choose the one-year pass
    P->>S: Sign in and request checkout
    S-->>P: Provider's checkout page
    P->>X: Pay
    X->>S: Signed webhook
    S->>S: Record payment and create entitlement
    S-->>TV: Session upgraded
    S-->>P: Session upgraded
```

- Trying Kantayo needs no account. Buying does, so access survives a lost phone.
- The anonymous user is converted into a permanent one, which keeps the current room and favourites.
- The TV never signs in. When a paying host claims a session, that session takes on their plan.
- The plan is fixed onto the session. If access ends or is revoked mid-party, the session continues until it ends.

## 7. Payment design

### Methods

Cards, Maya and GCash all accept one-time payments. Nothing renews, so GCash's unclear support for automatic renewal no longer matters.

### Provider

| Option | Assessment |
| --- | --- |
| Xendit or PayMongo | **Shortlist for the Philippines.** Published e-wallet fees are around 2%, cards around 3% to 3.5% plus a fixed amount, before VAT. Confirm in writing |
| Merchant of record such as Paddle | Handles foreign sales taxes. GCash support not found. Consider for international sales |
| Stripe | Availability for a Philippine company is unclear |

Choose in Phase 14 through a new ADR. Apply earlier, because business verification takes time.

### Rules

1. Only a verified webhook, or a server check with the provider, grants access. A browser returning from checkout proves nothing.
2. Every provider event is stored once by its unique ID, so repeated webhooks do nothing.
3. Amounts come from our server, never from the browser.
4. Card details stay on the provider's page and never touch Kantayo.
5. A refund or chargeback revokes the entitlement, never deletes the record.
6. A daily job compares our records with the provider's.

## 8. Tax and consumer obligations

- Digital services consumed in the Philippines carry [12% VAT under RA 12023](https://www.pwc.com/ph/en/tax/tax-publications/taxwise-or-otherwise/2025/soon-taking-effect-the-12-vat-on-digital-services.html). An accountant must confirm how thresholds apply to StrataLabs, and invoicing requirements.
- Show the full price, the end date and that nothing renews automatically before payment.
- Publish a refund policy. Philippine consumer and online-selling rules were not researched in Phase 0.

## 9. Measures

Free to paid conversion, repeat purchase rate, refund rate, sessions per buyer per year, and hosting and licensing cost per buyer.
