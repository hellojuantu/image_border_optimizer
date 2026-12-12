# Canvases

Each canvas has an independent view. Blank boards expand around the drawing. Imported backgrounds keep their own frame and dimensions.

## Sub-features

- `welcome` offers image import, board recovery and the editable example on an empty board.
- `manage` creates, switches, reorders, renames and deletes canvases.
- `view` pans, zooms and fits the drawing.
- `touch` exposes tools, panels and gestures on phones.
- `draft` restores local work after a reload.
- `board` transfers editable workspaces between profiles.

## How to get to it (user POV)

On a fresh board, choose **Open images** for image files or **Open board** for a saved `.board` file. **Try the example** opens `?demo=release` in the same tab. Press Escape, touch the blank canvas or choose a drawing tool to dismiss the hints.

Choose **Main menu → New canvas**. Click a thumbnail to switch or drag its preview to reorder it. Double-click the name or focus it and press F2 or Enter to rename it. **Delete canvas** keeps at least one canvas open.

Hold Space and drag or use **Hand** to pan. Choose **Fit** to center the drawing. On a phone, open **More tools**, **Properties** or **Canvases and layers**. Use two fingers to zoom and pan.

Choose **Main menu → Save board** (Ctrl+S) to download all canvases in one `.board` file. Use **Open board** (Ctrl+O) or drop a single board file to reopen it. Opening replaces the untouched starter canvas. Otherwise it appends the imported canvases and selects the saved active canvas.

## Driving it with Playwright

- **Getting started.** Run `node --test test/welcome.test.cjs`. Scope the two file buttons to `[aria-label="Getting started"]` and check the file choosers accept images and boards respectively. Verify that the first stroke lands where the hints were, and that inserting an image or pasting text clears them. Reload an empty draft, create a blank canvas and delete the last layer. Each should show the guide again. Check a restored drawing and the example for stray hints.
- **Manage.** Run `node --test --test-name-pattern='a resized canvas|survive renaming|renaming preserves|properties align|switching tools|reload restores' test/editor.test.cjs`. Resize an imported background, switch canvases and delete a neighbor. Check the dimensions and layers survive. F2 selects the base name. Delete opens on Cancel and Escape preserves the canvas.
- **View and drafts.** Run `node --test test/board.test.cjs test/edges.test.cjs test/viewport.test.cjs`. Draw past the inspector and select the exposed part. Check hits and PNG bounds after pan, zoom, focus mode and reload. Verify the example at `?demo=release` saves separately. Upgrading the legacy workspace clears old drafts once and preserves new edits on subsequent reloads.
- **Touch.** Run `node --test test/mobile.test.cjs test/touch.test.cjs`. At 390 × 844 draw an ellipse, change its color and find its layer. The first tap outside a panel closes it without drawing. Pinch during a drag to cancel the move. Rotate and check the drawing stays centered. A touch during stylus input should leave the stroke intact.
- **Board files.** Run `node --test test/board_file.test.cjs`. Save a locked diagram and framed image, open in a fresh profile and compare both PNGs. Unlock and move a node to check its connector follows. Append to an existing workspace and undo once. A malformed board or unreadable embedded image must leave the drawing and history intact.

## Gotchas

Draft recovery requires IndexedDB in the same profile and origin. Test the legacy reset only in a disposable profile. Only image backgrounds have canvas width and height controls. On phones these move into **Properties**. Zoom leaves output dimensions unchanged.
