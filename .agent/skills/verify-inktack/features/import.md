# Image layers and paste

Every image becomes a layer on the active canvas. Only **New canvas** or opening a board creates another canvas.

## Sub-features

- `open` shares one file picker between the welcome screen and toolbar.
- `sidebar` centers the batch on the active canvas, even over another canvas row.
- `insert` places a drop on the drawing at the pointer.
- `paste` accepts image files, copied layers and plain text.

## How to get to it (user POV)

Choose **Getting started → Open images** or **Insert image** (I or 9). Select multiple files. The last file sits on top and one undo removes the entire batch. Use **Main menu → Paste image** or paste directly on the board. Drop on the sidebar to center an image or on the board to position it. Double-click the layer to crop. Expand **Transform** for dimensions.

## Driving it with Playwright

- **Choosers.** Run `node --test test/image_entry.test.cjs test/welcome.test.cjs test/file_menu.test.cjs`. Choose `test/fixtures/tile.png`. Check its name in Layers and verify the active canvas keeps its name and paper.
- **Drop.** Run `node --test --test-name-pattern='empty sidebar|bad drop|a canvas drop' test/editor.test.cjs`. Check that a valid image still appears alongside a corrupt file. Verify independent styles and export pixels.
- **Menu paste.** Run `node --test --test-name-pattern='clipboard import' test/editor.test.cjs`. With an image and text on the clipboard, **Paste image** adds one image layer.
- **Layer paste.** Run `node --test test/clipboard.test.cjs`. Cut a grouped diagram, undo and paste it on a second canvas. Check labels and grouping survive. Plain text becomes an editable layer and text fields retain native paste.

## Gotchas

The suite supplies clipboard items and paste events at the browser boundary. Native permission prompts require separate checks. For editable workspace imports, see [Canvases](canvases.md).
