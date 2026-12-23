# ADR-0011: No publishing without a rights record

Status: Accepted · 2026-12-23

## Context
Karaoke touches several copyrights, and Philippine courts have found karaoke transmission without a licence to be infringement. Informal content choices are hard to undo.

## Decision
Every media source references a rights record with licensor, basis, coverage, territory and dates. The database refuses to publish a source without a current one. Expiry removes the song from search and new reservations.

## Consequences
- Staff do slightly more work per song.
- Provenance and usage can be shown to licensors.
- The record documents a claim; it does not prove the claim is valid.
- Territory is recorded in the MVP but not enforced by location.

## Alternatives
- **A policy document only:** easily forgotten.
- **Checks in the interface only:** bypassed by imports.

## Revisit when
A licensor requires territory enforcement or specific reports.
