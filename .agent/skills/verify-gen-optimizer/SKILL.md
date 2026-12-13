---
name: verify-gen-optimizer
description: Verify the GenOptimizer JavaScript framework in Node and Chrome after changes to scene input, component lifecycle, state scheduling, function Hooks, JSX templates, refs or keyed DOM lists. Check real keyboard focus and layer order in InkTack.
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

## Strict TSX

After `npm ci`, run the [consumer fixture](consumer.tsx) from the repository root with an existing TypeScript 5.9 compiler. Set `TSC` to its executable path if `tsc` is outside your PATH. This independent check uses the public package exports and needs no Chrome or editor build.

```sh
mkdir -p .cache/no-types
"${TSC:-tsc}" --strict --noEmit --target ES2022 --module ESNext --moduleResolution bundler \
    --jsx react-jsx --jsxImportSource @inktack/gen-optimizer --typeRoots .cache/no-types \
    .agent/skills/verify-gen-optimizer/consumer.tsx
```

Expect exit code 0 and no diagnostics. Keep the type roots directory empty to exclude ambient declarations from unrelated packages. Each `@ts-expect-error` also checks that invalid usage still fails.

## React comparison

The optional [comparison](compare.cjs) uses the production UMD builds of React and React DOM 18.3.1. Point the last argument at an existing `node_modules` directory with those versions. To use a separate installation, run the following from the project root.

```sh
npm install --prefix .cache/react --no-save --no-package-lock --ignore-scripts --no-audit --no-fund react@18.3.1 react-dom@18.3.1
.agent/skills/verify-gen-optimizer/check react .cache/react/node_modules
```

Check for 13 matches and exit code 0. Chrome loads both renderers locally. The same class tree exercises object and functional updates, fresh props, null and equal patches, skip, force, callbacks scheduling work, removal, sibling commits, the updater receiver and a skipped parent. A mismatch fails on the first different ordered trace. Inspect the state and DOM at the relevant phase, even if the final text matches.

The [Hooks comparison](compare-hooks.cjs) runs 10 Hook and 5 DOM subtests under one parent test. Require zero failures and skips. It checks state replacement, two-argument reducers, equality, refs, memoization, layout and passive effects, effect-driven updates and keyed remounts. DOM cases cover fragment ranges, key and type changes, controlled fields, event replacement and SVG styles. Count only the 28 named comparisons across both probes. The parent test adds no comparison. Also run `node --test test/gen_commit.test.cjs test/gen_hooks.test.cjs test/examples.test.cjs` on the built editor for multi-node output, retries and gallery observer cleanup. The React comparison covers only its named cases.

## Evidence

For a full proof, read `run.log` in the printed `.cache/verify/gen-optimizer-*` directory. Require matching doctor fingerprints, passing tests with no skips and `Exit 0`. Inspect `trace.zip` for the actual actions and the `before`, `moved` and `restored` screenshots and ARIA snapshots for their effects. The rectangle keeps its button and keyboard focus during the move. After reload its row still precedes the ellipse.

Exercise library contracts through public methods and editor behavior through visible controls. Keep network routes local. Report the exact entry point, unmet preconditions and partial evidence for any failure.

## Cleanup

The harness closes its pages and browsers on success or failure. Leave unrelated processes alone. Keep the evidence directory and check `unzip -t "$output/trace.zip"` after exit, setting `output` to the printed path.

## Performance comparison

Build both revisions in separate directories. Each needs its own production `dist/` and `packages/gen-optimizer/`. From the candidate root, point `before` at the baseline directory and run both checks with the same Chrome, without other builds or tests running.

```sh
node .agent/skills/verify-gen-optimizer/performance.cjs "$before" .
node test-support/canvas_benchmark.cjs "$before/dist" dist
```

The first script alternates fresh browser contexts and discards a warmup. Group its nine samples by path and report medians with ranges. `ready` ends when the welcome view is present and the editor reports `aria-busy=false`. Resources come from disk via Playwright. `bytes` sums gzip sizes of the JavaScript files loaded at startup. For the standalone runtime, `reused` and `rebuilt` measure milliseconds per counter change with the same 250 rows. Only the former keeps the original JSX list object.

The second script replays seven batches of 60 moves per case after warmup. For each metric the baseline prints first. `commands` measures work through the frame callback. `times` adds a synchronous pixel readback. Neither measures monitor refresh rate. Require a new matching full-canvas hash at the end of every batch. Pen cases start with the indicated point count and continue the stroke. Run with `PROFILE=1` separately to investigate hot paths.
