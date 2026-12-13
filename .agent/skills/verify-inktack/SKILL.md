---
name: verify-inktack
description: Verify InkTack in Chrome after changes to drawing, themes, draft recovery, files, touch, settings or downloads.
---

# Verify InkTack

## Launch

Use Node.js 22.13 or newer and Chrome. Set `BROWSER_CHANNEL` for another installed Chromium channel. From the repository root, install once per checkout and build after source changes.

```sh
npm ci
npm run build
skill=.agent/skills/verify-inktack
"$skill/check.cjs" doctor
```

Readers can share a finished build. Use separate checkouts for simultaneous builds because webpack replaces `dist/`. Playwright loads the local bundle without a server. The helper routes requests to `https://editor.test/` and blocks external requests. Some phone checks open the built file directly.

## Doctor

Run the doctor before driving and after any failure. Check that the light and dark sessions print the same fingerprint as the proof. If the interface stops responding, start a fresh browser context before retrying.

## Drive

```sh
"$skill/check.cjs" proof
```

The proof finds an offscreen label, exports the selection with a transparent background and compares six PNG downloads and one SVG byte for byte across themes. It also checks keyboard shortcuts, delayed imports and pastes, mobile layout, crop, viewport, minimap, search and batch exports. Touch, keyboard height and clipboard access are simulated.

Use the [feature map](features/README.md) for targeted checks and the [visual review](../editor-ui/SKILL.md) for layout changes. Run each listed suite with `node --test` from the repository root. Confirm the intended cases ran without skips.

## Evidence

Keep the printed evidence directory, even on failure. Inspect each `trace.zip`, the PNG and SVG downloads and the matching screenshots and accessibility snapshots in `light/` and `dark/`. Open saved boards in a fresh profile to check editability. Decoding a PNG cannot establish that the objects remain editable.

For a failed or partial journey, report the command, browser, observed result and evidence path. Identify simulated clipboard, picker and device interactions.

## Cleanup

Check the traces after the browser closes. Use disposable profiles for draft recovery. Leave unrelated browsers and development servers running.
