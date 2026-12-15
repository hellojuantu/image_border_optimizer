---
name: verify-inktack
description: Reproduce InkTack editor issues in Chrome, run checks by feature and collect traces, accessibility snapshots and downloads.
---

# Verify InkTack

## Launch

Use Node.js 22.13 or newer and Chrome. Set `BROWSER_CHANNEL` for another installed Chromium channel. From the repository root, install once per checkout and rebuild after source changes.

```sh
npm ci
npm run build
check=.agent/skills/verify-inktack/check.cjs
"$check" doctor
```

Readers can share a finished build. Use separate checkouts for simultaneous builds because webpack replaces `dist/`. Playwright routes `https://editor.test/` to the local bundle and blocks external requests. Some phone checks use the built file directly.

## Doctor

Run the doctor before driving and after a failure. Check the light and dark sessions print the same fingerprint as the proof. Start with a fresh disposable profile if the page stops responding.

## Drive

Find the user action in the [feature map](features/README.md). Use `map` for guide paths and commands as JSON, `list` for test groups and `run` for one or more groups. Shared suites run once.

When adding a suite, register it in [suites.cjs](suites.cjs) and include it in a feature page's `node --test` command. Both `map` and `proof` check the index, local links and focused test paths. Use `map` to check them without opening Chrome.

```sh
"$check" map
"$check" list
"$check" run import history
"$check" drive press r drag 350 200 500 300 press Control+Shift+e expect dialog 'Export image' snapshot download 'Save PNG'
"$check" drive upload 'Open images' test/fixtures/tile.png within group 'Canvas objects' expect button tile.png root click 'Main menu' download 'Save board'
"$check" --help
```

The first drive downloads a 190 × 140 PNG. The second checks an imported layer and saves a board. Reopen that file in a new drive with `upload 'Open board' PATH`. Use `within group 'Canvas objects'` to distinguish a layer from a drawing tool with the same name. Return to the whole page with `root`.

Each drive starts with a blank 1600 × 960 editor in light mode. Use `resize` for layout checks and `reload` to test persistence in that profile. Use the mobile group for touch and simulated keyboard checks. Each drive keeps the arguments, screenshots, accessibility tree, downloads and trace under the printed evidence path. Use synthetic data.

Use `activate` to follow gallery links or choose menu items. Use `fill` to replace a field and `see` to wait for a result. The first command exports **Publish** alone. The second creates a label, duplicates it through the context menu and checks both copies are searchable.

```sh
"$check" drive activate link 'Browse examples' activate link 'Release flow' expect button Prototype press Control+f fill searchbox 'Find on canvas' Publish see '1 of 1' press Control+Shift+e click SVG download 'Save SVG'
"$check" drive double 450 300 type Review press Escape context 450 300 activate menuitem Duplicate press Control+f type Review see '1 of 2'
```

### Fast mouse drags

Use `down`, `move` and `up` with viewport coordinates in CSS pixels. Each action sends one Chrome mouse event. Put `snapshot` before `up` to compare the held preview with the final frame. Skip `move` to test a drag with no intermediate samples.

```sh
"$check" drive press r down 300 150 move 500 460 snapshot up 480 325 snapshot
```

The rectangle should keep its 200 × 310 preview. Repeat with `move 480 325` before release to shrink it to 180 × 175. See [selection](features/selection.md) for the three-object case.

## Proof

```sh
"$check" proof
```

Proof runs a light and dark editing journey, compares six PNGs and one SVG byte for byte across themes, then runs every mapped editor suite and the [layout checks](../editor-ui/SKILL.md). The suite registry rejects unassigned editor tests. Add new suites to [suites.cjs](suites.cjs) and record their user journey in the map. Framework and lint tests run separately with the [GenOptimizer proof](../verify-gen-optimizer/SKILL.md).

## Evidence

Keep the printed directory even on failure. After Chrome closes, inspect each trace.zip, the downloaded files and matching screenshots and accessibility snapshots. Reopen saved boards in a fresh profile to check editability. Report the command, browser, failing action and evidence path for any partial run. Identify simulated clipboard, picker and device interactions. Leave unrelated browsers and servers running.
