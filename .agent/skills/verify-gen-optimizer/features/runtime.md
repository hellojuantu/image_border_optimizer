# Standalone scene input

A standalone canvas receives pointer and key events after restoration and until the host destroys the scene.

## Sub-features

- `pointer` reports the clicked point.
- `key` delivers both key transitions.
- `destroy` detaches input and unmounts bound components.

## How to get to it (user POV)

Start a scene with `runWithScene`. On its test page, click the canvas, press K and choose **Stop**. Repeat the inputs.

## Driving it with Playwright

Preconditions: Chrome and the repository dependencies are installed. The harness serves a blank canvas and the framework source.

- **Send input.** Run `node --test test/gen_runtime.test.cjs`. A click at (50, 40) and a K press produce `50,40 down up`.
- **Embed.** Run `node --test test/gen_embedding.test.cjs`. Press K outside both canvases, then focus each in turn. Holding K while moving focus must send both transitions to the original canvas. Resizing must leave the host page alone unless a wrapper is supplied.
- **Restore.** The same suite holds restore open across a frame, input and a density change. Expect no callbacks until release, then one resize notification, an initial draw at 2× and one frame for two draw requests. Destroying the pending scene yields only an unmount.
- **Resize.** On the first draw after a 2× resize, a 10 × 10 logical square covers device pixel (19, 19).
- **Stop.** The same test clicks Stop and repeats both actions. The complete output stays `50,40 down up unmounted` and no editor message container appears at any point. A failing cleanup must still release sibling components and scheduled frames.
- **Leave the editor.** Run `node --test test/teardown.test.cjs`. A cached page stays editable. A final page exit releases paste and undo, and reopening restores the last text edit.

## Gotchas

The coordinates are relative to the standalone canvas. This journey uses no editor layout or zoom. A page error invalidates the result.
