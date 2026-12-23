# Monetisation

Status: Approved 2026-12-23. The owner plans to sell Kantayo through a one-time payment or a monthly or yearly subscription. The owner chose the 48-hour Party Pass as the one-time offer on 2026-12-23. No prices are set. Tax and consumer-law points need an accountant and lawyer.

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
| **Party Pass** | One time | Everything for 48 hours from first use | Birthdays, fiestas, Christmas |
| **Monthly** | Subscription, or one prepaid month | Everything | Regular singers |
| **Yearly** | Subscription, or one prepaid year | Everything, at a discount | Families |

Proposed limits, to be tested in the beta:

| | Free | Paid |
| --- | --- | --- |
| Songs per session | 5 | Unlimited |
| Catalogue | Starter songs | Full |
| Guests | 5 | 30 |
| Active sessions per account | 1 | 1 |

Prices should be set after the beta and after licensing terms are known.

## 3. Why the one-time payment is a Party Pass

Decided by the owner. The alternatives are kept here for reference.

| Meaning | Advantage | Problem |
| --- | --- | --- |
| **Party Pass** (chosen) | Income matches cost; easy to pay by e-wallet; fits how families celebrate | Buyers must return each time |
| Lifetime access | Simple promise, cash early | Costs continue forever after one payment |
| Downloadable copy | Familiar to videoke-machine buyers | Needs the offline edition, copy protection, support for each home, and licences to distribute songs |

### Can a lifetime plan pay for itself?

Technology cost is small. For one three-hour native-audio session, beyond the included allowances:

| Item | Estimate |
| --- | --- |
| Media, 270 MB at $0.09 per GB | $0.024 |
| Realtime, 4,600 messages at $2.50 per million | $0.012 |
| Function calls | $0.002 |
| **Total** | **About $0.04** |

A family singing four times a month for ten years would cost roughly **$18**, excluding support and fixed fees.

**Song licensing is the real risk.** Licensors may charge per play, per subscriber or as a yearly minimum. A lifetime customer would create that cost forever with no new income. Offer lifetime only if the agreements allow a fixed cost, or limit it to songs StrataLabs owns.

## 4. Effect on YouTube

YouTube's policy says API clients [must not charge users to watch content in an embedded YouTube player](https://developers.google.com/youtube/terms/developer-policies). Requiring a login is allowed; requiring payment is not.

If hosts must pay for a session, any YouTube song inside it is effectively behind payment. **YouTube is therefore built but stays switched off** by the owner's decision (D16). Keeping it would have meant offering every YouTube song without limits in the free tier, giving away the main product.

## 5. Effect on licensing

- Tell every licensor from the first conversation that Kantayo is a paid, commercial service with passes and subscriptions. Terms for a free service will not cover it.
- Ask for the fee basis: per play, per subscriber, revenue share or minimum guarantee.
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
    H->>P: Choose a plan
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
- The plan is fixed onto the session. If it expires mid-party, the session continues until it ends.

## 7. Payment design

### Methods

| Method | One-time | Automatic renewal |
| --- | --- | --- |
| Cards | Yes | Yes |
| Maya | Yes | Yes, according to [PayMongo](https://docs.paymongo.com/docs/payment-acceptance-subscriptions) and [Xendit](https://help.xendit.co/hc/en-us/articles/4408498827545--PH-How-to-activate-subscription-payments-for-my-business) |
| GCash | Yes | **Do not assume.** PayMongo's documentation does not support it, and other sources conflict |

GCash is too important in the Philippines to leave out. Therefore **every plan can also be bought as a prepaid period that does not renew**, with a reminder before it ends. The first release can sell only prepaid passes, months and years, and add automatic renewal afterwards.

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
5. A failed renewal gives a 7-day grace period.
6. A refund or chargeback revokes the entitlement, never deletes the record.
7. A daily job compares our records with the provider's.

## 8. Tax and consumer obligations

- Digital services consumed in the Philippines carry [12% VAT under RA 12023](https://www.pwc.com/ph/en/tax/tax-publications/taxwise-or-otherwise/2025/soon-taking-effect-the-12-vat-on-digital-services.html). An accountant must confirm how thresholds apply to StrataLabs, and invoicing requirements.
- Show the full price, renewal date and cancellation method before payment. Cancelling must be as easy as subscribing.
- Publish a refund policy. Philippine consumer and online-selling rules were not researched in Phase 0.

## 9. Measures

Free to paid conversion, passes per host per year, renewal rate, refund rate, and licensing cost per session.
