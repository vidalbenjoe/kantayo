# ADR-0008: Supabase Storage first, R2 for video at scale

Status: Accepted · 2026-12-23

## Context
Native audio uses about 6 MB per song, video about 75 MB. Supabase Pro includes 250 GB of egress, then $0.09 per GB. Cloudflare R2 charges nothing for egress.

## Decision
Use private Supabase Storage buckets with signed URLs, behind a small storage adapter. Move hosted video to R2 when monthly egress is forecast to pass 250 GB. `media_assets.storage_provider` allows both at once.

## Consequences
- One vendor and one permission model during development.
- Migration copies files and updates rows, without changing features.
- The adapter must stay limited to signing, uploading and deleting.

## Alternatives
- **R2 from the start:** cheaper at scale, but another account and more setup before it matters.
- **Proxy through Vercel:** expensive, slow and prohibited by the brief.
- **Adaptive streaming service:** better on poor connections, but costs more. Consider if buffering is common.

## Revisit when
Video exceeds the threshold, or a licensor requires protected streaming.
