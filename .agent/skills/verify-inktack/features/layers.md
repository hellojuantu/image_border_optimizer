# Layer order and row actions

## Sub-features

- Inspect the front-to-back stack, select lower objects and reorder with grips, buttons or a keyboard menu.
- Keep focus, labels and action targets attached to the same object across list changes.

## How to get to it

Draw a rectangle with R and choose a blue fill. Open **Canvases and layers** and find **Layers** below the canvas names. The section appears after the first committed layer. Select by name and drag by the grip. Right-click the row or press Shift+F10 on its name. With a coarse pointer use **Layer actions**.

## Driving it

1. Drop the single Rectangle grip back on its own row. It stays selected. Press Escape and repeat. The grip stays visible and the row stays unselected. Neither drop adds an undo step.
2. Draw an overlapping ellipse with O and give it a red fill. Right-click the exposed rectangle and dismiss the menu with Escape. Expect Rectangle selected below Ellipse. Clicking the overlap still picks Ellipse.
3. Tab to **Move up** on Rectangle and press Enter. Expect Rectangle above Ellipse with focus on the Rectangle name. Press Shift+F10, then Escape. Focus and selection stay on Rectangle. Reopen the menu, use the arrow keys to reach **Move down** and press Enter. Ellipse returns to the front.
4. Drag the Rectangle grip to the top edge of Ellipse. The overlap should be blue in the canvas PNG. Undo and redo the move, create another canvas, return to the first and reload. Expect Rectangle first. Click the Rectangle row, press Enter, type `Build` and press Escape. Its row should update in place and **Move down** should still move Build.
5. In the simulated clipboard check, start **Paste** on blank space with just Rectangle present. Open Rectangle's context menu, let `Late paste` arrive and choose **Delete**. Only Late paste remains. Repeat from a fresh rectangle, draw Ellipse while waiting and start dragging Rectangle by its grip. Finish the read mid-drag and drop just above Ellipse. Expect Late paste, Rectangle, Ellipse with Rectangle selected. Reload to verify the order.

```sh
node --test test/keyed_layers.test.cjs test/context_menu.test.cjs test/pending_paste.test.cjs test/transform.test.cjs
```

## Gotchas

- At 0% opacity, save and reopen the board. Select the invisible object by name in Layers and press End on **Opacity** to restore 100%.
- In both themes, check that grouped and ordinary grips line up. Hovering a name should highlight the row once and leave the adjacent selection distinct. See the [layout checks](../../editor-ui/layout.test.cjs) and [keyboard focus recording](../../verify-gen-optimizer/features/lists.md).
- A [locked row](locking.md) cannot move. While [editing a group](groups.md), movement stops at the parent boundary.
