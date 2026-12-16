# Failures and recovery

## Sub-features

- Slow startup, overlapping imports, failed initialization and interrupted edits
- Clipboard permissions, delayed insertion and damaged board files
- Export limits, refused copies, cancelled pickers and failed writes

## How to get to it

Use a disposable profile and a fresh board for each failure. Start imports with **Open images**, right-click blank canvas space for **Paste**, use Ctrl+O for **Open board** and Ctrl+Shift+E for **Export image**. The suites hold image decoding and clipboard reads, inject failures and simulate file pickers. Use copies of saved boards for corruption checks.

## Driving it

```sh
node --test test/welcome.test.cjs test/dialog_lifecycle.test.cjs
node --test test/startup.test.cjs test/activity.test.cjs test/teardown.test.cjs .agents/skills/verify-gen-optimizer/restore.test.cjs
node --test test/history.test.cjs test/draft_tabs.test.cjs .agents/skills/verify-inktack/draft-recovery.test.cjs
node --test .agents/skills/verify-inktack/open-board.test.cjs .agents/skills/verify-inktack/drive.test.cjs
node --test test/board.test.cjs test/board_file.test.cjs test/image_board.test.cjs
node --test test/context_menu.test.cjs test/clipboard.test.cjs test/pending_paste.test.cjs
node --test test/export_image.test.cjs test/export_svg_image.test.cjs
node --test test/editor.test.cjs .agents/skills/verify-inktack/workflows.test.cjs
```

- **Slow or failed startup.** Import `test/fixtures/tile.png` and reload. Hold scripts, then image decoding. The loading line stays visible through both delays. **Opening InkTack** clears and **Main menu** appears when decoding finishes. Separately, make canvas initialization throw `Canvas unavailable` once. The alert **InkTack could not open.** replaces progress. Choose **Reload** to reach the welcome screen with `aria-busy` false.
- **Overlapping imports.** Start two separate imports of `tile.png`. Release the second decode first. Expect one layer, **Importing images** and `aria-busy` true. Release the first. Expect two layers, no progress bar and `aria-busy` false.
- **Leave during an edit.** Label a rectangle `Keep this edit` and dispatch a final `pagehide` while typing. The editor releases its paste and undo listeners. Reload to find one labeled layer. Separately, draw from (340, 160) to (460, 270). Drag the top left corner to (280, 110) and leave before releasing. Pointer capture ends. Reload restores the 120 × 110 rectangle at (340, 160).
- **Recover an unsaved draft.** Open two tabs on the same blank board. Draw a rectangle in A and a diamond in B. Undo and redo in B. Its single **Autosave paused** alert still offers **Save board** after 15 seconds. Save before reloading. Open the download in a fresh profile for the diamond. Reload B for the rectangle. With browser storage unavailable, undo and redo still work in memory.
- **Denied or missing clipboard access.** Type `Draft` and invoke **Paste** with read permission denied. Expect **Could not read the clipboard** and only Draft. Remove the read API and reopen the menu. Paste is disabled and **Select all** has focus. Make `getType()` reject with `NotFoundError` for SVG on an item with readable PNG and text. Expect one image. With only an unreadable PNG and `Roadmap`, **Paste image** reports no images while canvas **Paste** inserts editable text.
- **Delayed paste.** Resolve a clipboard read during a drag. Expect a warning and no paste. Start another read, open a saved board and undo the open before resolving the read. Expect a canvas change warning and no paste.
- **Invalid properties.** Enter `#1234` for Background and press Enter. Expect the field to report an invalid value.
- **Interrupted open and failed save.** Follow [the board retry checks](board-files.md). The first attempt must leave the original drawing intact. A retry should complete without a reload.
- **Damaged boards.** Try both rejection cases in [board files](board-files.md) and check the unchanged drawing and undo stack.
- **Oversized output.** At 5% draw from (340, 200) to (540, 360). Export **Canvas** at 3×. The size warning disables PNG copy and save. Switch to 1× to clear it.
- **Copy and encoding errors.** Select a 120 × 80 rectangle and choose **Transparent → 3× → Copy PNG**. Press Delete during the write and again after denying permission. Focus stays inside the dialog and the rectangle survives. Choose **Save PNG**. The 480 × 360 download matches the attempted copy byte for byte. A null encoder result shows **Could not create a PNG.** and leaves Save enabled. Deny **Copy SVG code** once and retry. Both attempts use the exact preview source.

## Gotchas

- A cached page keeps its listeners and history. Draw at x = 330, navigate away and use Back. Confirm `pageshow.persisted` is true. Undo, redo, select all, press Right and reload. The saved rectangle starts at x = 331. The restore suite uses real browser navigation. The teardown suite dispatches page events.
- A clipboard read that finishes [after pointer release](workflows.md) inserts once. If the read finishes with a layer menu open, Delete still targets the original layer. During text entry, type `part`, finish the read and type `two`. The editor retains focus and produces `parttwo`.
