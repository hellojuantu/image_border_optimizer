# Standalone scene input

A standalone canvas receives pointer and key events until the host destroys the scene.

## Sub-features

- `pointer` reports the clicked point.
- `key` delivers both key transitions.
- `destroy` detaches input and unmounts bound components.

## How to get to it (user POV)

Start a scene with `runWithScene`. On its test page, click the canvas, press K and choose **Stop**. Repeat the inputs.

## Driving it with Playwright

Preconditions: Chrome and the repository dependencies are installed. The harness serves a blank canvas and the framework source.

- **Send input.** Run `node --test test/gen_runtime.test.cjs`. A click at (50, 40) and a K press produce `50,40 down up`.
- **Stop.** The same test clicks Stop and repeats both actions. The complete output stays `50,40 down up unmounted` and the message container is gone.

- **Leave the editor.** Run `node --test test/teardown.test.cjs`. A cached page stays editable. A final page exit releases paste and undo, and reopening restores the last text edit.

## Gotchas

The coordinates are relative to the standalone canvas. This journey uses no editor layout or zoom. A page error invalidates the result.
