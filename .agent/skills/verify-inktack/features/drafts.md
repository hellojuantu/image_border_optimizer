# Autosave and draft recovery

## Sub-features

- Slow startup, interrupted edits and browser storage failures
- Competing tabs, local undo and saving a conflicting draft

## How to get to it

Use a disposable profile and the same origin for reloads and competing tabs. For each two-tab check, open A and B on the same blank board before editing either. Use a separate profile to inspect a downloaded recovery file.

## Driving it

```sh
node --test test/startup.test.cjs test/activity.test.cjs test/draft_tabs.test.cjs test/teardown.test.cjs test/history_navigation.test.cjs test/viewport.test.cjs
node --test --test-name-pattern='reload restores editable|history works in memory' test/editor.test.cjs test/history.test.cjs
node --test .agent/skills/verify-inktack/draft-recovery.test.cjs
```

1. Open `test/fixtures/tile.png`, enable **Grid**, draw a pen stroke and type `Draft` with **Text**. Reload while editing. Wait for **Opening InkTack** to finish. Expect no prompt, the grid and three editable layers in order from **Draft** through **Pen stroke** to **tile.png**.
2. In the slow startup check, hold image decoding. The loading line stays visible and **Main menu** waits for decoding to finish. In the failure check, make canvas initialization fail once. An alert replaces progress and **Reload** returns to a usable editor.
3. Draw a rectangle from (340, 160) to (460, 270). Drag its top left corner to (280, 110) and leave before releasing. On reload expect the original 120 × 110 rectangle at (340, 160). The teardown check also verifies pointer capture ends.
4. Draw a rectangle in A and a diamond in B. B should warn once that another tab changed the draft. Undo and redo in B. The alert stays available after 15 seconds. Use its **Save board** action **before reloading B**. [Open the download](board-files.md) in a fresh profile and nudge the diamond. Reload B to recover A’s rectangle.
5. With two new tabs, zoom in on B, draw a rectangle in A and zoom out on B. Neither tab should warn. Reload both and check that the rectangle survives.
6. Import a PNG from disk, move the file away, then draw a rectangle. Save a board and reload. Both the rectangle and the image survive. Open the saved board, move that file away too and repeat the check.
7. In the draft fixture, fail one image decode during reload. Verify that other layers remain editable and autosave pauses. Save a copy. Reload with decoding restored and check that the original image returns.

## Gotchas

- In a disposable profile with an `image-border-optimizer` v5 workspace, expect a blank board. Draw a rectangle and reload. Only the rectangle returns from `inktack` → `workspace` → `current`. The old database stays untouched.
- With IndexedDB unavailable, expect **Autosave paused**. Draw a rectangle and verify in-memory undo and redo. Save a board before leaving.
- The teardown suite simulates page transitions. For a real [browser Back check](../../verify-gen-optimizer/restore.test.cjs), confirm `pageshow.persisted` is true and that undo still works after returning.
