# Decisions

Defaults chosen where the brief was ambiguous. Change freely.

1. **Design source**: `docs/design/screen-*.html` are the decoded, font-stripped markup of the "Hairapp AI Kiosk - Draft Design" canvas (welcome, privacy, scan, gallery, result, admin). Dark/light token values are copied from it.
2. **Fluid sizing**: kiosk sets `html { font-size: min(100vw/72, 100vh/128) }`, so `1rem = 10px` at the 720x1280 reference and everything scales to 1080x1920. Shared components size themselves with `calc(N * var(--u))`, where `--u` is one design pixel. Kiosk: `--u: 0.1rem`. Admin: `--u: 0.04rem` (its toggle is about 41px).
3. **Shared UI** lives in `packages/ui` (`@hairapp/ui`, source-only TS consumed by Vite) so kiosk and admin share tokens, theme and components.
4. **Fonts** come from `@fontsource` packages (bundled, work offline on the kiosk), not a CDN.
5. **Theme order**: `?theme=` URL param (kiosk only) > localStorage `hairappTheme` > dark.
6. **Preview provider, panel (1080x1920, front camera), printer (browser print), hosting (Docker on one VPS)**: defaults assumed; not yet confirmed. Phase 3 will ask once.
