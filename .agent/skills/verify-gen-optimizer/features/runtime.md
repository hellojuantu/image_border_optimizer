# Scene input

The [runtime test](../../../../test/gen_runtime.test.cjs) installs the scene on a [blank fixture](../../../../test-support/runtime.cjs). Click at (50, 40) inside the canvas, press K, choose **Stop** and repeat. The output must stay at `50,40 down up unmounted` after Stop.

## Pointer input, density and pending restoration

```sh
node --test test/gen_runtime.test.cjs
```

## Embedded focus and destruction during a frame

```sh
node --test test/gen_embedding.test.cjs test/gen_engine_lifecycle.test.cjs
```

## Browser exit and return

```sh
node --test test/teardown.test.cjs .agent/skills/verify-gen-optimizer/restore.test.cjs
```

The teardown tests dispatch pagehide events. The [Back test](../restore.test.cjs) lets Chrome use its back-forward cache. Draw a rectangle, navigate away and go back. Check that `pageshow.persisted` is true, Undo clears the board and Redo restores it. Nudge right once and reload. The saved x coordinate should increase by exactly one. If Chrome reloads instead of restoring, inspect the reported cache rejection reasons.
