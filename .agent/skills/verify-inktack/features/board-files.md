# Saving and opening editable boards

## Sub-features

- Saving live edits, embedded images, grouped shapes and bound connectors
- Replacing the current drawing, undoing the replacement and rejecting damaged files

## How to get to it

Use **Main menu → Save board** or Ctrl+S. Open the downloaded `.board` through **Getting started → Open board**, **Main menu → Open board**, Ctrl+O or a drop on the canvas. Use a fresh disposable profile for each clean open.

## Driving it

```sh
node --test test/board_file.test.cjs test/image_board.test.cjs
node --test .agent/skills/verify-inktack/open-board.test.cjs
node --test test/width_commit.test.cjs
```

1. Enable **Grid**. Label a rectangle `Start` and a diamond `End`. Bind an arrow labeled `Next` between them. Select all, group and lock. Insert `test/fixtures/tile.png`, set **Opacity** to 42 and save `Whiteboard.board`.
2. Drop the file on a fresh board. Check all four objects, the image opacity, grid and three locks. Unlock and ungroup. Shift+Right on **Start** should move the attached endpoint ten pixels. Edit **Next** to `Proceed`.
3. Draw an ellipse and press Ctrl+O. **Cancel** starts focused. Choose **Save a copy** and check the backup contains the ellipse. Escape leaves the drawing intact. Reopen, confirm **Open board** and choose the file. Only the four imported objects remain. Undo once for the ellipse. Redo and reload for the four objects.
   Drop a board over a drawing. Check the replacement hint, the undo shortcut after dropping and the restored drawing after Undo. Repeat with Shift held. The hint changes to insertion. Both drawings remain and the new objects are selected at the drop point. Undo removes only the inserted objects.
4. Label a rectangle `Keep` and save. Try a truncated file and one with unreadable embedded PNG bytes. Both should report **Could not open this board**. Saving again must produce identical bytes. Undo once to remove only the label.
5. Pause the image decode when opening a board containing a tile. Start drawing a rectangle, finish decoding before pointer release and expect **Finish the current action and open the board again.** Finish the rectangle, retry the same file and undo once. Only the rectangle remains.
6. Make download URL creation throw once on Ctrl+S. Expect **Could not save this board.** and no download. Repeat Ctrl+S and compare all layers with a save made before the failure.
7. Delay decoding a board, change the active board and resume decoding. The late result must leave the active board and its redo history intact.
8. Rotate a 200 × 100 rectangle by 90°. Drag a corner onto its opposite axis, then hold Shift for another resize. Check that the rectangle keeps its last valid proportions. Save and reopen the board in a fresh tab.

## Gotchas

- Opening replaces even a tinted empty board. A failed decode must leave the current paper and drawing intact.
- Only version 5 files open. Check rejection of older versions, missing targets, invalid binding modes, inconsistent group locks and invalid label alignment.
