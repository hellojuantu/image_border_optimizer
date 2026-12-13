---
name: verify-gen-optimizer
description: Verify GenOptimizer in Node and Chrome after changes to scene input, components, Hooks, context, portals, error boundaries, JSX, refs or keyed DOM lists. Compare behavior with React DOM and check keyboard focus and layer order in InkTack.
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

Require exit code 0, 13 `Match` lines from [class updates](compare.cjs), and 22 passing subtests from [Hooks, composition and DOM updates](compare-hooks.cjs). Count 35 comparisons. Node also counts the parent test in its summary. Reject runs with skips or failures. Inspect the first difference in each ordered trace, even when the final text matches.

| Group | Cases | Observations |
| --- | ---: | --- |
| Class updates | 13 | State patches, incoming props, skipped and forced updates, callbacks, removal, sibling order and the updater receiver |
| Hooks | 10 | State replacement, reducers, equality, refs, memoization, effects, cleanup and keyed remounts |
| Composition | 7 | Context through memoized components, pure class updates, portal targets, field IDs, imperative handles, store subscriptions and error boundaries |
| DOM | 5 | Fragment ranges, key and type changes, controlled fields, event replacement and SVG styles |

The ID probe compares label associations and identity across moves and remounts. Each renderer chooses its own ID format. The handle probe passes an ordinary `handleRef` prop so both renderers receive the same ref. The error boundary probe checks the fallback DOM during `componentDidCatch` and recovery after a key change.

Also run `node --test test/gen_commit.test.cjs test/gen_hooks.test.cjs test/examples.test.cjs` on the built editor for multi-node output, retries and gallery observer cleanup. The React comparison covers only its named cases.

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
