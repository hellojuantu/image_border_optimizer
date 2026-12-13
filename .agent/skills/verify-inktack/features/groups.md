# Groups and nested editing

## Sub-features

- Group nonadjacent rows, move or align a group as one object and ungroup one level at a time.
- Enter nested groups to edit, duplicate, reorder or remove individual members.

## How to get to it

Draw Rectangle, Ellipse and Diamond in that order using R, O and D. Place Rectangle and Diamond side by side with a clear gap and Ellipse below them. With Diamond selected, Shift-click Rectangle in Layers. Expect Diamond, Ellipse, Rectangle in front-to-back order.

## Driving it

1. Choose **Group** in Properties or press Ctrl+G. Expect Diamond, Rectangle, Ellipse. Undo once to recover the original order and redo to restore the pair.
2. Select the pair again by clicking Diamond. Drag the gap between Diamond and Rectangle. Both move by the same distance. Shift-click Ellipse in Layers and choose **Align bottom**. The pair keeps its spacing. Undo the alignment.
3. Press Ctrl+A and Ctrl+G. Save with Ctrl+S. Double-click Rectangle once to select the inner pair, then again to select only Rectangle. A third double-click edits its label. Type `Member` and press Escape. Only Member remains selected. Press Escape again and click Member to select all three.
4. Reopen the saved board. Select Rectangle, press Ctrl+Shift+G for **Ungroup**, press Escape and select Rectangle again. Two rows should be selected. Repeat for one row. Undo both ungroup operations, reload and click Rectangle to confirm all three are together again.
5. On a fresh canvas group Rectangle and Diamond, then draw Ellipse. Double-click Diamond. **Move up** should be disabled. Drag its grip above Ellipse. The order stays Ellipse, Diamond, Rectangle. Press Escape and repeat the drag. Expect Diamond, Rectangle, Ellipse. Undo, redo and reload to check both versions of the order.

```sh
node --test test/group_editing.test.cjs test/nested_groups.test.cjs test/alignment.test.cjs test/group_resize.test.cjs
node --test test/context_menu.test.cjs .agent/skills/verify-inktack/workflows.test.cjs
```

## Gotchas

- Inside a pair, Ctrl+D keeps a duplicate in the group. Copy and paste produces an independent layer. Alt-double-click creates free text over a group.
- Delete one member of a two-object group. The survivor loses its redundant group and one Undo restores the pair. Repeat by clearing a text member and pressing Escape.
- [Locking](locking.md) a member protects the whole group. The grip boundary case also runs in the [cross-feature checks](../workflows.test.cjs).
