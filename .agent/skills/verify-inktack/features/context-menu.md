# Layer and canvas context menus

## Sub-features

- Layer targeting, groups, locks, style transfer and selection export
- Blank canvas actions, clipboard placement and grid history
- Keyboard navigation, focus return and placement under magnification

## How to get to it

Right-click a shape, a layer row or empty paper. With a row or the canvas focused, press Shift+F10 or the Menu key. On touch open **Canvases and layers** and tap a row’s **Layer actions**.

## Driving it

```sh
node --test test/context_menu.test.cjs test/style_clipboard.test.cjs
node --test test/pending_paste.test.cjs test/mobile.test.cjs
node --test .agent/skills/verify-inktack/menu-target.test.cjs
```

1. Draw a rectangle and an overlapping ellipse. Right-click the exposed rectangle. It becomes selected below the ellipse. Escape leaves it selected. Reopen and choose **Move up**. The rectangle now leads the list. Delete it and undo to recover that order.
2. Create three separated layers. Select the lower two rows using Shift and right-click a selected row. Choose **Group**. Right-click the gap between the members and move the group up past a third layer. Both members move together. At the top **Move up** disappears. Choose **Ungroup**.
3. Set a rectangle’s stroke width to 7. Focus its row and press Shift+F10. Up wraps from **Duplicate** to **Delete**. End then Up skips disabled **Paste style** and reaches **Copy style**. Enter returns focus to the row. Select a width 2 ellipse and press Ctrl+Alt+V. Expect 7 and then 2 after one undo. Set the rectangle to 5 and repeat with Ctrl+Alt+C and **Paste style**. Expect 5. Try both style shortcuts with the row menu open. Each closes it and restores row focus.
4. On an empty canvas press Shift+F10. **Select all** is disabled. Choose **Show grid** and check **Main menu → Grid** is on. Undo and reopen the context menu. Expect **Show grid** again. Escape returns focus to the canvas.
5. Lock an ellipse and draw a rectangle. Right-click blank paper and choose **Select all**. Only the rectangle is selected. Copy it, then copy `System text` in another app. Right-click blank paper at (420, 420) at default zoom. **Paste copied layers** puts an editable rectangle there. Undo and try **Paste from clipboard** at the same point for a text layer.
6. Right-click a shape and press Ctrl+Shift+E. The menu closes and **Export image** opens on **Selection**. Escape returns to the canvas. On separate blank menu visits, Ctrl+S downloads a board and Ctrl+O opens the board picker.

## Gotchas

- At 2× browser magnification open the keyboard menu and check the focused item and menu fit the visible area. At 320 × 568 tap **Duplicate**, then **Lock** on the copy. Only **Unlock** remains until unlocked. Delete the unlocked copy and check one row remains. On desktop right-clicking **Zoom in** should still allow the native menu.
- Change text from `Before` to `After` and use the row’s **Duplicate** before leaving the editor. Expect two copies of `After`. Delete one during another edit and reload. Only one copy remains.
- Reload to clear any internally copied layers. Deny clipboard access while editing `Draft`. Right-click blank paper and choose **Paste**. Expect a read error and one committed layer. Without clipboard read support, Paste is disabled. Delay a read and undo on the same canvas to allow an undoable paste. Switch canvases during the read and neither canvas should receive it.
