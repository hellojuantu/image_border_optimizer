---
name: verify-inktack
description: Exercise InkTack in Chrome after changes to drawing, rotation, themes, board files, imports, touch, settings or downloads. Capture light and dark screenshots, accessibility trees, traces and actual PNG files.
---

# Verify InkTack

Run from the repository root with Node.js 22.13+ and Google Chrome. Set `BROWSER_CHANNEL` to use another installed Playwright Chromium channel.

## Launch

```sh
npm ci
npm run build
skill=.agent/skills/verify-inktack
"$skill/check.cjs" doctor
```

Install once per clean checkout. Require a successful production build after source edits. Concurrent readers can share a finished build. Build in a separate checkout when others are building because webpack replaces `dist/`.

Playwright serves the bundle locally at `https://editor.test/` and blocks external requests in the helper. Some tests open `dist/index.html` directly, including phone and touch checks. No server, login, API key or seed data is needed.

## Doctor

Run `"$skill/check.cjs" doctor` before driving and after any failure. It starts separate fresh contexts with light and dark OS preferences. Each must print `Ready https://editor.test/` with the same build fingerprint. It waits for loading to finish, the canvas and **Getting started** to appear, the hidden canvas row to attach and **Rectangle** to become clickable. It makes no edits. Check the proof prints the same fingerprint.

## Drive

```sh
"$skill/check.cjs" proof
node --test --test-concurrency=1
```

The proof repeats the same journey in both contexts at 1600 × 960 and 1×. It reveals the compact canvas list, enables dots through **Main menu**, draws a rectangle and reloads immediately to check draft recovery. It then rotates the restored shape with Shift and opens **Minimap**. It switches to the opposite theme, reloads, selects the rotated edge and expands **Transform** to edit the width. It returns to **System**, changes the OS preference live, opens Settings, creates a second canvas, inserts the first PNG as a layer and opens **Release flow** through **Examples**. Review the gallery in each theme. Run `node --test test/examples.test.cjs` for all categories, narrow screens, isolated drafts and undo after closing the gallery.

The second command runs all tests against that build. Choose targeted checks from the [feature map](features/README.md). Run `npm test` for lint, a fresh build and all tests.

## Evidence

Require exit status zero. The printed `.cache/verify/rectangle-*` directory contains `light/` and `dark/` named for the initial OS setting. Compare matching PNG screenshots and ARIA snapshots, especially **menu**, **override**, **restored-edit**, **import** and **example**. The override and restored edit show the opposite theme. Inspect each `trace.zip` for the actions. A failed run may leave partial evidence.

The helper samples the rendered stroke and paper before and after the theme override. It checks every downloaded pixel for opaque white paper and a two-pixel graphite outline (#202124) inset 20 pixels for the drawing and 40 pixels after inserting the exported PNG as a layer. Grid dots, selection handles and display filters must stay out of the output.

| Download saved as | Expected size | Suggested name |
| --- | --- | --- |
| `export.png` | 220 × 140 | Whiteboard.png |
| `rotated-export.png`, `restored-export.png` | 140 × 220 | Whiteboard.png |
| `edited-export.png` | 140 × 160 | Whiteboard.png |
| `import-export.png` | 260 × 180 | Canvas 2.png |

For other journeys, record the command, entry point, output and exit status. Check side effects by reopening saved work or decoding downloads. Drive visible controls. Identify any browser or service boundary substituted by the test.

## Cleanup

The helper closes its own browser on success and failure. Profiles, temporary downloads and storage are disposable. Keep the evidence directory. Confirm both traces open and downloaded PNGs decode after exit. Leave other browsers and development servers untouched.
