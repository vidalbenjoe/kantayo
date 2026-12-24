# ADR-0015: One-year pass, paid once

Status: Accepted · 2026-12-24. Supersedes the offers in [ADR-0013](0013-host-paid-entitlements.md); the rest of that record stands.

## Context

ADR-0013 planned a 48-hour Party Pass beside monthly and yearly plans. The owner wants one simple offer without subscriptions. A single payment for access with no end date was considered first, but the server is paid for every month, so old buyers would keep costing money while bringing in none.

## Decision

- Kantayo has one paid offer: a pass that gives 12 months of access for a single payment. The Party Pass and subscriptions are dropped.
- Nothing renews or charges automatically. Hosts choose whether to buy another year.
- The year starts when payment is confirmed. Buying again early adds 12 months to the current end date.
- Buyers get access to the service StrataLabs hosts. They do not receive a copy of the software.
- Access is still decided by `entitlements`, with `ends_at` set. No subscription records or cancellation are built.

## Consequences

- Returning buyers help pay continuing costs, but each must decide to buy again. A reminder before the end date matters.
- Phase 14 becomes smaller: no automatic renewal or grace period. GCash's unclear support for renewal no longer matters.
- Licences charged per play or per year are easier to cover than with endless access, but fixed fees are still preferred.
- There is no cheap option for a single party. The free tier is the only way to try Kantayo.
- YouTube stays switched off. A one-time payment for access is still a payment.

## Alternatives

- **One payment, no end date:** simplest promise, but income depends entirely on new buyers. Chosen briefly and replaced the same day.
- **Keep the 48-hour Party Pass too:** suits single parties, but adds a second offer. May return if the beta shows demand.
- **Subscriptions:** most predictable income. Dropped by the owner.
- **Sell a downloadable copy:** needs the offline edition, copy protection and distribution licences.

## Revisit when

The beta shows that a year is too much for one party, or repeat purchases do not cover running costs.
