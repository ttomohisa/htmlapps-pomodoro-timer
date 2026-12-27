# Changelog

## 1.1.5 - 2026-12-27

- Hidden media used for processing is skipped by screen readers. A named region makes it easier to navigate to the timer controls with assistive technology.

## 1.1.4 - 2026-12-26

- Keep the Undo action out of keyboard navigation while its notification is hidden.

## Unreleased

## 1.1.3 - 2026-12-25

- Place the version and app license in the desktop footer. Make version details, source and the license available offline in Help on phones and desktops.
- Add a version-only copy action with a manual fallback when clipboard access is denied.

## 1.1.2 - 2026-12-24

- Incorporate the remaining applicable fixes from the superseded v1.0.5 work without rolling back later behavior: avoid an immediately obsolete Flow alert when +5 is pressed before the deadline transition is rendered, and keep round indicators stable between updates.
- Try the display-only Video PiP path if the interactive Document PiP request fails, when supported and the same controlling tab still owns the timer.
- Show seconds in Today for positive totals under one minute, avoid repeated redraw of history reuse controls, and retain distraction Undo when changes cannot be saved (only within the same timer and controller).
- Preserve elapsed focus time, privacy, existing saved data, the v1.1.1 multi-tab safeguards and established distribution formats.

## 1.1.1 - 2026-12-24

- Protect the saved timer, history and settings from stale tabs by coordinating current-version tabs and allowing only one tab to control persistent state.
- Migrate valid older data once to a separate authoritative storage key. Later writes from older open tabs cannot replace the new version's state.
- Verify legacy/current coexistence, tab closing and handover, storage failures, and both standalone variants. The export formats are unchanged.

## 1.1.0 - 2026-12-23

- Add an opt-in setting to hide the task name in both kinds of mini timer and in new system notifications. The main tab, saved history and exports are unchanged.
- Add optional short breaks proportional to time actually focused after Flow overtime. The usual fixed short break remains the default, and every fourth round keeps the configured long break.
- Keep Start and the mini-timer action together. Replace the duplicate introduction and separate PiP panel with one purpose line, a clearly optional task and localized phase names.
- Match the Browser Kitty header, help and desktop footer. Keep the mobile control dock; put version, MIT license and real UTC build time in the final Help disclosure on both screen sizes.
- Fix edge cases when pausing immediately or opening and closing PiP, and validate saved timer data without changing the local storage key or export formats.
- Guard release tags against being moved and published HTML against replacement. Clarify the two release downloads, offline checks, and what the history exports contain.

## 1.0.5

- Simplify the timer layout: remove the redundant hero title, reduce nested card borders, align right-side sections and history rows, and keep an 8px margin/padding/gap scale.
- Improve the bilingual feature descriptions. Restore the PiP action icon within a soft-green secondary button while keeping section headings aligned.
- Fold CSV/JSON export actions under “Export data”, explain each format's scope, and close the menu on outside clicks or Escape.
- Fix the footer separator duplication and streamline the mobile dock, dialogs, and responsive layout.
- Fix notification/audio activation, duplicate Flow completion alerts, idle distraction counts, malformed stored history, short-session display, storage failure messages, and Japanese/English mobile accessibility labels.
- Keep in-memory focus history intact if clearing it cannot be persisted.
- Add unit and browser regression tests, and automate the versioned Git tag and GitHub Release after a validated merge to main.
- Clarify in README, app help and spec that JSON can be exported but not imported, and that Flow defaults to ON; correct build prerequisites and document the release workflow.
- Synchronize committed v1.0.5 standalone assets/manifests, refresh current UI screenshots and add a pre-build consistency check for checked-in distribution files.

## 1.0.4 - 2026-10-11

- Keep the background page still while any native modal dialog is open, preserving the existing Help and Settings scrolling layouts.
- Use the shared shield/check icon for the local-processing badge without changing the app artwork.
- Add bilingual Help guidance and source/generated-HTML regression checks for the modal lock and privacy badge.

## 1.0.3 - 2026-10-10

- Replace the canonical SVG, header icon and embedded favicon with the supplied redesigned artwork, preserving the exact #16624f color and 64×64 rx=16 background.
- Verify artwork preservation and consistent icons across shipped HTML copies.

## 1.0.2 - 2026-10-09

- Add a real English catalog screenshot and use it in the English README, preserving app behavior and the supplied icon.


## Historical development notes (previously unversioned)

- Keep EN / JA target-language controls consistent with localized accessible names and tooltips; localize the Help action.
- Standardize the Japanese privacy badge as 完全ローカル処理.
- Close Help on true backdrop clicks while retaining inside/padding clicks, Close, Escape, and focus return to the Help button.

- Add up to three local duration sets in Settings, with draft-only Apply, deduplication, and preset-only removal/Undo.
- Validate legacy duration-set data and keep the previous set list if browser storage fails, with a retryable error.
- Preserve idle +5 extensions across settings changes and reloads until reset, including legacy timer states.
- Replace Japanese 25-minute session/Flow copy with duration-neutral wording.
- Report session-only settings changes when browser storage fails without resetting active timers.
- Run duration-set, persistence-failure, and existing timer/history regression tests against all four HTML variants.

- Add dated, searchable Today / All history, safe intention reuse, and filtered CSV export.
- Preserve Flow overtime across repeated extensions, pauses, reloads, and delayed timer events.
- Prevent empty completions, held-key repeats, and timer shortcuts inside dialogs.
- Refresh Today after midnight and attribute natural completions to their deadline.
- Preserve newly paused sessions when changing settings and keep video PiP labels aligned.
- Add dependency-free regression tests for source and every generated HTML variant.

## 1.0.0 - 2026-08-16

- Initial release.
- Added timestamp-based Pomodoro timer with configurable focus and break lengths.
- Added interactive Document Picture-in-Picture with Video PiP fallback.
- Added one-line session intention, distraction counter with undo, and Flow overtime.
- Added local history, today summary, notification/sound options, JSON export, and bilingual UI.
- Added mobile control dock and responsive app-like layout.


