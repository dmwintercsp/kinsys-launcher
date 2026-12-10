# AGENTS.md — KinSys-Launcher project rules

## STRICT NO-MOCK / REAL-DATA-ONLY RULE (permanent, set by Michael 2026-12-09)

Never invent, seed, or hardcode fake notifications, contacts, messages, calendar events, clipboard items, or placeholder stats. Only read live Android APIs and show honest empty states when data or permissions are missing.

This applies to every surface — the brief, the drawer, media, weather, stats, and any future feature. If a permission is missing, the UI says so and shows the real (empty) state; it never fills the gap with invented content.

## Android rendering architecture

Keep the AI Studio React app as the single UI implementation. Never port or recreate its screens, animations, Sudoku boards, or radial menus in Compose or Android XML. Gradle bundles Vite output into `app/src/main/assets/www/`. Keep Home transparent through the React root and WebView so Android supplies the wallpaper. Native code hosts the window, manages Android services and permissions, and supplies device data through `KintoNative`. Keep the bridge restricted to the bundled page.
