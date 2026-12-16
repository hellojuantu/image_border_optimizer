# Layer and canvas context menus

## Sub-features

- Layer targeting, groups, locks, style transfer and selection export
- Blank canvas actions, clipboard placement and grid history
- Keyboard navigation, focus return and placement under magnification

## How to get to it

Right-click a shape or empty paper. For a keyboard menu, press Shift+F10 on the canvas or on an object reached with Tab and Up or Down.

## Driving it

```sh
node --test test/context_menu.test.cjs test/overlap_menu.test.cjs test/style_clipboard.test.cjs
node --test test/pending_paste.test.cjs test/mobile.test.cjs
node --test .agents/skills/verify-inktack/menu-target.test.cjs
```

1. Draw a filled rectangle and a filled ellipse overlapping it. Right-click the exposed rectangle. It becomes selected below the ellipse. Escape leaves it selected. Right-click the overlap and choose **Bring forward**. The rectangle now leads the stack. Delete it and undo to recover that order.
2. Create three separated layers. Select the lower two objects using Shift and right-click a selected outline. Choose **Group**. Right-click the gap between the members and move the group up past a third layer. Both members move together. At the top, **Bring to front** keeps the same order. Open the menu again. Choose **Ungroup**.
3. Give a rectangle a 4 px stroke. Focus its object button and press Shift+F10. Up wraps from **Duplicate** to **Delete**. End then Up skips disabled **Paste style** and reaches **Copy style**. Enter returns focus to the object. Select a 2 px ellipse and press Ctrl+Alt+V. Expect 4 px, then 2 px after one undo.
4. On an empty canvas press Shift+F10. **Select all** is disabled. Choose **Show grid** and check **Main menu → Grid** is on. Undo and reopen the context menu. Expect **Show grid** again. Escape returns focus to the canvas.
5. Lock an ellipse and draw a rectangle. Right-click blank paper and choose **Select all**. Only the rectangle is selected. Copy it, then copy `System text` in another app. Right-click blank paper at (420, 420) at default zoom. **Paste copied layers** puts an editable rectangle there. Undo and try **Paste from clipboard** at the same point for a text layer.
6. Right-click a shape and press Ctrl+Shift+E. The menu closes and **Export image** opens on **Selection**. Escape returns to the canvas. On separate blank menu visits, Ctrl+S downloads a board and Ctrl+O offers a backup before opening the board picker.

## Gotchas

- Repeat with a hollow rectangle selected by its outline. Right-click its empty interior over the ellipse. The ellipse gets the menu. During a drawing drag or Space-pan, right-clicking should open no menu and the drag should continue.
- At 2× browser magnification open the keyboard menu and check the focused item and menu fit the visible area. At 320 × 568 select one rectangle, open **Properties** and tap **Duplicate**, then **Lock** on the copy. Only **Unlock** remains until unlocked. Delete the unlocked copy and check one object remains. On desktop right-clicking **Zoom in** should still allow the native menu.
- Change text from `Before` to `After` and use **Duplicate** in the context menu before leaving the editor. Expect two copies of `After`. Delete one during another edit and reload. Only one copy remains.
- Reload to clear any internally copied layers. Deny clipboard access while editing `Draft`. Right-click blank paper and choose **Paste**. Expect a read error and one committed layer. Without clipboard read support, Paste is disabled. Delay a read and undo on the same canvas to allow an undoable paste. Open a different board during the read and check that it receives no paste.
