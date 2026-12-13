# Export settings

## Sub-features

- Export mode, file naming and resolution
- List navigation, saving, cancellation and recovery from storage errors

## How to get to it

Choose **Main menu → Settings** in a fresh profile. Focus moves into the dialog. Expect exactly three fields with **ZIP archive**, **Canvas names** and **Display resolution** selected.

## Driving it

```sh
node --test test/choice.test.cjs test/editor.test.cjs
node --test test/file_menu.test.cjs test/mobile.test.cjs test/export_batch.test.cjs
```

1. Focus **Export mode**. Press Space then End to highlight **Separate files**. Escape closes only the list and leaves **ZIP archive** selected. Reopen, press Home, Down and Enter. Reopen once more to check **Separate files** is selected. Tab closes the list and focuses **File names**. Choose **Cancel** and reopen to confirm all defaults.
2. Draw a rectangle on the first canvas and an ellipse on the second. Set **File names** to **Numbered (1, 2, …)**. Save, reload and export **All** as PNG. Open the ZIP and check that `1.png` contains the rectangle and `2.png` the ellipse.
3. Save **Separate files**, reload and export **All** again. Cancel the folder picker. The preview should stay open with no download. Retry in an empty folder and check for both PNGs. In a browser without folder access expect a ZIP.
4. On a 2× display draw a 110 × 75 rectangle at 100% zoom on a fresh canvas. Set zoom to 80% and keep the rectangle selected. Save **1× resolution**. The default PNG should shrink from 300 × 230 to 150 × 115 immediately. Switching back restores the larger dimensions. Selection and zoom should survive both saves.
5. In a fresh profile change both **Export mode** and **File names**. Simulate a rejected write to `EXPORT_IMAGE_RULE` after `EXPORT_MODE` succeeds. Save should leave the dialog open with a storage error. Close and reopen to verify both original values.

## Gotchas

- At 760 × 280 open **Resolution** and click **1× resolution**. Every option must be reachable. At 760 × 220 scroll **Export mode** out of view with its list open. The list should disappear. At 320 × 570 both actions should stay visible and match the field height on touch.
- Escape with all lists closed dismisses the dialog and returns focus to **Main menu**. See [batch export](batch-export.md) for delayed writes and naming collisions and [PNG](png.md) for fractional scales.
