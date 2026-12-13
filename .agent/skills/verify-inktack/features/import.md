# Image layers and paste

Try the same file through **Getting started → Open images**, **Insert image** and a drop. For a sidebar drop, aim at an inactive row. For a canvas drop, choose a point away from the center so a placement error is visible.

## Image batches and drop targets

```sh
node --test test/image_entry.test.cjs test/welcome.test.cjs test/file_menu.test.cjs test/editor.test.cjs
```

## Editable objects and text

```sh
node --test test/clipboard.test.cjs
```

Use [the tile](../../../../test/fixtures/tile.png) or a synthetic image. The suite supplies clipboard items and paste events. Check native permissions separately. For workspace transfers, use [board files](canvases.md).
