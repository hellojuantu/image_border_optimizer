---
name: editor-ui
description: Review whiteboard controls, rotation, themes, responsive panels and dialogs after UI or component changes in InkTack.
---

# Review the editor

Start with the [verification skill](../verify-inktack/SKILL.md). Use a fresh browser profile and the production build. Run `.agent/skills/verify-inktack/check.cjs proof` and compare matching screenshots in the printed `light/` and `dark/` folders. They cover a blank board, the editable example at `?demo=release` and a reimported PNG. Review them alongside the traces and downloaded images.

## Getting started

On an empty board, including a restored blank draft, check that **Open images**, **Open board** and **Browse examples** are reachable on desktop and phone. The example should open in the same tab.

- Check a single blank desktop canvas. Both panels start hidden. Opening the menu, pressing Escape and tapping empty space keep the guide visible. **Show panels** reveals the compact canvas list and restores **Focus mode**. The right inspector stays hidden until there are properties to edit. With multiple canvases the left list stays visible. Check that **Clear** is hidden without layers and **Delete canvas** appears only with multiple canvases. Switch by name and reorder by dragging the grip. Check for a single overview in **Minimap**.
- Select **Pen** and start a stroke where a welcome button used to be. Verify the entire stroke appears and reload to check that the drawing returns without hints. Check the guide clears the tools, zoom controls and canvas list in short windows. Run `node --test test/welcome.test.cjs test/welcome_layout.test.cjs`.

## Appearance

- Start from **System** in **Main menu → Theme**. Check the toolbar, paper, guide, property fields, minimap and dialogs in each OS mode. Choose **Light** on a dark OS and **Dark** on a light OS. Reload and check the manual choice. Return to **System** and change the OS preference while the editor stays open. Run `node --test test/theme.test.cjs`.
- On a whiteboard, use **Main menu → Background** and **Grid**. Try custom paper and dots with a layer selected. Verify focus and Escape in the color picker. Press Space on **Grid** to toggle dots without opening a list. Check that paper color survives export and dots stay out. On an imported image, check the frame controls and verify that the menu omits the paper controls. Compare the source image with its on-screen colors and decoded export.
- Open `?demo=sprint-retrospective` and scroll **Layers** to the last rows. In both themes, check that the slim thumb stays clear of **Move down**. In **Examples**, check keyboard scrolling and the system scrollbar in forced colors. Run `node --test test/theme.test.cjs`.

## Desktop

- Check the workspace at 1440×824 and 701×760. Measure the menu, toolbar and export controls. They must share a center line and height. Align Zoom with the left menu gutter and History. Drag a rectangle across the former sidebar boundary and select its far edge below the inspector. Verify that the toolbar and layer list use matching icons.
- Open the desktop zoom menu. Verify that only the trigger displays the percentage. Check Cmd/Ctrl with + and − against **Zoom in** and **Zoom out**. Compare **Zoom to fit**, **Zoom to selection** and **Reset zoom** with Shift+1, Shift+2 and Shift+0. Check keyboard focus on close. Run `node --test test/zoom_menu.test.cjs`.
- Open **Minimap** next to the zoom percentage. Verify the overview sits above Zoom and outlines the viewport clearly in both themes. Drag it, recenter by clicking elsewhere in the overview, then close with Escape. Switching boards should refresh the map. Run `node --test test/minimap.test.cjs`.
- Use Tab and Shift+Tab to follow keyboard focus in both themes. Check that Escape returns focus to the Zoom trigger with its idle appearance. Tab should highlight the next control. Run `node --test test/focus.test.cjs`. Check aligned labels, long layer names and color values. Drag across the toolbar and sidebars. Labels should stay unselected. Text fields, editable canvas text and error details should allow selection.
- In the example, change the selected rectangle’s stroke color. Click the board and reselect the rectangle to confirm the value. Cancel a second change with Escape. Move a labeled shape and check its arrows, labels and minimap. Zoom and pan before exporting.
- Rotate a selected shape with the round handle. Check Shift snaps to 15° increments. Expand **Transform** and check the **Rotation** field matches. Resize a tilted shape and check the opposite corner stays fixed. Reload, select the rotated edge, then inspect the exported bounds. Run `node --test test/rotation.test.cjs test/rotated_hits.test.cjs`.
- Marquee text and a shape, check mixed styles and group them. Drag a corner to scale both. Check that the text size follows the group and that one undo restores it. Check alignment, layer order and lock state against the selection. Hold Ctrl or Cmd while placing an arrow endpoint to skip binding. Release the modifier before placing it again to check that binding returns. Run `node --test test/arrow_modifier.test.cjs`. Cancel an eraser sweep and a connector drag with Escape. The original drawing should remain intact.
- Verify the GitHub link appears only in **Main menu** on every layout. Check the destination without opening a tab. Use keyboard navigation in **Main menu** and **Settings**. Scroll a short dialog with its list open. Rename a canvas, then request deletion from the bottom of the list. Check wrapping, initial focus on **Cancel**, Escape and focus return.

## Touch

Use touch emulation at 320×568 and 390×844, then rotate to landscape. Check both the initial load and the transition between layouts.

- Check the inline zoom controls on phones. The minimap stays hidden on phones and in short windows. Open **Canvases and layers** explicitly. On a blank board, check **Properties** stays hidden until a tool or selection has editable fields. Reach **Theme**, **Background** and **Grid** by scrolling **Main menu**.
- Open **More tools**, draw an ellipse and change its color in **Properties**. Open **Canvases and layers** and use **Layer actions** to duplicate, lock and unlock a layer. Check that long names leave the controls reachable.
- With **Pen** or **Text** active, tap outside an open panel. The first tap must dismiss it without adding ink or opening a text field. The next tap should edit normally.
- Pinch to zoom and pan with two fingers. Check for stray strokes and verify the drawing stays centered after rotation. Exercise **Undo**, **Redo**, **Fit** and **Focus mode**. Scroll **Main menu** to the GitHub link in landscape.

## Files and evidence

Compare **Open images**, a framed drop on **Canvases** and an image dropped onto the board as a layer. Check image dimensions in **Properties** on phones and in the footer on desktop. Export a PNG and inspect it for stray handles, grid dots or editor shadows. Save a `.board` file and open it in a fresh profile. Check that rotations, nested groups and labels remain editable. Ungroup once and verify the inner group still moves together.

Run the relevant tests in `test/mobile.test.cjs`, `test/touch.test.cjs`, `test/edges.test.cjs`, `test/board_file.test.cjs` and `test/nested_groups.test.cjs`. Capture the failing and corrected views at matching sizes. Refresh the README screenshot from the live example when its visible controls or drawing change.
