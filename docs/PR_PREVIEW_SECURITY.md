# PR preview security

## Build and publish

Same-repository PRs targeting `main` build the standalone HTML, run offline tests and upload a static site with a read-only token. The build receives no Cloudflare secrets. A separate `workflow_run` on the default branch validates the build, repository, open PR, head SHA and artifact, then rechecks the PR after waiting for its deployment slot.

Only the trusted workflow revision supplies deployment code and Wrangler configuration. The publisher validates the static archive, records the SHA-256 digest of the extracted `index.html` and deploys the files without executing them. Preview URLs belong to the shared `bk-previews` Worker. They are public, so use synthetic data.

## Check the public page

A fresh runner checks out the trusted tests with read-only access and no persisted credentials or Cloudflare secrets. It waits for the published HTML to match the uploaded digest and checks the response again in each browser. Chromium, Firefox and WebKit each exercise 320, 390 and 1360 px widths in fresh profiles. The checks cover Japanese and English, help, horizontal overflow, timer start and pause, browser errors and unexpected network traffic.

Look for **PR preview browser tests** on the PR head commit. Its details link to **Publish and verify PR preview**. When a browser case fails, the run retains available screenshots in `preview-browser-failures` for seven days. A separate job with only `checks: write` posts the status. Changes to these trusted checks take effect after merge and must be exercised on a subsequent PR.

## Close and retry

Merging or closing a PR triggers **PR preview closed** with no permissions, secrets or checkout. **Cleanup PR preview** runs from the default branch. It validates the signal, source repository, commit and closed PR against the GitHub API, then rechecks the PR inside the same per-PR queue as deployment. Reopening the PR prevents a queued cleanup from deleting its active preview.

The Cloudflare step deletes only `r<repository-id>-pr-<number>` under `bk-previews`. A missing preview is accepted only for the specific Cloudflare preview-not-found response. Keep Cloudflare credentials scoped to the minimum required permissions and protect changes to trusted workflows through review.

For a missed close event, verify the PR is closed and open **Actions → Cleanup PR preview → Run workflow**. Select `main`, enter the PR number and check the deletion step and the original URL. Expect HTTP 404 after deletion. Use the current workflow for retries, including PRs closed before the fix.

## Regression tests

The standalone repository check includes the cleanup and HTML validation tests. The PR build also runs `node --test tests/ci/preview-workflows.test.cjs` with `yaml@2.9.1` installed in its temporary test directory. The YAML checks cover the event chain, shared queue, trusted checkout, credentials and browser check inputs.

No Codex Security scan or paid scanning workflow is introduced.
