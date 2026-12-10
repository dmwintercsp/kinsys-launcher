# AGENTS.md — KinSys-Launcher project rules

## STRICT NO-MOCK / REAL-DATA-ONLY RULE (permanent, set by Michael 2026-12-09)

Never invent, seed, or hardcode fake notifications, contacts, messages, calendar events, clipboard items, or placeholder stats. Only read live Android APIs and show honest empty states when data or permissions are missing.

This applies to every surface — the brief, the drawer, media, weather, stats, and any future feature. If a permission is missing, the UI says so and shows the real (empty) state; it never fills the gap with invented content.
