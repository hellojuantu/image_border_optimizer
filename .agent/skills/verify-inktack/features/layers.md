# Layers and drawing

Start each journey on a blank board at 100% zoom. Keep focus outside text and number fields for board shortcuts. Use Cmd on macOS for Ctrl. Run from the repository root against a finished build.

```sh
.agent/skills/verify-inktack/check.cjs run drawing guides layers rotation history
```

## Draw, cancel and erase

1. Choose Rectangle (R). Click without dragging, then cancel a drag with Escape. Layers stays empty and Undo stays disabled. Press R again and finish a drag. The first row appears, Select becomes active and you can move the new rectangle immediately.
2. Toggle tool lock (Q), choose Rectangle and draw twice. Both rectangles remain unselected and the tool stays active. Turn tool lock off. Pen (P) still makes separate strokes across successive drags. Tap once for a dot, switch to Select (V) and drag the dot.
3. Sweep Eraser (E) across both strokes. Only crossed ink fades. Retrace one stroke with Alt held to recover it. Escape restores everything. Repeat and release to commit, then undo once to recover the whole sweep. A separate pass entirely inside a hollow rectangle must leave its outline intact.

## Reorder and group from Layers

1. Draw Rectangle. Its grip is visible and dropping it in place preserves selection. Add Ellipse and then Diamond. Shift-click the Rectangle row while Diamond is selected. The front-to-back order stays Diamond, Ellipse, Rectangle.
2. Choose **Group**. Expect Diamond, Rectangle, Ellipse. Undo once to restore the original order, then redo. Drag the group by the gap between members. Both move together. Shift-click Ellipse in Layers, align the objects and check that the internal spacing survives. Undo the alignment to keep all three shapes easy to hit.
3. Select all and group the pair with Ellipse. Double-click Rectangle once to select the pair and again to select the member. **Move up** stops at its parent boundary. Escape leaves group editing. **Ungroup** removes one level per operation, including after reopening a saved board.
4. Use a grip to reorder distinct rows. Reload and compare names in order. Check [keyboard reordering](../../verify-gen-optimizer/features/lists.md) separately. In both themes inspect [row alignment and hover](../../editor-ui/layout.test.cjs). Grouped grips line up with ordinary grips, and hovering a name highlights its row once without obscuring the adjacent selection.

## Lock and unlock the intended object

- Overlap an ellipse above a rectangle. Hover or focus the ellipse row and choose **Lock layer**. Clicking the overlap selects Rectangle. Right-clicking there offers **Unlock** for Ellipse. Clicking the exposed locked area shows **Unlock selection** beside the shape. Pan and zoom to check the button follows it and keeps its screen size.
- Group two shapes and lock with Ctrl+Shift+L. Select All, marquee and Eraser skip both. On a phone, tap either member and unlock on the canvas. Both become selected together. Open **Canvases and layers** to check that lock controls work without hover.
- Use the simulated delayed clipboard in the suite. Lock a single rectangle. Start **Paste** on blank space, right-click the locked Rectangle row, then complete the read before choosing **Unlock**. Both rows must be editable. Undo locks only Rectangle. Redo and reload to verify both states. Repeat with an unlocked row and **Delete**, then with a grip drag. The original object must receive the action even when the new text takes its old list position.

## Snap, connect and transform

- Draw an arrow and drag a rectangle near its tip. Hold Ctrl during the move. At eight screen pixels the edge snaps. At nine it moves freely. Move back within range and toggle Ctrl without moving the pointer. The guide appears and disappears immediately. Release while snapped to keep the alignment and clear the guide. Escape during a second drag restores the prior position without spending an undo step.
- Draw an arrow between two boxes. Move a box and check its endpoint follows the outline. While placing an endpoint, Ctrl suppresses binding. Release Ctrl before dropping to bind again. Cancel an endpoint drag and move the target to prove the old connection survived. Alt-drag the selected diagram to copy it. Moving a copied node must affect only its own connectors.
- Drag a corner to resize, using Shift for proportions and Alt for a fixed center. Rotate from the handle above the selection. Shift snaps in 15° steps. Rotate a labeled rectangle a quarter turn, resize along its new axes and check the opposite corner holds still. Reopen the board and check the visible outline, label, connector ends and eraser hits agree.

## Check history independently of the view

Draw a shape, zoom in and pan. Undo removes the shape while preserving the view. Redo restores it. Undo again and draw a different shape. Redo must be disabled. Reload and verify the new drawing remains editable with an empty undo stack. Compare the saved layer names, order and geometry whenever two objects look alike.

See [text, colors and properties](properties.md) for editing controls and [images and paste](import.md) for cropping and cross-canvas transfers.
