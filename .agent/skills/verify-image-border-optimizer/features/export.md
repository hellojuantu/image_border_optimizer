# Export

Save one canvas, copy it or export every canvas in order.

## Sub-features

- `png` downloads the selected thumbnail as a PNG.
- `batch` saves a ZIP or individual PNGs.
- `copy` writes to the clipboard.
- `recover` handles cancellation, unavailable folder access and write failures.

## How to get to it (user POV)

Choose **Export PNG** or **Copy image** below a thumbnail. Select **Settings** → **Export mode** for the batch destination and choose **Export all**.

## Driving it with Playwright

Preconditions: Use desktop Chrome and the supplied test files. Batch tests provide isolated browser storage.

- **PNG.** Run `.agent/skills/verify-image-border-optimizer/check.cjs proof`. Inspect the saved PNG independently of the on-screen rectangle.
- **ZIP and folder.** Run `node --test --test-name-pattern='ZIP|folder export' test/editor.test.cjs`. Read the archive entries and saved files. Both duplicate images survive and existing files keep their contents.
- **Recover.** Run `node --test --test-name-pattern='cancelling|failed write|failed compression|rejected clipboard' test/editor.test.cjs`. Cancellation starts no download. Failures release the editor and avoid a success message.

## Gotchas

The suite substitutes picker responses and reads actual files back from browser storage. It tests rejected clipboard permission. Report native dialogs, successful clipboard writes and live compression separately if exercised.
