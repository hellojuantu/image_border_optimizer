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
check=.agents/skills/verify-inktack/check.cjs
"$check" doctor
```

Readers can share a finished build. Use separate checkouts for simultaneous builds because webpack replaces `dist/`. Playwright routes `https://editor.test/` to the local bundle and blocks external requests. Some phone checks use the built file directly.

## Doctor

Run the doctor before driving and after a failure. Check the light and dark sessions print the same fingerprint as the proof. Start with a fresh disposable profile if the page stops responding.

## Drive

Pick a journey from the [feature map](features/README.md). Run its commands from the repository root. Use the [import](features/import.md), [export](features/export.md), [gallery](features/examples.md) or [search](features/find.md) recipe to collect a trace.

```sh
"$check" map
"$check" list
"$check" run import history
"$check" --help
```

Use `list` to see the suites in each group. Register new editor suites in [suites.cjs](suites.cjs) and include their `node --test` command on each relevant feature page. Run `map` to check the links and paths. The [CLI tests](drive.test.cjs) run `map` and `list` during `npm test` so an unregistered suite fails the test run.

Use a fresh drive to reopen a downloaded file with `upload 'Open board' PATH`. Use `reload` to keep completed edits and interrupt a held drag. Start the next drag with `down X Y`. For touch and simulated keyboards, run the mobile group. Use synthetic data.

### Fast mouse drags

Use [the three-object drag](features/selection.md#check-selection-at-mouse-release) for a trace. Compare `move X Y up X Y` with `up X Y` alone to isolate a release without a final move. Use CSS pixels relative to the viewport.

### README screenshots

After changing the editor UI or release example, run `npm run check:screenshots`. The `layout` and `gallery` groups also compare both README images with the local build. Follow the [update steps](../editor-ui/SKILL.md#readme-screenshots) for intentional changes.

## Proof

```sh
"$check" proof
```

Run `npm test` for [all project suites](../../../CONTRIBUTING.md#check-your-change), including the hidden skill directories. The [GenOptimizer proof](../verify-gen-optimizer/SKILL.md) checks framework behavior and editor integration separately.

## Evidence

Keep the printed directory even on failure. After Chrome closes, inspect each trace.zip, the downloaded files and matching screenshots and accessibility snapshots. Reopen saved boards in a fresh profile to check editability. Report the command, browser, failing action and evidence path for any partial run. Identify simulated clipboard, picker and device interactions. Leave unrelated browsers and servers running.
