# Locking and unlocking layers

## Sub-features

- Protect a layer or group from edits while preserving its appearance and stacking order.
- Unlock with the keyboard menu or canvas controls on desktop and touch screens.

## How to get to it

Draw a filled rectangle, then a filled ellipse partly over it. Leave part of each shape exposed. Select Ellipse and click **Lock** in **Actions**. The selected object also accepts Ctrl+Shift+L or **Lock** in its context menu.

## Driving it

1. Press Escape and drag from the overlap into blank space. Rectangle should stay put. Click the overlap to select Rectangle, then drag from there again. Only Rectangle moves. Undo and right-click the overlap. Expect **Unlock** for Ellipse with no **Delete** action. Press Escape and click the exposed part of Ellipse. **Unlock selection** should follow the shape through pan and zoom while keeping its screen size.
2. With the locked ellipse selected, try an arrow key, Shift+Down, Delete, Backspace, Ctrl+D, Enter and a corner drag. The label, geometry, object count and exported PNG should stay unchanged. Click the exposed ellipse again, press Shift+F10 on the canvas, select **Unlock** and press Enter. The overlap now selects Ellipse. Undo restores its lock.
3. On a fresh canvas group two separated shapes. Double-click a member and press Ctrl+Shift+L. After reload, check both object buttons have the description **Locked**. Add an unlocked diamond. Ctrl+A and a marquee across all three select only Diamond. Sweep Eraser across all three outlines. Only Diamond fades. Press Escape before releasing the pointer. The sweep cancels without spending an undo step.
4. On a phone, tap either locked member, then **Unlock selection**. Both should become selected without opening a panel. Open **Properties** and lock the group again.

```sh
node --test test/lock.test.cjs test/selection_click.test.cjs test/group_editing.test.cjs test/group_resize.test.cjs
```

## Gotchas

- Cover a filled rectangle with a locked ellipse. While the ellipse is selected, Shift-click the overlap. Only Rectangle should be selected. Select a separate diamond and repeat with 2 px of pointer movement. Delete should remove Rectangle and Diamond, leaving the locked ellipse.
- In the simulated delayed clipboard case, lock a single rectangle. Start **Paste** on empty space and press Shift+F10 on the locked rectangle’s object button. Let `Late paste` appear above it before choosing **Unlock**. Both objects should be editable. Undo locks only Rectangle. Redo and reload to confirm both stay unlocked in the same order.
- Q keeps a drawing tool active. Use Ctrl+Shift+L to change the lock on selected objects.
