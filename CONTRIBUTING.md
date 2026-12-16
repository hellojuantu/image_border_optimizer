# Contributing to InkTack

## Report a bug

[Open an issue](https://github.com/hellojuantu/InkTack/issues/new) with the browser, device, steps, expected result and what happened. If an [example](https://inktack.com/?examples) reproduces it, link the example and describe your edits. The link opens the original scene. Your draft stays in your browser.

## Change the editor

1. [Run InkTack locally](README.md#run-locally) and start a branch from `dev`.
2. For a bug fix, add a regression test that fails before the fix. Use a small synthetic image or board if a fixture is needed.
3. Run `npm test`.
4. Open a pull request against `dev`. Include the behavior change, how you tested it and screenshots for visible changes.

## Check your change

`npm test` builds the editor and runs the suites in `test`, `test-support`, `lint` and `.agents/skills`. Node's default test discovery skips hidden directories.

Use [cartesian](test-support/cartesian.cjs) to register one named case per combination of independent inputs. For CommonJS tests, `npm run lint` enforces `inktack/test-matrix`. Register `node:test` cases directly inside `for (const ... of cartesian(...))` loops. The helper checks that each matrix has at least two dimensions and each dimension has at least two distinct values. Keep expected results with the inputs they describe. Keep consecutive steps such as drag, cancel and undo in one scenario. See [selection_click.test.cjs](test/selection_click.test.cjs) for zoom, modifiers, pointer distance and release sampling.

| Area | Where to start | Check after building |
| --- | --- | --- |
| Drawing, imports and exports | [Editor verification](.agents/skills/verify-inktack/SKILL.md) | `.agents/skills/verify-inktack/check.cjs proof` |
| Components and rendering | [GenOptimizer](doc/gen_optimizer.md) | `.agents/skills/verify-gen-optimizer/check proof` |
| Layout and input | [Editor UI](.agents/skills/editor-ui/SKILL.md) | `node --test test/mobile.test.cjs test/welcome_layout.test.cjs` |

The proof commands write screenshots and logs to `.cache/verify/`. For changes to the editor UI, check both themes and a phone-sized viewport. Run `npm run check:screenshots` to compare the README images with the built editor. [Refresh both images](.agents/skills/editor-ui/SKILL.md#readme-screenshots) when the design changes.

## Readability checks

Run `npm run lint` for ESLint and the [object contract checks](lint/contracts.mjs). Run `npm run lint:fix` to fix spacing and quotes, then review the diff. Run `node --test lint/*.test.cjs test/block_spacing.test.cjs` when changing the rules.

The [ESLint configuration](eslint.config.mjs) applies common checks to application code, tests and verification scripts. Keep simple choices on one line. Use a leading underscore for a required but unused positional parameter. Preserve the original error when wrapping it.

In `src` and `packages`, the project also checks the following.

- [Calls](lint/calls.mjs) keep arguments together or put one per line. A multiline trailing callback or options object may follow inline arguments. Name a calculation with four operations, or two calculations with three each. Calls within arithmetic count toward the limit.
- [Boolean arguments](lint/booleans.mjs) need names in calls with three or more arguments or multiple literal flags. Use `scene.listen(canvas, 'click', handler, {capture: true})`.
- [Declarations](lint/declarations.mjs) stand alone, except short coordinate pairs. [Imports](lint/imports.mjs) group packages before local modules. Keep stylesheet and side effect imports in execution order.
- The TypeScript compiler API checks JavaScript for undeclared fields on known records, repeated fallbacks and redundant guards. Dynamic writes and uncertain types limit what it can prove.

`npm run lint:review` lists local functions whose callers always negate the result. Review side effects before changing their meaning. These suggestions do not block tests.
