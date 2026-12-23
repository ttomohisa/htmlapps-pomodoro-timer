Pomodoro Timer repository

1. Update APP_SPEC.md, README.md, README.ja.md and CHANGELOG.md when behavior changes.
2. Edit src/index.template.html, not generated HTML under dist/.
3. Run ./build-standalone.ps1 in PowerShell (or build-standalone.bat on Windows) to regenerate both standalone variants.
4. Run scripts\check-repository.ps1 before pushing (requires Node.js 24 for tests).
5. Keep generated dist files synchronized when they are committed.
6. A stable version increase in app.config.json merged into main triggers validation, a tag on that commit, and a GitHub Release with both HTML downloads. Pages deployment runs separately.

The app is intentionally local-first, bilingual, light-only, and dependency-free.
