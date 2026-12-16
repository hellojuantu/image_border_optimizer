# Export preview and selection

## Sub-features

- Choosing the current selection or the whole board
- Committing edits, keeping focus and preserving the drawing shown in the preview

## How to get to it

At 100% zoom draw rectangles from (330, 240) to (410, 300) and (650, 240) to (770, 320). Keep the second selected. Try **Export**, **Main menu → Export image**, right-click **Export selection…** and Ctrl/Cmd+Shift+E. Press Escape between attempts.

## Driving it

```sh
node --test test/export_image.test.cjs test/commit.test.cjs test/find.test.cjs test/context_menu.test.cjs .agents/skills/verify-inktack/workflows.test.cjs
.agents/skills/verify-inktack/check.cjs drive press r drag 350 200 500 300 press Control+Shift+e expect dialog 'Export image' snapshot download 'Save PNG'
```

The drive command uses a single 150 × 100 rectangle. Its padded PNG should measure 190 × 140 px. Use the two rectangles above for the area checks.

1. Each entry opens **Selection**. The default scale follows the display resolution. Set 1× and expect 160 × 120 px. Switch to **Canvas** for 480 × 120 px. Close, click empty paper and reopen. **Canvas** is active and **Selection** is disabled. Escape returns to drawing.
2. Press the shortcut from the main, zoom and context menus. Each menu closes as the preview opens. Repeat with focus on a theme radio and in **Find on canvas**.
3. On a fresh canvas draw a 120 px horizontal line. Select **4 px** in **Stroke width** and press the export shortcut. At 1× the preview and saved [PNG](png.md) both measure 160 × 44 px.
4. Select a 180 × 110 rectangle. **Export** defaults to **Selection**. Choose **Canvas**. No batch controls should appear.
5. Create **Review one** then **Review two** as separate text layers. [Find](find.md) `review`, press Enter to move from **Review two** to **Review one**, then Tab to **Previous match**. Press Ctrl/Cmd+Shift+E and save [SVG](svg.md). Its only text is **Review one** and focus returns to the canvas.
6. At 320 × 568 check that the preview, dimensions and actions fit. Switch to SVG and back to verify the PNG scale remains selected.

## Gotchas

- While editing a title, press Ctrl+Shift+E. The preview must include the latest text.
- Use [Save board](board-files.md) to verify that layers remain editable after reopening.
