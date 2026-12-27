# APP_SPEC.md

## 1. Product identity

- **Current version:** 1.1.5
- **Working name:** Pomodoro Timer / ポモドーロタイマー
- **One-sentence purpose:** Keep the current focus session visible and controllable in a small Picture-in-Picture window while the user works elsewhere.
- **Primary users:** People who work in browser tabs, editors, spreadsheets, and desktop apps and want a lightweight focus timer without an account.
- **Release artifacts:** `dist/index.html` and `dist/index.self-extract.html`

## 2. Problem and outcome

A normal browser timer disappears behind the work it is timing. This app keeps time, the current one-line intention, and essential controls close at hand through PiP while staying fully local.

## 3. Core user flow

1. Open the app locally or on GitHub Pages / Browser Kitty.
2. Start the focus timer. The default duration is 25 minutes.
3. Optionally note a task to keep in view while working.
4. Optionally open PiP and continue working in another tab or application.
5. Record a distraction with one tap if focus breaks.
6. Finish to move to a break. With Flow on (the default), the timer counts up at zero until the user finishes. With Flow off, it advances at the deadline. Neither the next break nor the next focus phase starts automatically unless enabled in Settings.
7. Review today's focus time, completed sessions, distractions, and recent local history.

## 4. Functional requirements

- Default cycle: focus 25 min, short break 5 min, long break 15 min, long break after 4 focus rounds.
- Customizable focus, short-break, and long-break durations, plus up to three locally stored duration sets.
- Start, pause, resume, add five minutes, complete/advance, and reset controls.
- Optional one-line task in the main UI. By default it is also shown in interactive Document PiP, display-only video PiP and notifications where applicable.
- Distraction counter with undo, including in an isolated or failed-write session; the undo action is restricted to the same timer and controller epoch.
- Flow mode (enabled by default): after focus reaches zero, count overtime upward until the user finishes; a break is not started solely by reaching zero. If +5 is pressed just after the deadline but before the expiry transition has been announced, preserve elapsed time and extend without sending a redundant, immediately obsolete Flow notification or chime. Already delivered alerts are not recalled.
- Optional proportional short breaks (off by default): when finishing rounds 1–3 after **positive** Flow overtime, multiply total active focus time by the short-break-to-focus ratio captured on the first Start. Round to the nearest whole minute (half-up), clamp between the currently configured short-break length and 60 minutes. Example: 25:5 and 50 active minutes yields 10. Pauses are excluded. +5 alone does not qualify; previously accrued Flow time still counts if the countdown is extended afterward. Without positive Flow overtime, use the fixed short break; round 4 always uses the configured long break.
- Settings are drafts until saved. Changing the focus or break settings during an active focus session does not replace the start ratio. On reload, valid older active sessions without a ratio use their saved durations. Auto-start uses the assigned break duration; resetting that break restores the assigned duration, not a manual +5. A scaled break does not rewrite settings, duration sets or history.
- Interactive Document Picture-in-Picture when available.
- Canvas/video Picture-in-Picture fallback when supported; it is display-only. If an interactive Document PiP request fails and Video PiP is available, try that display-only path while the same page retains control. Do not retry or open a fallback after a user cancellation, and if both paths fail retain normal timer operation and show the failure. Ownership loss invalidates pending requests and releases resources; closing either kind leaves the timer and history alone.
- Desktop notifications and synthesized local chime are optional.
- Local history (up to 300 focus sessions), a Today summary (rounded seconds clamped to 1–59 for a positive total under one minute), Today/All and task-text filters, and intention reuse before the next focus session starts, stored in `localStorage`.
- CSV export of the currently filtered focus history and JSON export of settings, active timer state, and all history. No JSON import or in-app restore.
- Japanese/English UI without reload.
- Keyboard shortcuts when focus is not inside a form control.

## 5. Data and privacy

- Settings, history, saved duration sets and the active timer use the authoritative `bk-pomodoro-v2` key in v1.1.1. Migrate valid `bk-pomodoro-v1` data on first open only; retain the old key without treating it as a live source once migrated. A still-open version ≤1.1.0 may persist its own state but not overwrite the new authoritative copy. Subsequent legacy sessions are not synchronized to the new version. Clearing current history does not erase a legacy copy; use the browser's site-data controls only if intentional full deletion is desired and all tabs are closed.
- Coordinate current-version pages sharing the same storage location so that only the active holder writes the saved timer. Secondary tabs observe the authoritative state, cannot mutate it or trigger duplicate timer alerts, and resume from the current stored state when ownership passes. No stale pagehide write. If storage or coordination is unavailable at startup, enter an explicit session-only mode without writing shared state; pause an imported running timer to prevent duplicate sounds/notifications. If a write fails after ownership was established, retain control and the in-memory edits, warn persistently until a subsequent successful save, and preserve the history on a failed destructive action. Never silently overwrite saved data. Storage remains browser/location scoped; file URL behavior depends on the browser. Export schema is unchanged.
- Task privacy is opt-in and affects display only: omit the task from Document PiP, the video PiP surface and future system notifications. Saving the setting updates an open mini timer; when storage is unavailable the change applies only in memory. Notifications already delivered cannot be recalled. Main-tab task text, history, reuse and local exports remain unchanged. This is not a screen-sharing or OS-level privacy filter. Exported JSON/CSV is a local file under the user's control.
- The app performs no runtime network request. HTML served over GitHub Pages requires the initial download, while standalone files can run offline.
- No login, analytics, telemetry, advertising SDK, or server-side storage is included.

## 6. Non-goals

- Full task/project management.
- Cloud sync or accounts.
- Team collaboration.
- AI coaching.
- Cross-device statistics.

## 7. UX and accessibility

- Responsive from 320 px upward.
- Mobile layout should feel app-like with a prominent timer and safe-area-aware bottom controls.
- All icon-only controls need accessible names.
- Keyboard focus must be visible.
- Motion must respect `prefers-reduced-motion`. Keep round-indicator DOM nodes stable during repeated countdown rendering; update only when the relevant phase, round or language changes. Avoid repeated writes to the history reuse controls when eligibility has not changed; update when rows, focus eligibility, language or tab control changes.
- Status and toast messages use an `aria-live` region.
- Destructive resets use an in-app confirmation dialog.
- While any native modal is open, both root and body background scrolling are locked; Help and Settings retain their existing inner scrolling layouts.
- The local-processing badge uses the shared decorative shield/check icon; the app logo and favicon remain unchanged.

## 8. Performance expectations

- First interaction works without network access.
- Timer stays accurate after background throttling or sleep by calculating from timestamps.
- Frequent updates recalculate timer/status and PiP display from timestamps. History rendering is reserved for history/filter changes or language updates.

## 9. Browser target

Current stable desktop/mobile Chromium, Firefox, and Safari for the normal timer. PiP is progressively enhanced and feature-detected; interactive Document PiP is expected mainly on supported Chromium desktop browsers.

## 10. Acceptance criteria

- `scripts/check-repository.ps1` builds and verifies both standalone artifacts.
- The generated HTML has no unresolved placeholders or external runtime assets.
- CSP includes `connect-src 'none'`.
- Timer works without PiP.
- Running timer survives reload with correct remaining time or overtime state.
- Main actions, the header title and the mini-timer control stay usable at 320 px in both languages.
- Document PiP controls can pause/resume, add five minutes, and finish/advance when the API is available.
- Fallback video PiP shows mode, time and round. It shows the task only when task privacy is off. Flipping that setting must not reset the current timer.
- With a 25:5 ratio, 50 active minutes after Flow overtime yields a 10-minute short break only when enabled. Test the lower and upper bounds, pauses, rounding, manual extension, reload and the fourth-round exception.
- Currently displayed history can be exported as CSV; all app data can be exported as JSON. There is no JSON importer.
- Export controls are collapsed by default and dismiss when clicked outside or when Escape is pressed.
- Focus history is cleared only after confirmation; a failed storage write must not discard the in-memory history.
- A stable version increase merged into `main` validates and publishes a tag on the merge/push commit and a GitHub Release with the regular and self-extracting HTML downloads. Existing tags are not retargeted and published downloads are not overwritten. Pages is deployed separately.

## Shared shell and in-app help

- The compact bilingual header uses the existing app artwork, a consistently sized title, the desktop local-processing badge and language/help controls. No version or large hero heading in the header. The timer remains the first working surface.
- Place the mini-timer action by the phase and round, not in a separate panel. The phone keeps the fixed timer controls, including short landscape viewports. The informational footer (version, MIT License, GitHub source) and local-processing badge are omitted in the mobile layouts.
- Help covers the basic flow, optional proportional short breaks, PiP limits, task privacy, local storage/exports, shortcuts and alerts. Close via Escape, × or the backdrop; an inside click does not close Help. Return focus to the opening button.
- Finish Help with a collapsed About this app section, available on desktop and mobile. Show the release version, the MIT license and the actual UTC build time from the embedded manifest, not the time the app was opened.

## Offline application information

- Keep the app title, language switch and Help in the header. Use the desktop footer for the version, the app license and the configured GitHub link. At 820 CSS pixels or less hide the informational footer, preserving controls and operational notices.
- Finish Help with a collapsed **アプリ情報 / About this app** section. Show the same release version, a UTC build timestamp and the original license. Keep the source address readable offline. A repository link opens only at the user's request.
- Copy only the public app name, version, build time, variant and source revision when available. If clipboard access fails, offer the same text for manual copying. Never read the clipboard or include file paths or user input in this operation.
- Test both languages with a keyboard, a narrow viewport and a clean offline browser. Verify the last line of the license is reachable, Escape closes Help and keyboard focus returns to the trigger.
- Keep `src/app-info.json` aligned with `LICENSE`, the repository configuration and the actual distributed components. The builder reads these files locally through `scripts/expand-app-info.ps1`. Review the original attribution, license, notice, applicable source and distribution terms before changing a component or its recorded digest. Bundled text hashes use UTF-8 without BOM, trimmed and with LF line endings.

## v1.1.4 — Interaction requirements

Keep the Undo action out of keyboard navigation while its notification is hidden.

## v1.1.5 — Interaction requirements

Hidden media used for processing is skipped by screen readers. A named region makes it easier to navigate to the timer controls with assistive technology.
