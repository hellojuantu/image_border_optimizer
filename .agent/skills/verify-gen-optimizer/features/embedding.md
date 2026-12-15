# Embedded canvases and engine lifetime

## Sub-features

Canvas focus, held keys, window shortcuts, host sizing, single-scene startup and cancellation during input or drawing.

## How to get to it

The [embedding consumer](../../../../test/gen_embedding.test.cjs) creates a separate `GenOptimizer` for each of two canvases. Canvas A has no `tabindex`, B starts at `-1`, and the host supplies a button and text input. Register `k` on each engine and start each scene with `runWithScene`. The [full-page editor](../../../../src/main.jsx) passes `window` as `keyboardTarget` and supplies its own wrapper.

## Driving it

```sh
node --test test/gen_embedding.test.cjs test/gen_engine_lifecycle.test.cjs .agent/skills/verify-gen-optimizer/pointer-release.test.cjs
node --test --test-name-pattern='destroy during blur|edits inside a shadow root' test/gen_batch.test.cjs test/gen_commit.test.cjs
```

1. Press K before focus. Expect silence. Tab to A, click B, then click A, pressing K after each move. Hold K on A, focus B and release. Press K on **Host**. The complete trace is `adown aup bdown bup adown aup adown aup`. Blur releases A once and B receives no stray keyup.
2. Click **Host** to destroy both engines. A loses its temporary tab stop and B retains `-1`. Clicking B and pressing K adds nothing.
3. With window shortcuts enabled, press K on **Host**, in the text input and on the canvas. Expect `down up down up` from the button and canvas. The canvas gains no `tabindex`.
4. Call `updateCanvasHW(50, 100)` on A and `updateCanvasHW(20, 30)` on wrapped B. Expect A to measure 100 × 50 CSS pixels and B's wrapper 30 × 20. The body keeps both inline dimensions unset. A detached canvas sized with (40, 60) has a 60 × 40 bitmap at ratio 1.
5. In the [lifecycle consumer](../../../../test/gen_engine_lifecycle.test.cjs), try a second scene during restoration and again after startup. Both reject with `Scene already started`. Only the first scene draws, once at startup and once on request. Starting after destruction rejects with `Engine destroyed`.
6. Call `requestDraw()` and throw during restore, then repeat during the first draw. Only the draw can queue a frame. Expect the original error, an aborted scene, no pending frame, no temporary tab stop and no response to `ping`. If unmount also throws, expect both errors in order, `restore` then `cleanup`. Registering either pointer or key input then throws `Engine destroyed`.
7. Queue another draw and destroy the engine inside `update` or `draw`. After two animation frames the traces must be `update` and `update draw` respectively. No sibling element runs after destruction. Destroy on canvas focus during pointerdown and check that `drawing` stays false.
8. Request two draws before the same animation frame. Mix `requestDraw({viewOnly: true})` and `requestDraw()` in both orders. Expect one `afterFrame` with `viewOnly` false. Two view changes alone report true, including immediately after an edit.

## Gotchas

`updateCanvasHW` takes height first. Use a pointer or programmatic focus for B because Tab skips it. Run each failure case with a fresh engine because failed startup destroys that instance.
