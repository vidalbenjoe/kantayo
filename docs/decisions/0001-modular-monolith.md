# ADR-0001: One modular Next.js application

Status: Accepted · 2026-12-23

## Context
The landing page, TV, remote and admin share types, rules and design. The team is small.

## Decision
Build one Next.js App Router application, organised by feature, with lint-enforced boundaries. The TV route has its own lightweight layout.

## Consequences
- One build, one deployment, shared contracts.
- A release affects every interface, so changes to contracts must be additive.
- Boundaries depend on lint rules rather than separate packages.

## Alternatives
- **Monorepo with several apps:** more setup for no present benefit.
- **Microservices:** excluded by the brief and unnecessary.

## Revisit when
The TV needs a different build target or native packaging, or separate teams need independent releases.
