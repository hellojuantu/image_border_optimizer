# Export

Use the [editor proof](../SKILL.md#drive) to inspect downloaded PNGs. With two canvases, try **Export → All** in both formats. Change **Settings → Export mode** to check folder output.

## Selection and canvas previews

The proof pans away from **Release flow**, finds **Publish** and saves that selection at 2×. Compare `selection-preview.png` with `selection.png`. The check samples the transparent margin, stroke and fill in the downloaded file.

```sh
node --test test/export_image.test.cjs test/find.test.cjs
node --test test/export_svg*.test.cjs
```

Open `selection.svg` on its own. The 230 × 124 selection should contain one rectangle and a selectable Publish label. The proof compares its source with the preview and checks both themes. The SVG tests also decode the downloaded files and check cropped image pixels, pen strokes, arrow labels and multiline text.

## Rotated bounds and inactive canvases

```sh
node --test test/rotated_hits.test.cjs test/rotation.test.cjs test/commit.test.cjs
```

## ZIP, folders, clipboard and failure recovery

```sh
node --test test/editor.test.cjs test/export_batch.test.cjs
```

The browser suite substitutes picker and clipboard responses. For a native run, use an empty temporary folder. Check files on disk before reporting a successful write. Use [Save board](canvases.md) when objects must remain editable.
