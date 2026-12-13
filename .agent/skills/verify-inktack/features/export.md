# Export

Use the [editor proof](../SKILL.md#drive) to inspect downloaded PNGs. To exercise a different output path, change **Settings → Export mode**, save and choose **Export all**.

## Rotated bounds and inactive canvases

```sh
node --test test/rotated_hits.test.cjs test/rotation.test.cjs test/commit.test.cjs
```

## ZIP, folders, clipboard and failure recovery

```sh
node --test test/editor.test.cjs
```

The browser suite substitutes picker and clipboard responses. For a native run, use an empty temporary folder. Check files on disk before reporting a successful write. Use [Save board](canvases.md) when objects must remain editable.
