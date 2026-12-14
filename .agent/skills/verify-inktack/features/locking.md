# Locking and unlocking layers

## Sub-features

- Protect a layer or group from edits while preserving its appearance and stacking order.
- Unlock through the row, keyboard menu or canvas on desktop and touch screens.

## How to get to it

Draw a filled rectangle, then a filled ellipse partly over it. Leave part of each shape exposed. In **Canvases and layers**, hover or focus the Ellipse row and choose **Lock layer**. The selected object also accepts Ctrl+Shift+L or **Lock** in its context menu.

## Driving it

1. Click the overlap. Rectangle should be selected. Right-click the same point. Expect **Unlock** for Ellipse with no **Delete** action. Press Escape and click the exposed part of Ellipse. **Unlock selection** should follow the shape through pan and zoom while keeping its screen size.
2. With the locked row selected, try an arrow key, Shift+Down, Delete, Backspace, Ctrl+D, Enter and a corner drag. The label, geometry, row count and exported PNG should stay unchanged. **Move down** is disabled. Press Shift+F10 on the row, select **Unlock** and press Enter. The overlap now selects Ellipse. Undo restores its lock.
3. On a fresh canvas group two separated shapes. Double-click a member and press Ctrl+Shift+L. Both rows show **Unlock layer** after reload. Add an unlocked diamond. Ctrl+A and a marquee across all three select only Diamond. Sweep Eraser across all three outlines. Only Diamond fades. Press Escape before releasing the pointer. The sweep cancels without spending an undo step.
4. On a phone, tap either locked member, then **Unlock selection**. Both should become selected without opening a panel. Open **Canvases and layers** and check that lock and unlock controls work without hover.

```sh
node --test test/lock.test.cjs test/group_editing.test.cjs test/group_resize.test.cjs
```

## Gotchas

- In the simulated delayed clipboard case, lock a single rectangle. Start **Paste** on empty space and right-click the locked row. Let `Late paste` appear above it before choosing **Unlock**. Both rows should be editable. Undo locks only Rectangle. Redo and reload to confirm both stay unlocked in the same order.
- Q keeps a drawing tool active. Use Ctrl+Shift+L to change the lock on selected objects.
