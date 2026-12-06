# Decisions

Defaults chosen where the brief was ambiguous. Change freely.

1. **Design source**: `docs/design/screen-*.html` are the decoded, font-stripped markup of the "Hairapp AI Kiosk - Draft Design" canvas (welcome, privacy, scan, gallery, result, admin). Dark/light token values are copied from it.
2. **Fluid sizing**: kiosk sets `html { font-size: min(100vw/72, 100vh/128) }`, so `1rem = 10px` at the 720x1280 reference and everything scales to 1080x1920. Shared components size themselves with `calc(N * var(--u))`, where `--u` is one design pixel. Kiosk: `--u: 0.1rem`. Admin: `--u: 0.04rem` (its toggle is about 41px).
3. **Shared UI** lives in `packages/ui` (`@hairapp/ui`, source-only TS consumed by Vite) so kiosk and admin share tokens, theme and components.
4. **Fonts** come from `@fontsource` packages (bundled, work offline on the kiosk), not a CDN.
5. **Theme order**: `?theme=` URL param (kiosk only) > localStorage `hairappTheme` > dark.
6. **Preview provider, panel (1080x1920, front camera), printer (browser print), hosting (Docker on one VPS)**: defaults assumed; not yet confirmed. Phase 3 will ask once.
7. **Face check**: brightness and motion are real checks on a 64x64 canvas sample. Face detection uses the Shape Detection API when the browser has it, else a centre-vs-edge contrast heuristic. This is a stand-in for a proper detector, and `FaceCheck` is the swap point. The capture button also unlocks after 6s if checks never pass, so a bad detector can't lock the kiosk.
8. **`?detector=mock`** only works in dev builds (e2e use).
9. **Phase 2 share and print**: To phone uses a mock that returns a local blob URL for the QR. Phase 3 replaces it with POST /api/share. Print calls `window.print()` on a hidden print sheet through a `Printer` interface.
10. **Idle**: 60s total. On scan, styles and result screens a 10s "Still there?" prompt shows first. On privacy it resets with no prompt. The language also resets to EN on wipe.
11. **Photo mirroring**: the captured photo is mirrored to match the preview the customer saw.
