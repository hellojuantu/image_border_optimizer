# Stroke, fill and text colors

## Sub-features

- Five top picks, color families, shades, the eyedropper and HEX values
- Mixed selections, picker focus and forced colors
- Text caret recovery and canvas background changes

## How to get to it

Press R for **Rectangle** and open the last swatch under **Stroke** or **Background** in **Properties**. Press T and click blank space for **Text color**. Use **Main menu** → **Background** for the paper. On phones, open **Properties** to reach the swatches.

## Driving it

1. Open **Fill** on a new rectangle tool and press Enter without changing anything. Fill stays clear. Set **Stroke color** to `#112233`, choose **Fill Sky**, **Dashed** and 50% opacity, then draw. Export a PNG, reload and reselect. The controls and exported pixels should match. **Fill Clear** removes only the fill.
2. Focus **Stroke color** and press Enter. Type `#123456` in **Hex color** and press Enter. The same button regains focus. Press Enter to reopen, commit `#1971c2` and check that **Blue** is selected. Enter opens the picker again. Type `abcdef` and press Escape to retain blue.
3. Select a clear rectangle with a Graphite stroke and an ellipse with a red stroke and Mint fill. Both color buttons show split swatches and report **Mixed**. Open either picker. No color should be selected. Right or Down starts at **Clear**. Left or Up starts at **Red**. Undo the color change before continuing. Cancel `#365172` in **Stroke color**, then repeat with Enter. Only the outlines match. Undo restores the different strokes and Redo reapplies the color.
4. While editing `AB`, move left once. Set **Text color** to `#abcdef` and press Enter. Press Escape from the color button, type `!` and finish with Escape. The layer reads `A!B` in the new color.
5. On white paper open **Background**. Enter `#1234` and press Enter. The picker stays open and marks the field invalid. Click Yellow, press Shift+1 and confirm the first shade is `#fff9db`.
6. On a rectangle, open the stroke picker and press C, then Shift+2. Press Right Arrow to reach the third yellow shade, `#ffd43b`. Press W for white, then V for orange. Expect the third orange shade, `#ffa94d`. Drag a shade onto a top pick, reload and check that the slot retained the color. The background picks stay unchanged.
7. Press I in the color grid and move over a filled shape. Check the magnified center pixel and HEX value. Hold either mouse button, drag to a second color and release. The selection should use the second color without opening a menu. One undo restores the original. Repeat with Escape or window blur to cancel before release. On a phone, sampling hides the panels until you tap the canvas or **Cancel** (accessible name **Cancel picking**).
8. In both themes, focus **Hex code** and hover the eyedropper. The prefix, digits and button share one background. Select two digits and check that only those digits are highlighted. Type `zz` and check the outer border turns red. Enter `1e1e1e` and Tab to the eyedropper to check keyboard focus.

```sh
node --test test/color_navigation.test.cjs
node --test test/focus.test.cjs test/color_focus.test.cjs test/selection_style.test.cjs test/board.test.cjs test/mobile.test.cjs .agents/skills/editor-ui/layout.test.cjs
```

## Gotchas

- With the eyedropper active, press C and Shift+Tab. The picker should keep sampling without changing the drawing or moving focus to **Hex color**. Drag onto **Cancel** on a phone and release. The preview should disappear and Undo should still target the preceding edit.
- Type `abcdef` in the paper picker, start the eyedropper and resize the window. The paper should keep its original color. Repeat with window blur.
- At 538 × 674, open **Stroke color**. The picker sits 8 px to the left of **Properties**. Compare their corners, border and shadow in both themes. The picker should have the same thin outline as the panel. At 390 × 674 it opens below the row. Check that adding shades leaves the trigger visible.
- The eyedropper samples the drawing and paper in the original colors. The dark theme, grid, selection handles and temporary color preview do not affect the sample.
- Type `#abcdef` in **Background**, click the padding inside the picker and press Escape. The previous paper color and button focus must return. Repeat with a click outside on the board to commit the valid value.
- Enable forced colors and select **Red**, then **Blue**. Move the pointer and focus away after each choice. The selected swatch must remain distinguishable without hover or focus.
