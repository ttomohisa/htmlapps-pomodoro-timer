# Pomodoro Timer

[日本語](README.ja.md) · [Open the timer](https://ttomohisa.github.io/htmlapps-pomodoro-timer/) · [Download for offline use](https://github.com/ttomohisa/htmlapps-pomodoro-timer/releases/latest)

Start a focus session and keep the countdown in a small window above your work. The timer also runs in an ordinary tab, with no account or connection required after loading.

[![English desktop timer](assets/screenshot-en.png)](https://ttomohisa.github.io/htmlapps-pomodoro-timer/)

[Mobile layout (Japanese)](assets/screenshot-mobile.png)

## Your first session

1. Press **Start**. If it helps, write one thing you want to finish in the text field. The first session is 25 minutes.
2. Choose **Open mini timer** beside the phase and round to keep the time in sight while you work elsewhere. On a phone, the main timer controls stay at the bottom of the screen.
3. Choose **Finish & next** when you're done. A short break is 5 minutes; every fourth focus session is followed by a 15-minute break. By default you start the next phase yourself.

### Flow overtime

**Flow overtime is on by default.** Reaching zero during focus starts counting *up*; it doesn't force a break. Turn Flow off for a fixed stop. **+5** instead extends your countdown by five minutes. If you extend just after reaching zero before the Flow alert has been sent, the timer extends without that unnecessary alert while preserving elapsed focus time. You can pause and resume, or record a distraction during a started focus session and undo an accidental tap.

For a longer break after an extended session, enable **Settings → Extend short breaks after Flow** and save. With focus set to 25 minutes and short breaks to 5 minutes, finishing after 50 minutes of actual focus gives you a 10-minute break. Paused time doesn't count. Without Flow overtime you get the usual short break; every fourth round still gets the normal long break.

The ratio comes from the focus and short-break settings when you first press Start. The result is rounded to the nearest minute, with the currently configured short break as the minimum and 60 minutes as the maximum. Adding five minutes to the countdown doesn't earn more break time on its own. Once assigned, the break keeps its length on reload or when you change settings. Reset returns to that assigned length, not an extra five minutes you added manually. The option is off by default. [See timer settings](assets/screenshot-settings-en.png).

## Picture-in-Picture

When Document Picture-in-Picture is available, the mini timer has its own start/pause, +5 and finish controls. Video PiP shows the timer and task but leaves the controls in the main tab. If opening Document PiP fails, the app can try Video PiP when supported; browser policies may still prevent it from opening. Cancelling the request does not open another window. If neither is available, use the timer in the main tab as usual. Availability depends on the browser, OS and how you opened the HTML. Closing the mini timer doesn't end the session.

To keep a task name out of sight while using the mini timer, enable **Settings → Hide task in mini timer and notifications**, then save. An open mini timer switches to the timer name instead, and new notifications omit the task. This doesn't hide the main tab, history or exports, or recall notifications already shown. If you're sharing your whole screen, the main tab can still reveal the task. If the browser warns that settings couldn't be saved, check the option again after reloading.

## Keyboard shortcuts

Shortcuts outside controls and dialogs: **Space** start/pause/resume, **P** open/close PiP, **D** record a distraction, **N** finish/advance. Use **Esc**, the close button, or the area outside Help to return to the timer. The final section of Help shows the version, MIT license and build time (UTC).

## Duration sets

In Settings, choose focus (1–180 minutes), short break (1–60) and long break (1–120) durations and whether to start each next phase automatically. You can store up to three duration sets. Saving or removing a set takes effect at once; applying a set fills the fields. Save the settings to use those durations. A started session keeps its time, as does an idle timer you've extended with +5.

The chime is generated locally. System notifications are optional and require permission. Browsers may restrict alerts in the background; the timer recalculates from timestamps when you return.

## Using more than one tab

When this version is opened more than once in the same storage location, one tab controls the saved timer. The other tabs show its state without changing it; close the controlling tab to continue from another. This also prevents a stale tab from overwriting a completed session or a more recent privacy setting. Mini-timer controls belong to the controlling tab. [See the display-only tab](assets/screenshot-tab-en.png).

On the first opening of v1.1.1 in that location, existing valid data is read from the previous storage key and saved separately. An already-open older version can still write its own older data, but cannot overwrite the new version's saved state. It does not synchronize new sessions with v1.1.1: finish using the older tab before upgrading if possible. The earlier storage copy may remain, so if you intend to erase all local app data, close all copies and use the browser's site-data controls. Do not clear site data merely to update.

If this browser cannot coordinate tabs or save locally, the app explains that changes in that session cannot be saved. A previously running timer opens paused in this temporary session. Local exports remain available. If a write fails after the controlling tab has been established, it retains its in-memory changes and shows an unsaved warning; a later successful write clears the warning.

## Session history

The last 300 completed focus sessions stay in this browser. Today’s totals use the local date a session ended. Positive recorded time under one minute is displayed in seconds (rounded to 1–59 seconds); longer totals remain in minutes. Filter by Today/All or search your task text. Reuse a past task before starting a new focus session.

**Export data:** CSV includes the currently filtered focus history, with UTC timestamps and minutes suitable for a spreadsheet. JSON includes settings, the current timer and all retained history, regardless of the filter. The app cannot import that JSON file. There are no accounts, shared task lists or cross-device sync.

## Offline use

Download `pomodoro-timer.html` from [Releases](https://github.com/ttomohisa/htmlapps-pomodoro-timer/releases/latest) and open it in your browser. The smaller `pomodoro-timer-self-extract.html` opens the same app after unpacking in the browser; if that fails, use the regular HTML. Neither needs an install, a server, external fonts or a runtime library.

## Privacy and runtime network protection

The app makes no runtime network requests (`connect-src 'none'`). Settings, task text, the current session and history are stored in this browser’s local storage. Reload in the same browser and location to continue. A different site, profile or local file can have separate storage. Private browsing or clearing site data can discard it. Opening project links takes you to external websites.

## Build, test and release

Edit [the HTML template](src/index.template.html), not the generated files. In PowerShell, run `./build-standalone.ps1` (or `build-standalone.bat` on Windows). Outputs: `dist/index.html` and `dist/index.self-extract.html`. The builder also updates the byte-identical root `pomodoro-timer.html`. The full check is `./scripts/check-repository.ps1`; its tests require **Node.js 24**. There are no runtime dependencies.

## GitHub Pages and releases

For a new deployment, set **Settings → Pages → Build and deployment → Source** to **GitHub Actions**. A push to `main` or a manual Pages workflow run builds and deploys the app. If Pages is disabled, the workflow builds the artifacts but skips publishing.

A stable version increase merged into `main` triggers the [release workflow](.github/workflows/release.yml). After validation it tags that commit as `v<version>` and publishes the two HTML downloads; it doesn't move an existing tag or replace published files. [Pages deployment](.github/workflows/deploy-pages.yml) runs separately.

[Offline checks](VERIFY_OFFLINE.md) · [Specification](APP_SPEC.md) · [Changelog](CHANGELOG.md) · [Contributing](CONTRIBUTING.md) · [MIT License](LICENSE)

## Version and licensing

In Help, open **About this app** for the version, UTC build time, full app license and source address. This works even in a saved HTML file with no connection. **Copy version info** copies only public build details. Input and filenames stay out of the clipboard.

## v1.1.4

Keep the Undo action out of keyboard navigation while its notification is hidden.

## v1.1.5

Hidden media used for processing is skipped by screen readers. A named region makes it easier to navigate to the timer controls with assistive technology.
