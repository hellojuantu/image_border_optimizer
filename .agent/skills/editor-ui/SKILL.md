---
name: editor-ui
description: Review whiteboard controls, canvas interactions, responsive panels and dialogs after UI or component changes in Image Border Optimizer.
---

# Review the editor

Start with the [verification skill](../verify-image-border-optimizer/SKILL.md). Use a fresh browser profile and the production build. Compare a blank board, the editable example at `?demo=release` and a real imported image.

## Getting started

On an empty board, including a restored blank draft, check that **Open images**, **Open board** and **Try the example** are reachable on desktop and phone. The example should open in the same tab.

- Check a single blank desktop canvas. Both side panels should stay hidden until **Show panels**, Escape or drawing dismisses the guide. The button then returns to **Focus mode**. With multiple canvases, the left list stays visible.
- Select **Pen** and start a stroke where a welcome button used to be. Verify the entire stroke appears and reload to check that the drawing returns without hints. Run `node --test test/welcome.test.cjs`.

## Desktop

- Check the workspace at 1440×824 and 701×760. Measure the menu, toolbar and export controls. They must share a center line and height. Align Zoom with the left menu gutter and History. Drag a rectangle across the former sidebar boundary and select its far edge below the inspector. Verify that the toolbar and layer list use matching icons.
- Open the zoom percentage menu. Compare **Fit**, **Zoom to selection** and **Reset zoom** with Shift+1, Shift+2 and Shift+0. Check keyboard focus on close. Run `node --test test/zoom_menu.test.cjs`.
- Open **Minimap** next to the zoom percentage. Verify the overview sits above Zoom and marks the viewport in blue. Drag it, recenter by clicking elsewhere in the overview, then close with Escape. Switching boards should refresh the map. Run `node --test test/minimap.test.cjs`.
- Check the first property with keyboard focus, including the whole focus ring, aligned labels, long layer names and color values. Drag across the toolbar and sidebars. Labels should stay unselected. Text fields, editable canvas text and error details should allow selection.
- In the example, change the selected rectangle’s stroke color. Click the board and reselect the rectangle to confirm the value. Cancel a second change with Escape. Move a labeled shape and check its arrows, labels and thumbnail. Zoom and pan before exporting.
- Marquee text and a shape, check mixed styles and group them. Drag a corner to scale both. Check that the text size follows the group and that one undo restores it. Check alignment, layer order and lock state against the selection. Cancel an eraser sweep and a connector drag with Escape. The original drawing should remain intact.
- Verify the GitHub link appears only in **Main menu** on every layout. Check the destination without opening a tab. Use keyboard navigation in **Main menu** and **Settings**. Scroll a short dialog with its list open. Rename a canvas, then request deletion from the bottom of the list. Check wrapping, initial focus on **Cancel**, Escape and focus return.

## Touch

Use touch emulation at 320×568 and 390×844, then rotate to landscape. Check both the initial load and the transition between layouts.

- Check the inline zoom controls on phones. The minimap stays hidden on phones and in short windows. Open panels explicitly with **Canvases and layers** and **Properties**.
- Open **More tools**, draw an ellipse and change its color in **Properties**. Open **Canvases and layers** and use **Layer actions** to duplicate, lock and unlock a layer. Check that long names leave the controls reachable.
- With **Pen** or **Text** active, tap outside an open panel. The first tap must dismiss it without adding ink or opening a text field. The next tap should edit normally.
- Pinch to zoom and pan with two fingers. Check for stray strokes and verify the drawing stays centered after rotation. Exercise **Undo**, **Redo**, **Fit** and **Focus mode**. Scroll **Main menu** to the GitHub link in landscape.

## Files and evidence

Compare **Open images**, a framed drop on **Canvases** and an image dropped onto the board as a layer. Check image dimensions in **Properties** on phones and in the footer on desktop. Export a PNG and inspect it for stray handles, grid dots or editor shadows. Save a `.board` file and open it in a fresh profile. Check that layers and labels remain editable.

Run the relevant tests in `test/mobile.test.cjs`, `test/touch.test.cjs`, `test/edges.test.cjs` and `test/board_file.test.cjs`. Capture the failing and corrected views at matching sizes. Refresh the README screenshot from the live example when its visible controls or drawing change.
