# Saving and opening editable boards

## Sub-features

- Saving live edits, embedded images, grouped shapes and bound connectors
- Replacing a starter canvas, appending to existing work and rejecting damaged files

## How to get to it

Use **Main menu → Save board** or Ctrl+S. Open the downloaded `.board` through **Getting started → Open board**, **Main menu → Open board**, Ctrl+O or a drop on the canvas. Use a fresh disposable profile for each clean open.

## Driving it

```sh
node --test test/board_file.test.cjs test/image_board.test.cjs
node --test --test-name-pattern='undoing open board' test/width_commit.test.cjs
node --test .agent/skills/verify-inktack/append.test.cjs
```

1. Enable **Grid**. Draw a rectangle labeled `Start` and a diamond labeled `End`. Bind an arrow labeled `Next` between them. Select all, group and lock. Add **New canvas**, open `test/fixtures/tile.png` and set **Opacity** to 42. Save with the second canvas active for **Canvas 2.board**.
2. Drop the file on a pristine board. Expect exactly two canvases with the second active, including after reload. Check the image opacity. On the first canvas check the grid and three locks, unlock and ungroup. Shift+Right on **Start** should move only the bound start of the arrow by ten pixels. Edit **Next** to `Proceed`.
3. On another empty board enable **Grid** before opening the same file. Expect three canvases with the last active. One undo removes both appended canvases and retains the original grid. Redo restores both.
4. While typing `Draft`, press Ctrl+S. Reopen the file to verify the text survived. Separately, draw a rectangle, type `17` in the stroke width field and immediately press Ctrl+O to open the file. Undo the import and verify the rectangle still has width 17.
5. Label a rectangle `Keep` and save a baseline. Try a file truncated by one byte and a two-canvas file with the second canvas’s embedded PNG bytes zeroed. Both must report **Could not open this board**. Save again and compare bytes with the baseline. Undo once to remove only the label.
6. Pause the image decode when opening a board containing a tile. Start drawing a rectangle, finish decoding before pointer release and expect **Finish the current action and open the board again.** Finish the rectangle, retry the same file and undo once. Only the rectangle remains.
7. Make download URL creation throw once on Ctrl+S. Expect **Could not save this board.** and no download. Repeat Ctrl+S and compare all layers with a save made before the failure.

## Gotchas

- Only a single empty white **Whiteboard.png** with **Grid** off qualifies for replacement. A renamed or tinted empty canvas also forces append.
- Two canvases can share a name. Reopen a saved rectangle on its original board, draw an ellipse on the copy, zoom to 125% and undo. The copy stays active at 125% with just the rectangle. The original stays at 100%.
- Open version 4 files only. Reject versions 2 and 3, legacy arrow fields, invalid binding modes, out-of-range coordinates, missing targets, inconsistent locks within a group and invalid label alignment. Each rejection must leave the existing board intact.
