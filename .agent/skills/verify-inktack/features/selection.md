# Selection and duplication

## Sub-features

- Pick objects on the canvas or in Layers, toggle individual members and extend a marquee.
- Nudge, duplicate, delete, align and distribute the selection.

## How to get to it

On a blank canvas at 100%, draw a rectangle with R, an ellipse with O and a diamond with D. Leave gaps. Press V for **Select**. The inspector should be hidden until you select something.

## Driving it

Start with clear shapes. Click an empty interior or drag a marquee entirely inside it. Neither should select the shape. Drag the outline, then drag the same shape from its selected interior. Both moves should work. With no selection, a line under the clear shape should still be clickable. Repeat with a fill or label and verify you can drag from inside without selecting first. At 50% and 200% zoom, check the pointer 3 screen pixels outside the top edge. Expect a move cursor with or without fill. At 10 pixels outside, expect the default cursor.

1. Start on blank space and drag across part of the rectangle and ellipse. Neither should be selected. Keep dragging until both fit completely inside. Check the handles and **2 selected** before releasing. Shrink the marquee to exclude one, then expand it again and release. Shift-click the rectangle outline to remove it, then Shift-drag a marquee around Diamond. Only Ellipse and Diamond should be selected. Right-click either selected outline and press Escape. Both stay selected.
2. Press Ctrl+D, Shift+Right and Left. Only the copies move, first 10 units right and then one left. At 100% their saved x positions should be 25 units beyond the originals including the duplication offset. Delete removes the two copies. Undo restores both.
3. Press Escape and select one original. Alt-click and then Alt-drag one pixel. Neither creates a copy. Alt-drag across the board and press Escape before release. The preview disappears, the original stays selected and Undo still targets the preceding edit. Repeat and release to select one new copy.
4. On a fresh canvas draw three rectangles with left edges at 340, 360 and 430 and widths 100, 80 and 100. Stagger them vertically. Press Ctrl+A and choose **Distribute horizontally** in Properties. The middle left edge moves to 395. **Align left** then moves all three to 340. Undo twice to recover the original positions.

```sh
node --test test/drawing.test.cjs test/tool_lifecycle.test.cjs test/rotated_hits.test.cjs test/alt_drag.test.cjs test/alignment.test.cjs test/context_menu.test.cjs test/selection_style.test.cjs
```

### Check selection at mouse release

Draw a rectangle, an ellipse and an arrow, then drag around all three. Check **3 selected** before and after release. The release coordinate jumps back above the rectangle’s bottom edge without an intervening move. To shrink the marquee deliberately, replace the final `up 900 440 see '3 selected'` with `move 900 440 see '2 selected' up 900 440 see '2 selected'`.

```sh
.agent/skills/verify-inktack/check.cjs drive press r drag 300 150 500 460 press o drag 630 155 840 415 press a drag 400 290 638 260 press Escape down 250 115 move 900 510 see '3 selected' snapshot up 900 440 see '3 selected'
```

## Gotchas

- Connect two diamonds with an arrow. Drag from bottom right to top left around one diamond. Its handles should appear while the arrow crossing the marquee stays unselected. Shift-drag around the other diamond and press Escape before releasing to restore the first selection.
- Start a marquee on blank space. Dragging a selected shape moves the selection. A click in empty space between diagonal pen strokes should select neither stroke.
- Distribution needs three independent objects. Expect equal gaps unless the objects’ combined widths exceed the horizontal span or their combined heights exceed the vertical span. In that axis expect equal center spacing. A [group](groups.md) counts once and keeps its member offsets.
- Ctrl+A and the blank canvas menu's **Select all** skip [locked layers](locking.md). Keep focus out of text and number fields for board shortcuts.
