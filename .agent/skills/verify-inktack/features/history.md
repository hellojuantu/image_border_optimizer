# Undo, redo and draft history

## Sub-features

- Reverse committed gestures, text entry, property changes and canvas operations.
- Separate document history from navigation and check how pending draft writes interact with undo.

## How to get to it

Start with a fresh blank board. Find **Undo** and **Redo** beside the zoom controls. Both should be disabled. With focus on the canvas use Ctrl+Z to undo and Ctrl+Shift+Z or Ctrl+Y to redo. Use Cmd for Ctrl on macOS.

## Driving it

1. Draw one rectangle with R. Zoom in, select **Hand** and pan 80 pixels right and down. Click **Undo** once. The rectangle disappears, Undo becomes disabled and the view and Hand tool stay put. **Redo** restores the rectangle at the panned location.
2. Undo again and draw an ellipse with O. Redo should be disabled. Reload. Only Ellipse should remain, with an empty undo stack. Select it and move it to prove the restored layer is editable.
3. On a fresh canvas press T, click and type `Caption`. Choose **Select**, select Caption and note **Font size**. Type `42` there and press Ctrl+Z inside the field. The layer must remain. Set the size to `36` and click **Undo**. Reselect Caption and check its original size. Undo again to remove all of Caption, then press Ctrl+Y to restore it.
4. On a new board draw Rectangle, create a second canvas and insert `test/fixtures/tile.png`. Quickly undo twice and redo twice. Expect Rectangle on the first canvas and tile.png on the second. Return to the first canvas and undo the import. The first canvas stays active. Another Undo removes the second canvas.

```sh
node --test test/history.test.cjs test/history_navigation.test.cjs test/width_commit.test.cjs test/pending_paste.test.cjs
node --test .agent/skills/verify-inktack/history-limit.test.cjs
```

## Gotchas

- In the simulated clipboard check, draw Rectangle and start **Paste** from the blank canvas menu. Press T, click, type `part`, let `Late paste` arrive and finish typing `two`. Escape commits `parttwo`. Undo restores `part` and a second Undo removes the pasted layer while keeping `part`.
- The clock-controlled check starts at 100%. Two rapid zoom clicks produce one draft write at 156%. Zoom again and immediately undo the drawing. The next write records 195% and zero layers. A final zoom followed by pagehide saves 244% once.
- With IndexedDB unavailable, Undo and Redo should still work in memory. Check the 50-edit limit on a fresh board by drawing one rectangle and pressing Right 50 times individually. After 50 undos the rectangle should remain at its starting position with Undo disabled.
