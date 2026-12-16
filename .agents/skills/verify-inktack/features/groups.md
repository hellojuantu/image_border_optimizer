# Groups and nested editing

## Sub-features

- Group nonadjacent objects, move or align a group as one object and ungroup one level at a time.
- Enter nested groups to edit, duplicate, reorder or remove individual members.

## How to get to it

Draw Rectangle, Ellipse and Diamond in that order using R, O and D. Place Rectangle and Diamond side by side with a clear gap and Ellipse below them. With Diamond selected, Shift-click the rectangle outline. Check **Canvas objects** in the accessibility tree for Diamond, Ellipse, Rectangle in front-to-back order.

## Driving it

1. Choose **Group** in Properties or press Ctrl+G. Expect Diamond, Rectangle, Ellipse. Undo once to recover the original order and redo to restore the pair.
2. Select the pair again by clicking the diamond outline. Drag the gap between Diamond and Rectangle. Both move by the same distance. Shift-click the ellipse outline and choose **Align bottom**. The pair keeps its spacing. Undo the alignment.
3. Press Ctrl+A and Ctrl+G. Save with Ctrl+S. Double-click Rectangle once to select the inner pair, then again to select only Rectangle. A third double-click edits its label. Type `Member` and press Escape. Only Member remains selected. Press Escape again and click Member to select all three.
4. Reopen the saved board. Select Rectangle, press Ctrl+Shift+G for **Ungroup**, press Escape and select Rectangle again. Two objects should be selected. Repeat for one object. Undo both ungroup operations, reload and click Rectangle to confirm all three are together again.
5. On a fresh board group Rectangle and Diamond, then draw Ellipse. Select the whole group and click **Bring forward**. Both members move above Ellipse together. Undo, redo and reload to check stacking order.
6. Group an arrow with a diamond, then draw a filled rectangle beside them. Double-click the shaft and drag the tip inside the rectangle. The shaft stays visible over the fill. On release the whole group moves above the rectangle. One Undo detaches the tip and restores the order. Repeat with two subgroups under one parent and check both stay intact.

```sh
node --test test/group_editing.test.cjs test/selection_click.test.cjs test/shift_marquee.test.cjs test/nested_groups.test.cjs test/group_arrow_order.test.cjs test/alignment.test.cjs test/group_resize.test.cjs
node --test test/context_menu.test.cjs .agents/skills/verify-inktack/workflows.test.cjs
```

## Gotchas

- On the saved nested group, Ctrl-click or Cmd-click the rectangle outline. Only Rectangle should be selected. Press Escape and click normally to select all three again. With a pair and a separate shape selected, Ctrl+Shift-click a member. Only the separate shape should remain selected.
- Double-click a member to edit a pair. Shift-drag a marquee around its sibling and an outsider. Only the sibling joins the selection. Ctrl+A selects all three.
- Inside a pair, Ctrl+D keeps a duplicate in the group. Copy and paste produces an independent layer. Alt-double-click an isolated member to create free text over a group. At an [overlap](selection.md), Alt-click cycles through the layers.
- Delete one member of a two-object group. The survivor loses its redundant group and one Undo restores the pair. Repeat by clearing a text member and pressing Escape.
- [Locking](locking.md) a member protects the whole group.
