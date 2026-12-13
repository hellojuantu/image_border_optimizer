# Import and framing

The entry point determines whether an image becomes a canvas background or a movable layer.

## Sub-features

- `open` creates unframed image canvases.
- `sidebar` adds framed backgrounds.
- `insert` places images on the current canvas.
- `paste` accepts image files, copied layers and plain text.

## How to get to it (user POV)

Choose **Getting started → Open images**, **Main menu → Open images** or **Main menu → Paste image** for new canvases with the original image dimensions. Drop images in the left sidebar to add borders, padding and shadows. Use **Show panels** to expose the drop target on an empty desktop board or **Canvases and layers** on a phone.

For a layer on the current canvas, choose **Insert image** (I) or paste with Ctrl+V to center the image. Drop an image over the drawing to place it at the pointer. With focus outside text fields, Ctrl+V also accepts copied objects and editable plain text.

## Driving it with Playwright

- **Choosers.** Run `node --test test/welcome.test.cjs test/file_menu.test.cjs`. Scope **Open images** to the guide or the open menu. Choose `test/fixtures/tile.png` and check its name in the active canvas row.
- **Open and drop.** Run `node --test --test-name-pattern='whole sidebar|bad drop|a canvas drop' test/editor.test.cjs`. Open the tile, then drop it on the sidebar. Compare original and framed PNG bounds. A canvas drop adds a layer visible in the exported pixels. A corrupt file leaves valid imports usable.
- **Menu paste.** Run `node --test --test-name-pattern='clipboard import' test/editor.test.cjs`. With an image and text on the clipboard, **Paste image** creates one image canvas.
- **Layer paste.** Run `node --test test/clipboard.test.cjs`. Insert and paste images and verify the canvas count stays fixed. Cut a grouped diagram, undo and paste it on a second canvas. Check labels and grouping survive. Plain text becomes an editable layer and text fields retain native paste.

## Gotchas

The suite supplies clipboard items and paste events at the browser boundary. Native permission prompts require separate checks. For editable workspace imports, see [Canvases](canvases.md).
