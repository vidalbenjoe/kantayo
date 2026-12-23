# ADR-0013: Host-paid access through entitlements

Status: Accepted · 2026-12-23. The offers were superseded by [ADR-0015](0015-one-year-pass.md) on 2026-12-24

## Context
The owner plans one-time and subscription sales. Local payment methods differ in what they support, guests must join freely, and TVs are poor places to sign in.

## Decision
- The one-time offer is a 48-hour Party Pass (chosen by the owner), beside monthly and yearly plans.
- Only hosts pay. Access is decided by one `entitlements` table. Party Passes, prepaid periods, subscriptions and staff grants all create the same kind of record.
- A session takes on its host's plan when the host claims it or buys, and keeps it until the session ends.
- Payment providers sit behind an adapter and are chosen later. Verified webhooks are the only source of payment truth.
- Billing is built after the private beta. Until then the only preparation is keeping session limits in one place.

## Consequences
- Adding a plan or provider does not affect rooms, queue or playback.
- Buying needs an account; trying does not.
- YouTube conflicts with paid sessions and is removed.
- Commercial use requires paid hosting plans and suitable song licences.

## Alternatives
- **Check the provider's subscription status directly:** ties access to one vendor and cannot express passes or grants.
- **Accounts required from the start:** simpler billing, more friction for first-time hosts.
- **Build billing before the beta:** delays learning whether people want the product.
- **Sell downloadable copies:** needs the offline edition and distribution licences.

## Revisit when
Venue plans, resellers or international sales begin.
