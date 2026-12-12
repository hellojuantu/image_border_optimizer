# Canvases

Each canvas has an independent view. Blank boards expand around the drawing. Imported backgrounds keep their own frame and dimensions.

## Sub-features

- `welcome` offers image import, board recovery and the editable example on an empty board.
- `manage` creates, switches, reorders, renames and deletes canvases.
- `view` pans, zooms and fits the drawing.
- `minimap` navigates a large drawing from a desktop overview.
- `touch` exposes tools, panels and gestures on phones.
- `draft` restores local work after a reload.
- `board` transfers editable workspaces between profiles.

## How to get to it (user POV)

On a fresh board, choose **Open images** for image files or **Open board** for a saved `.board` file. **Try the example** opens `?demo=release` in the same tab. On desktop the guide hides both side panels when there is only one canvas. With multiple canvases, the thumbnails remain available. Choose **Show panels**, press Escape, touch the blank canvas or pick a drawing tool to dismiss the guide. **Focus mode** returns in place of **Show panels**.

Choose **Main menu → New canvas**. Click a thumbnail to switch or drag its preview to reorder it. Double-click the name or focus it and press F2 or Enter to rename it. **Delete canvas** keeps at least one canvas open.

Hold Space and drag or use **Hand** to pan. On desktop, click the zoom percentage to enter a value, zoom in or out, fit the drawing, zoom to the selection or reset to 100%. Use Shift+1 for **Fit**, Shift+2 for **Zoom to selection** and Shift+0 for **Reset zoom**.

Open **Minimap** beside the zoom percentage. Drag the viewport rectangle to pan or click outside it in the overview to recenter. Phones keep zoom controls inline and use two fingers for pan and zoom. Tap **More tools**, **Properties** or **Canvases and layers** to open those panels.

Choose **Main menu → Save board** (Ctrl+S) to download all canvases in one `.board` file. Use **Open board** (Ctrl+O) or drop a single board file to reopen it. Opening replaces the untouched starter canvas. Otherwise it appends the imported canvases and selects the saved active canvas.

## Driving it with Playwright

Preconditions: Start in a fresh profile. Wait for the canvas to become usable and the thumbnail to attach. Use `showPanels(page)` from [the browser harness](../../../../test-support/editor.cjs) for a fresh desktop board when a journey needs the inspector or thumbnails immediately.

- **Getting started.** Run `node --test test/welcome.test.cjs`. Scope the two file buttons to `[aria-label="Getting started"]` and check the file choosers accept images and boards respectively. Verify that the first stroke lands where the hints were, and that inserting an image or pasting text clears them. Reload an empty draft, create a blank canvas and delete the last layer. Each should show the guide again. Check a restored drawing and the example for stray hints.
- **Panels.** Run `.agent/skills/verify-image-border-optimizer/check.cjs proof`. Check the hidden thumbnail becomes visible after **Show panels** and **Undo** remains disabled. The welcome tests also create a second blank canvas. Both thumbnails should stay reachable while **Properties** is hidden.
- **Manage.** Run `node --test --test-name-pattern='a resized canvas|survive renaming|renaming preserves|properties align|switching tools|reload restores' test/editor.test.cjs`. Resize an imported background, switch canvases and delete a neighbor. Check the dimensions and layers survive. F2 selects the base name. Delete opens on Cancel and Escape preserves the canvas.
- **View and drafts.** Run `node --test test/board.test.cjs test/edges.test.cjs test/viewport.test.cjs`. Draw past the inspector and select the exposed part. Check hits and PNG bounds after pan, zoom, focus mode and reload. Verify the example at `?demo=release` saves separately. Upgrading the legacy workspace clears old drafts once and preserves new edits on subsequent reloads.
- **Zoom.** Run `node --test test/zoom_menu.test.cjs`. Open `[data-zoom-menu]` on desktop. Compare the Fit, selection and reset actions with their shortcuts. Check the percentage, framing and selection after each action.
- **Minimap.** Run `node --test test/minimap.test.cjs`. Check that **Canvas overview** starts closed and opens above Zoom. With **Main menu** open, Escape closes the menu first. Drag the blue viewport rectangle to pan and click distant artwork in the overview to recenter. Switch canvases and confirm the overview follows the active drawing. Navigation should leave undo history and PNG output intact.
- **Touch.** Run `node --test test/mobile.test.cjs test/touch.test.cjs`. At 390 × 844 draw an ellipse, change its color and find its layer. The first tap outside a panel closes it without drawing. Pinch during a drag to cancel the move. Rotate and check the drawing stays centered. A touch during stylus input should leave the stroke intact.
- **Board files.** Run `node --test test/board_file.test.cjs`. Save a locked diagram and framed image, open in a fresh profile and compare both PNGs. Unlock and move a node to check its connector follows. Append to an existing workspace and undo once. A malformed board or unreadable embedded image must leave the drawing and history intact.

## Gotchas

Draft recovery requires IndexedDB in the same profile and origin. Test the legacy reset only in a disposable profile. Only image backgrounds have canvas width and height controls. On phones these move into **Properties**. The minimap is hidden in the mobile layout and in windows shorter than 500 pixels. Zoom leaves output dimensions unchanged.
