# Export preview and selection

## Sub-features

- Choosing the current selection, the whole canvas or another canvas by name
- Committing edits, keeping focus and preserving the drawing shown in the preview

## How to get to it

At 100% zoom draw rectangles from (330, 240) to (410, 300) and (650, 240) to (770, 320). Keep the second selected. Try **Export**, **Main menu → Export image**, right-click **Export selection…** and Ctrl/Cmd+Shift+E. Press Escape between attempts.

## Driving it

```sh
node --test test/export_image.test.cjs test/commit.test.cjs test/find.test.cjs test/context_menu.test.cjs .agent/skills/verify-inktack/workflows.test.cjs
node --test .agent/skills/verify-inktack/export-retry.test.cjs
.agent/skills/verify-inktack/check.cjs drive press r drag 350 200 500 300 press Control+Shift+e expect dialog 'Export image' snapshot download 'Save PNG'
```

The drive command uses a single 150 × 100 rectangle. Its padded PNG should measure 190 × 140 px. Use the two rectangles above for the area checks.

1. Each entry opens **Selection** at 160 × 120 px at 1×. Switch to **Canvas** for 480 × 120 px. Close, click empty paper and reopen. **Canvas** is active and **Selection** is disabled. Escape returns to drawing.
2. Press the shortcut from the main, zoom and context menus. Each menu closes as the preview opens. Repeat with focus on a theme radio and in **Find on canvas**.
3. On a fresh canvas draw a 120 px horizontal line. Type `20` in **Stroke width** and press the shortcut before leaving the field. At 1× the preview and saved [PNG](png.md) both measure 160 × 60 px.
4. On a new board draw a 180 × 110 rectangle. Use **Export canvas** on its row. **Canvas** opens with **Selection** available and **All** hidden. Add a second canvas and select a diamond there. Export the first row again. Expect **Whiteboard · 220 × 150 px** at 1× and disabled **Selection**. Save `Whiteboard.svg` and repeat with **Copy PNG**. Both outputs contain only the rectangle. The diamond stays selected on the second canvas. Set its opacity to 42 and reselect it to verify the inspector still works.
5. Create **Review one** then **Review two** as separate text layers. [Find](find.md) `review`, press Enter to move from **Review two** to **Review one**, then Tab to **Previous match**. Press Ctrl/Cmd+Shift+E and save [SVG](svg.md). Its only text is **Review one** and focus returns to the canvas.
6. Name an empty second canvas `Customer onboarding plan - archived marketing designs`. At 320 × 568 check that both dimensions remain visible at 1× and 2×, first 1000 × 800 px then 2000 × 1600 px. Check that [All](batch-export.md) still fits. On a 120 × 80 rectangle switch from PNG at 3× to SVG and back at 750 × 375 and 320 × 568. All controls stay visible as the size changes from 480 × 360 to 160 × 120 and back.

## Gotchas

- Edit a title and switch canvases while typing. Export the original row and check the revised title. Separately, finish a delayed paste of `Later` after opening the preview. The layer appears in the editor and stays out of that download.
- Use [Save board](board-files.md) to verify that layers remain editable after reopening.
