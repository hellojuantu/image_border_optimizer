# Scene input

Use [the standalone page](../../../../test-support/runtime.cjs) for canvas-relative input. Click inside the canvas, press K, choose **Stop** and repeat. Use the editor for browser navigation and draft recovery.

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
node --test test/teardown.test.cjs
```

Distinguish a cached page from a final exit. Check for page errors during cleanup even if the final drawing looks correct.
