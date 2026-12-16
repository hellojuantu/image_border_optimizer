---
name: verify-gen-optimizer
description: Verify GenOptimizer components, Hooks, JSX, DOM updates, scene input and editor integration. Compare client behavior with React DOM.
---

# Verify GenOptimizer

## Launch

Use the [editor build and browser setup](../verify-inktack/SKILL.md#launch). The standalone journeys load local ESM files at `https://runtime.test/`. Editor journeys need the matching production build.

```sh
skill=.agents/skills/verify-gen-optimizer
"$skill/check" doctor
```

## Doctor

Run the doctor before driving and after failures. Compare the editor fingerprints with the proof log. A matching editor build alone does not identify the standalone source revision.

## Drive

Both `map` and `proof` check the feature index, local links and focused test paths. When adding a suite, include it in a feature page's `node --test` command. Run `map` from the repository root to inspect the commands as JSON without opening Chrome.

```sh
"$skill/check" map
"$skill/check" proof
```

Use the [feature map](features/README.md) for targeted runs. Proof runs every `*.test.cjs` in this skill, including [real browser history restoration](features/browser-history.md). It also covers mobile layer navigation and system theme changes. To record just the four keyboard cases, pass a new directory to the helper.

```sh
mkdir -p .cache/verify
output=$(mktemp -d .cache/verify/focus-XXXXXXXX)
"$skill/focus.cjs" "$output"
```

## Strict TSX

Run `"$skill/check" types` after installing dependencies. The check uses the pinned TypeScript compiler. Set `TSC` to test another compiler. The [consumer](consumer.tsx) checks package exports with Bundler and NodeNext. No browser or editor build is required.

## React comparison

Pass a directory containing the production React and React DOM 18.3.1 packages to `"$skill/check" react`. To install them outside the app dependencies, run these commands from the repository root.

```sh
npm install --prefix .cache/react --no-save --no-package-lock --ignore-scripts --no-audit --no-fund react@18.3.1 react-dom@18.3.1
"$skill/check" react .cache/react/node_modules
```

Report only the [named scenarios](../../../doc/gen_optimizer.md#react-comparison). Inspect the first difference in the ordered traces. An identical final screen can hide an early callback.

## Evidence

For proof runs, read `run.log` in the printed directory. Check for skipped cases, failures and the final exit status. The helper saves **Bring forward** with Shift+F10 directly in the output directory. The other recordings are in `up-ContextMenu`, `down-Shift+F10` and `down-ContextMenu`. For each case, compare the trace, screenshots and accessibility snapshots before the move, after the menu closes and after reload. Keep partial evidence and identify the first failing action.

## Cleanup

Keep the output directory. After exit, run `unzip -t` on each of the four archives in `"$output"/trace.zip` and `"$output"/*/trace.zip`. Leave unrelated processes running.

## Performance comparison

Build each revision separately. Use the same Chrome with no concurrent builds or suites. Set `before` to the baseline directory and run from the changed checkout.

```sh
node .agents/skills/verify-gen-optimizer/performance.cjs "$before" .
node test-support/canvas_benchmark.cjs "$before/dist" dist
```

Report medians and ranges separately for reused and rebuilt lists. Local startup excludes network latency. The canvas script prints the baseline first. Compare pixel hashes before interpreting timings. Separate frame commands from synchronous pixel readback. Neither measures monitor refresh rate. Run `PROFILE=1` separately. See the [measurement notes](../../../doc/performance.md).
