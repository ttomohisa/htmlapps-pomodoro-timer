# Contributing

1. Edit `src/index.template.html`, not generated files under `dist/`.
2. Keep the app fully self-contained and runtime-network-free.
3. Preserve Japanese and English UI parity.
4. Check the Japanese and English layouts at 320 px, phone landscape and desktop widths. Keep the mobile action bar usable without PiP.
5. Build with PowerShell, run `scripts/check-repository.ps1` with Node.js 24, and try both generated HTML files offline (see [the browser checklist](VERIFY_OFFLINE.md)) before opening a pull request. Keep generated HTML, manifests and user-facing docs in sync. Test the two opt-in Settings controls with both off and again with both enabled, without changing the v1 local storage key or existing history rows.
