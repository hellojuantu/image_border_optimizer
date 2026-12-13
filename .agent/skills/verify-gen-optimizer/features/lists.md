# Keyed lists

Run the [recorded keyboard journey](../SKILL.md#drive). Use the standalone cases below to isolate a rendering failure.

## Key reuse and move counts

```sh
node --test test/gen_runtime.test.cjs test/gen_commit.test.cjs
```

## Layer and canvas integration

```sh
node --test test/gen_view.test.cjs test/keyed_layers.test.cjs
```

Use a fresh desktop profile for keyboard checks. For pointer reordering, use the row grip. On touch screens start with **Canvases and layers**.
