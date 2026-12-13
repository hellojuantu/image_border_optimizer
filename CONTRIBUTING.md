# Contributing to InkTack

## Report a bug

[Open an issue](https://github.com/hellojuantu/InkTack/issues/new) with the browser, device, steps, expected result and what happened. If an [example](https://inktack.com/?examples) reproduces it, link the example and describe your edits. The link opens the original scene. Your draft stays in your browser.

## Change the editor

1. [Run InkTack locally](README.md#run-locally) and start a branch from `dev`.
2. For a bug fix, add a regression test that fails before the fix. Use a small synthetic image or board if a fixture is needed.
3. Run `npm test`. It checks style, builds the site and runs the Node and Chrome tests.
4. Open a pull request against `dev`. Include the behavior change, how you tested it and screenshots for visible changes.

## Check your change

| Area | Where to start | Check after building |
| --- | --- | --- |
| Drawing, imports and exports | [Editor verification](.agent/skills/verify-inktack/SKILL.md) | `.agent/skills/verify-inktack/check.cjs proof` |
| Components and rendering | [GenOptimizer](doc/gen_optimizer.md) | `.agent/skills/verify-gen-optimizer/check proof` |
| Layout and input | [Editor UI](.agent/skills/editor-ui/SKILL.md) | `node --test test/mobile.test.cjs test/welcome_layout.test.cjs` |

The proof commands write screenshots and logs to `.cache/verify/`. For changes to the editor UI, check both themes and a phone-sized viewport.
