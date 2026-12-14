# Main menu and canvas paper

## Sub-features

- Keyboard navigation, file commands and focus after dismissal
- Per-canvas background, grid visibility and undo

## How to get to it

Start on an empty board. Press R for **Rectangle**, then Tab to **Main menu** in the toolbar. Use the arrow keys to open it.

## Driving it

```sh
node --test test/file_menu.test.cjs test/board.test.cjs test/choice.test.cjs
node --test test/focus.test.cjs test/mobile.test.cjs
node --test --test-name-pattern='grid changes' .agent/skills/verify-inktack/workflows.test.cjs
```

1. Press Up to start on **GitHub**. Down wraps to **New canvas**. Tab reaches **Paste image**. End then Up reaches **Settings** because **Clear** is hidden. Escape returns focus to **Main menu** and leaves **Rectangle** active. Reopen with Down, press End then Tab and check the menu closes.
2. Choose **Open board**. The menu closes before the `.board` picker opens. Cancel and check the canvas stays empty. Open [Settings](settings.md) and press Escape. Focus should move into the dialog and back to the trigger.
3. Draw a rectangle, choose **New canvas**, then return to **Whiteboard.png** and select the rectangle. Open the menu with Up. Shift+Tab twice passes **Grid** and reaches **Background**. Press Enter, enter `#fdab23` in **Hex color** and press Escape. Focus returns to **Background** with white still selected.
4. Press Space, enter `#123456` and press Enter. Save a canvas PNG. Reopen the menu, focus **Grid** and press Space. Dots appear and the menu stays open. The selected rectangle keeps its graphite stroke. Compare a second canvas PNG with the first. The bytes should match. Check the white thumb at both ends of the switch in [both themes](theme.md).
5. In the light theme, switch to **Canvas 2.png**. Expect white paper without dots. Switch back and check the blue paper and dots. With **Grid** focused, Ctrl+Z closes the menu and removes only the dots. Undo again for white paper. Redo twice and reload to check both values persist.

## Gotchas

- On a disposable [two-canvas board](canvases.md) choose **Delete canvas**. **Cancel** starts focused. Press Escape to keep both rows. Repeat and confirm deletion. Press Ctrl+Z without clicking. The removed row should return even though its original button disappeared.
- With **Select** active, press R on **Grid**. The tool stays on **Select**. Enter toggles the grid. Clicking the canvas with a valid hex value commits it, while Escape inside the picker cancels it.
- At widths of 701, 700 and 320 px the menu starts 8 px below the trigger with left edges aligned. At 568 × 320 scroll to **GitHub** and open **Background**. The picker must fit onscreen. Closing the menu must also close the picker.
