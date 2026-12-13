---
name: verify-gen-optimizer
description: Verify the GenOptimizer JavaScript framework in Node and Chrome after changes to scene input, component lifecycle, state scheduling, JSX templates, refs or keyed DOM lists. Check real keyboard focus and layer order in InkTack.
---

# Verify GenOptimizer

## Launch

Run from the repository root with Node.js 22.13+ and Chrome. On a clean checkout, run `npm ci` and `npm run build`. Reuse a finished build until the source changes. Concurrent readers can share it. Build in separate checkouts because webpack replaces `dist/`.

```sh
skill=.agent/skills/verify-gen-optimizer
"$skill/check" doctor
```

Each browser test opens a disposable page. Playwright serves the public ESM entry and its relative imports at `https://runtime.test/` and the editor bundle at `https://editor.test/`. Both origins are local to the harness. No server, account, seed data or API key is needed.

## Doctor

Require the Node version, `GenComponent GenList GenScene GenOptimizer` and `Ready https://editor.test/` with matching build fingerprints for light and dark sessions. The shared [editor doctor](../verify-inktack/SKILL.md) checks the canvas, canvas list entry and Rectangle button without drawing. The welcome guide initially hides the list. Set `BROWSER_CHANNEL` for another installed Chromium channel.

## Drive

```sh
"$skill/check" proof
```

Use the [feature map](features/README.md) for targeted checks. The proof runs the standalone APIs, JSX compiler, gallery, inspector, menu and keyed layer tests, then records a keyboard journey in the editor. Use the editor skill for product checks such as PNG export.

To repeat only the recorded journey in a fresh directory, run the helper directly.

```sh
mkdir -p .cache/verify
output=$(mktemp -d .cache/verify/focus-XXXXXXXX)
"$skill/focus.cjs" "$output"
```

## Evidence

For a full proof, read `run.log` in the printed `.cache/verify/gen-optimizer-*` directory. Require matching doctor fingerprints, passing tests with no skips and `Exit 0`. Inspect `trace.zip` for the actual actions and the `before`, `moved` and `restored` screenshots and ARIA snapshots for their effects. The rectangle keeps its button and keyboard focus during the move. After reload its row still precedes the ellipse.

Exercise library contracts through public methods and editor behavior through visible controls. Keep network routes local. Report the exact entry point, unmet preconditions and partial evidence for any failure.

## Cleanup

The harness closes its pages and browsers on success or failure. Leave unrelated processes alone. Keep the evidence directory and check `unzip -t "$output/trace.zip"` after exit, setting `output` to the printed path.
