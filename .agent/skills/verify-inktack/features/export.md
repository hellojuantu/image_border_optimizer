# Export

```sh
.agent/skills/verify-inktack/check.cjs run export svg
```

## Which drawing opens?

- Draw two different shapes. Select one and try **Export**, **Main menu → Export image**, right-click **Export selection** and **Ctrl/Cmd+Shift+E** from Find or a menu. Each opens **Selection**. Clear the selection and expect **Canvas**.
- Type 20 in **Stroke width** on a 120 px horizontal line. Use the shortcut before blurring. At 1× the preview and downloaded PNG should both measure 160 × 60.
- Select a diamond on a second canvas. Use **Export canvas** on the first row without activating it. Save or copy the whole first canvas. Check its dimensions and filename on save. The diamond should remain selected on the second canvas.
- Use [Find](navigation.md) to switch from **Review two** to **Review one**. Tab to **Previous match** and press Ctrl+Shift+E. Save SVG. Its only text should be **Review one**. Focus returns to the canvas.

## Inspect the files

- In the [editor proof](../SKILL.md#proof), find **Publish** offscreen in **Release flow**. Compare `selection-preview.png` with `selection.png` in both themes. Expect a 460 × 248 transparent 2× PNG with green stroke and pale fill. Open `selection.svg` independently. Expect one rectangle and selectable text in a 230 × 124 viewBox.
- Switch PNG → SVG → PNG at fractional display resolution. The chosen scale should return. At 320 px wide, a long name must leave both dimensions visible.
- Compare rotated labels, overhanging glyphs, multiline text and imported pen strokes outside their nominal bounds. Check cropped edges at 3× and decode the embedded SVG image for discarded pixels. A clip path can hide retained content.
- Set a distant image to 0% opacity. Canvas export should fit the remaining artwork. Check that the SVG contains no image data from the invisible layer.

## All canvases and delayed failures

- Give two canvases the same name. Try **All** in both formats with ZIP and folder output under **Settings → Export mode**. Copy disappears. Check order, numbered duplicates, extensions and transparency. Existing files must survive.
- In [workflows](README.md#across-features), enable numbered names and reload. Select the second canvas’s ellipse. Export the first row. The rectangle in `1.svg` must match the first ZIP entry byte for byte. The ellipse belongs in `2.svg` and stays selected.
- Cancel **Save files**. The dialog stays open with no download or success message. Retry in a folder containing a file and a directory with the proposed names. Both originals survive and the new files get a ` (2)` suffix.
- Oversize one inactive canvas or embedded SVG image. From either row, **All** must block saving before any write. Reduce PNG scale or return to a valid canvas to clear the error.
- Delay encoding, close the preview and delete the source. Check the original PNG name and the later ZIP entries against the captured artwork.
- Deny clipboard access and retry with the same options. Cancel the picker and expect no download. Fail a ZIP or folder write after closing the dialog. Expect a visible error, no success message and a responsive editor.

The suites simulate pickers and clipboard access. For native verification, inspect files in a disposable folder. Use [Save board](canvases.md) to verify editability.
