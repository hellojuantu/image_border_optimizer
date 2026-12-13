# Browser exit and return

## Sub-features

Back-forward cache restoration, live Undo and Redo, pending draft writes, final listener cleanup and interrupted drags.

## How to get to it

Use the matching production editor build in `dist`. The [Back test](../restore.test.cjs) opens the editor in a fresh Chrome page, waits for `#app[aria-busy=false]` and records `pageshow.persisted` before navigating away. The [editor history listener](../../../../src/scene/history.jsx) saves pending work on page hide and destroys the engine on final exit.

## Driving it

```sh
node --test test/teardown.test.cjs test/history_navigation.test.cjs .agent/skills/verify-gen-optimizer/restore.test.cjs
```

1. Press R and drag from (330, 200) to (520, 350). Wait for **Rectangle** in **Layers**, navigate to `/away` in the same tab and go Back. Require the `pageshow.persisted` sequence `[false, true]` and the original rectangle row.
2. Press Ctrl+Z. The row disappears and **Open board** appears. Ctrl+Shift+Z restores the row. Press Ctrl+A and ArrowRight once, reload, then press Ctrl+S. The downloaded board must contain exactly one layer on the first panel with x equal to 331, one pixel beyond its original position. Expect no page errors.
3. In the [teardown fixture](../../../../test/teardown.test.cjs), dispatch `pagehide` with `persisted` true. Draw from (340, 160) to (460, 270), press Enter and type `Keep this edit`. Dispatch again with `persisted` false. Messages, text editor, canvas rows and history controls disappear. Paste and Ctrl+Z events remain uncanceled. Reload restores the text and one layer.
4. On a fresh board draw the same rectangle. Drag its corner from (340, 160) to (280, 110) and dispatch final `pagehide` before releasing. Pointer capture must end immediately. Release and reload. Expect the last completed rectangle at (340, 160) with size 120 × 110.
5. In the [draft write fixture](../../../../test/history_navigation.test.cjs), pause the Playwright clock, draw one rectangle and intercept IndexedDB `put` after drawing. Zoom in twice. Advance the clock 250 ms and expect one write at 156% with one layer. Zoom in and undo for a write at 195% with zero layers. Zoom in and dispatch a persisted hide for a write at 244% with zero layers. Another 250 ms adds no write.
6. Type `Before` and navigate away with the editor still open. Go Back, move to the end, type ` after` and press Escape. Verify a single `Before after` layer. Undo once to remove it.
7. Repeat the resize from step 4. Navigate away while holding the pointer, release **on the other page** and go Back. Move without pressing and save. The downloaded rectangle must still be 120 × 110 at (340, 160).

## Gotchas

Synthetic `pagehide` events exercise cleanup and saving. Only a real Back navigation with `pageshow.persisted` true proves a cache hit. The Back test removes Playwright's default flag that disables the cache. If Chrome reloads, inspect the reported `notRestoredReasons` even if the draft looks identical.
