# Scene input and drawing

## Sub-features

Pointer coordinates, keyboard actions, deferred scene restoration, high-density drawing, frame scheduling and component cleanup.

## How to get to it

The [standalone consumer](../../../../test/gen_runtime.test.cjs) imports `GenOptimizer`, `GenScene` and `GenComponent` from the local [package entry](../../../../packages/gen-optimizer/index.js). The [browser fixture](../../../../test-support/runtime.cjs) supplies a 240 × 140 canvas, **Stop** and an output field. Create the engine with the canvas, register a pointer listener and the `k` action, then call `engine.runWithScene(scene)`.

## Driving it

```sh
node --test test/gen_runtime.test.cjs
```

1. Click (50, 40) relative to the canvas, press K and choose **Stop**. Repeat the click and keypress. Expect exactly `50,40 down up unmounted` and no message container before or after stopping.
2. In a fresh scene, hold the promise returned by `scene.restore`. Request a draw, change the pixel ratio from 1 to 2 and call `applyResolution()`. Press K, click the canvas and wait one animation frame. Output stays empty.
3. Choose **Stop** in this case to resolve the promise. After startup, request two draws in the same turn. Expect `resize update draw2 update draw2 frame`. The first draw runs during startup and the two requests share one later frame.
4. At ratio 2, call `updateCanvasHW(100, 100)` and fill a 10 × 10 square at the origin on the first draw. Pixel (19, 19) must have alpha 255.
5. Call `engine.destroy()` while restoration is pending, then resolve it and wait one frame. Expect only `unmount`. In a running scene, queue a frame and make the first component throw `failed cleanup` on unmount. The error reaches the caller, the sibling signal aborts, a document `ping` does nothing and the scene, frame and input registrations are cleared. A second destroy succeeds.

## Gotchas

To check mouse release ordering, release pointer capture during a drag. If the next input is mouse-up, Chrome can deliver capture loss immediately before it. Expect one `up` action with `pointerup`. If the next input is another move with the button held, expect one cancellation with `lostpointercapture`. If an earlier window listener blocks `pointerup` and Chrome still delivers a left-button `mouseup`, that event finishes the mouse drag once.

The pending restore case uses window shortcuts so a keypress before canvas focus tests readiness. The default engine listens on the canvas. See [embedding](embedding.md) for focus changes and destruction during a frame. The same suite also exercises [keyed lists](lists.md).
