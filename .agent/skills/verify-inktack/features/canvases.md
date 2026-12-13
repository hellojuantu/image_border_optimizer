# Canvases

Each canvas has an independent view. Boards expand around all layers, including imported images.

## Sub-features

- `welcome` offers image import, board recovery and the editable example on an empty board.
- `paper` changes the board background and toggles grid dots.
- `manage` creates, switches, reorders, renames and deletes canvases.
- `view` pans, zooms and fits the drawing.
- `minimap` navigates a large drawing from a desktop overview.
- `touch` exposes tools, panels and gestures on phones.
- `draft` restores local work after a reload.
- `board` transfers editable workspaces between profiles.

## How to get to it (user POV)

On a fresh board, choose **Open images** for image files or **Open board** for a saved `.board` file. **Browse examples** opens the gallery. Choose **Release flow** to open `?demo=release` in the same tab. Each example has a separate draft. Reopening a demo with a single empty canvas restores its original drawing. Partial edits and additional canvases survive reloads. Use **My board** to return to the main draft. On desktop the guide hides both side panels when there is only one canvas. With multiple canvases, the list stays visible. Opening the menu, cancelling a file chooser, pressing Escape or tapping blank space keeps the guide visible. Drawing tools hide it until you return to Select on an empty board. Choose **Show panels** to reveal the canvas list. **Focus mode** returns in place of **Show panels**.

Choose **Main menu → New canvas**. Click a canvas name to switch or drag its grip to reorder it. Double-click the name or focus it and press F2 or Enter to rename it. **Delete canvas** keeps at least one canvas open.

On a whiteboard, open **Main menu** for **Background** and **Grid**. Paper color is part of the saved drawing. Grid dots are a viewing aid. Both controls remain available with images selected.

Hold Space and drag or use **Hand** to pan. On desktop, click the zoom percentage to open five commands. Hold Cmd on macOS or Ctrl on other platforms and press + or − to zoom in or out. Use Shift+1 for **Zoom to fit**, Shift+2 for **Zoom to selection** and Shift+0 for **Reset zoom**.

Open **Minimap** beside the zoom percentage. Drag the viewport rectangle to pan or click outside it in the overview to recenter. Phones keep the editable percentage and zoom controls inline and use two fingers for pan and zoom. Tap **More tools** or **Canvases and layers** to open those panels. Choose a drawing tool, select a layer or open an image to reveal **Properties**.

If a different tab has edited this draft, save local changes to a file before reloading. Choose **Main menu → Save board** (Ctrl+S) to download all canvases in one `.board` file. Use **Open board** (Ctrl+O) or drop a single board file to reopen it. Opening replaces the untouched starter canvas. Otherwise it appends the imported canvases and selects the saved active canvas.

## Driving it with Playwright

Start in a fresh profile. Wait for the canvas to become usable and the first `.image-block` to attach. Use `showPanels(page)` from [the browser harness](../../../../test-support/editor.cjs) to expose the compact list on a fresh desktop board. The reorder grip appears with two or more canvases.

- **Getting started.** Run `node --test test/welcome.test.cjs test/welcome_layout.test.cjs`. Check for overlap with the list, Zoom and drawing tools at narrow and short sizes. Scope the two file buttons to `[aria-label="Getting started"]` and check the file choosers accept images and boards respectively. Verify that the first stroke lands where the hints were, and that inserting an image or pasting text clears them. Reload an empty draft, create a blank canvas and delete the last layer. Each should show the guide again. Check a restored drawing and the example for stray hints.
- **Cancellation and demos.** Run `node --test test/welcome.test.cjs test/examples.test.cjs`. Press Escape during the first rectangle or text drag, then release. Check that the guide returns without recording an edit. Clear Release flow, undo, redo and reload. All eight layers should return after reload. Check that the regular board is unchanged.
- **Panels.** Run `.agent/skills/verify-inktack/check.cjs proof`. Check **Show panels** reveals the current canvas name and row actions. **Undo** stays disabled and the empty inspector stays hidden. The welcome tests create a second blank canvas. Both names should stay reachable.
- **Paper.** Run `node --test test/choice.test.cjs test/board.test.cjs`. Open **Main menu → Background**, enter `#004265` in **Hex color** and press Enter. Check the saved color in the PNG after reload. Use `setGrid(page, 'Dots')` with the menu closed. Dots should survive reload and stay out of the PNG.
- **Manage.** Run `node --test --test-name-pattern='a resized image layer|survive renaming|renaming preserves|properties align|switching tools|reload restores' test/editor.test.cjs`. Resize an image layer, switch canvases and delete a neighbor. Check the dimensions and layers survive. Run `node --test test/keyed_layers.test.cjs` for drag reordering and reload. F2 selects the base name. Delete opens on Cancel and Escape preserves the canvas.
- **View and drafts.** Run `node --test test/board.test.cjs test/edges.test.cjs test/viewport.test.cjs`. Draw past the inspector and select the exposed part. Check hits and PNG bounds after pan, zoom, focus mode and reload. Narrow a fitted example from 1440 to 701 pixels and compare the result with Shift+1. A manually chosen zoom should survive resizing. Verify the example at `?demo=release` saves separately. Use a disposable profile to check that pre-release drafts reset once and new drawings survive reload.
- **Concurrent tabs.** Run `node --test test/draft_tabs.test.cjs`. Open two tabs in one isolated context. Zooming in the second must leave a newer drawing intact. On a conflicting edit, check for one persistent autosave warning with a working Save board button. Undo and redo locally, then **Save board** before reloading. Open the file in a fresh context to verify the second drawing. Reloading the original context should restore the first.
- **Zoom.** Run `node --test test/zoom_menu.test.cjs test/focus.test.cjs`. Check Escape and subsequent keyboard focus in both themes. Open `[data-zoom-menu]` on desktop. Check for two zoom steps above the divider and three framing commands below it. Compare all five actions with their shortcuts. Check the percentage, framing and selection after each action. Zoom out to 1% and try both buttons and Ctrl-wheel. Verify that zoom can increase to 2% and return to 1%.
- **Minimap.** Run `node --test test/minimap.test.cjs`. Check that **Canvas overview** starts closed and opens above Zoom. With **Main menu** open, Escape closes the menu first. Drag the outlined viewport rectangle to pan and click distant artwork in the overview to recenter. Switch canvases and confirm the overview follows the active drawing. Navigation should leave undo history and PNG output intact.
- **Touch.** Run `node --test test/mobile.test.cjs test/touch.test.cjs`. At 390 × 844 draw an ellipse, change its color and find its layer. The first tap outside a panel closes it without drawing. Pinch during a drag to cancel the move. Rotate and check the drawing stays centered. A touch during stylus input should leave the stroke intact.
- **Board files.** Run `node --test test/board_file.test.cjs`. Save a locked diagram and an image layer, open in a fresh profile and compare both PNGs. Unlock and move a node to check its connector follows. Append to an existing workspace and undo once. A malformed board or unreadable embedded image must leave the drawing and history intact.

## Gotchas

Draft recovery requires IndexedDB in the same profile and origin. Test the legacy reset only in a disposable profile. Use **Properties → Transform** to edit image layer dimensions on phones. The minimap is hidden in the mobile layout and in windows shorter than 500 pixels. Zoom leaves output dimensions unchanged.
