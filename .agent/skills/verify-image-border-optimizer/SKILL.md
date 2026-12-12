---
name: verify-image-border-optimizer
description: Exercise Image Border Optimizer in Chrome after changes to board files, image imports, touch gestures, layers, connectors, settings or downloads. Capture the edited screen, accessibility tree and actual PNG.
---

# Verify Image Border Optimizer

Run from the repository root with Node.js 22.13+ and Google Chrome. Use `BROWSER_CHANNEL` to select another installed Playwright Chromium channel.

## Launch

```sh
npm ci
npm run build
skill=.agent/skills/verify-image-border-optimizer
"$skill/check.cjs" doctor
```

Install once per clean checkout. Rebuild after source edits. Webpack must compile successfully. The helper and most [browser tests](../../../test/editor.test.cjs) serve the bundle inside Playwright at `https://editor.test/`. Some tests open `dist/index.html` directly, including phone and touch checks. Each test uses an isolated browser context. No port, login, sample account or API key is required. External HTTP requests including the GitHub badge are blocked in the helper.

## Doctor

Run `"$skill/check.cjs" doctor` first when a check fails. It opens an isolated page without editing it, waits for the loading overlay to clear, checks the thumbnail and canvas and tries the Rectangle button without clicking. Require `Ready`, the editor origin and a fingerprint matching the proof run. Rebuild if the source changed. Concurrent readers can share a finished build. Use separate checkouts for simultaneous builds because webpack replaces `dist/`.

## Drive

```sh
"$skill/check.cjs" proof
node --test --test-concurrency=1
```

The proof draws on a blank canvas, verifies the selected Rectangle layer, downloads a PNG and checks its graphite stroke, then reloads the draft and edits the restored layer before opening Settings. The second command runs all tests against the finished build. For targeted work, use the [feature map](features/README.md) to choose the relevant tests. Run `npm test` for lint, a fresh build and all tests.

## Evidence

The proof prints a unique `.cache/verify/rectangle-*` directory. Inspect the before, rectangle, restored edit and settings screenshots with their ARIA snapshots. Keep `trace.zip` for the actions and `export.png` for the result. Require a zero exit status, a 220 × 140 download named `Whiteboard.png` and the decoded pixel `[32, 33, 36, 255]` at (60, 21). A directory can also contain partial evidence from a failed run.

For other journeys, record the command, output, exit status and entry point. Check the observable effect by reopening a saved setting or decoding the downloaded file. Drive the UI without calling app internals. Stub only browser or service boundaries and identify them in the report.

## Cleanup

The helper closes its own browser on success and failure. The profile, downloads and test storage are disposable. Keep the evidence directory. Confirm `trace.zip` opens and `export.png` decodes after the process exits. Leave other browsers and the development server untouched.
