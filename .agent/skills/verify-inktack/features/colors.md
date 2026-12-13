# Stroke, fill and text colors

## Sub-features

- Preset swatches, custom HEX values and transparent fill
- Mixed selections, picker focus and forced colors
- Text caret recovery and canvas background changes

## How to get to it

Press R for **Rectangle** and open **Stroke color** or **Fill** in **Properties**. Press T and click blank space for **Text color**. Use **Main menu** → **Background** for the paper. On phones, open **Properties** to reach the swatches.

## Driving it

1. Open **Fill** on a new rectangle tool and press Enter without changing anything. Fill stays clear. Set **Stroke color** to `#112233`, choose **Fill Sky**, **Dashed** and 50% opacity, then draw. Export a PNG, reload and reselect. The controls and exported pixels should match. **Fill Clear** removes only the fill.
2. Focus **Stroke color** and press Enter. Type `#123456` in **Hex color** and press Enter. The same button regains focus. Press Enter to reopen, commit `#245dd1` and check that **Blue** is selected. Enter opens the picker again. Type `abcdef` and press Escape to retain blue.
3. Select a clear rectangle with a Graphite stroke and an ellipse with a red stroke and Mint fill. Both color buttons show split swatches and report **Mixed**. Cancel `#365172` in **Stroke color**, then repeat with Enter. Only the outlines match. Undo restores the different strokes and Redo reapplies the color.
4. While editing `AB`, move left once. Set **Text color** to `#abcdef` and press Enter. Press Escape from the color button, type `!` and finish with Escape. The layer reads `A!B` in the new color.
5. On white paper open **Background**. Enter `#1234` and press Enter. The picker stays open and marks the field invalid. Click the center of **Saturation and brightness** for `#804040`. Press Right Arrow to increase saturation, then Enter. The paper takes the adjusted color.

```sh
node --test test/color_focus.test.cjs test/selection_style.test.cjs test/board.test.cjs
```

## Gotchas

- Type `#abcdef` in **Background**, click the padding inside the picker and press Escape. The previous paper color and button focus must return. Repeat with a click outside on the board to commit the valid value.
- Enable forced colors and select **Red**, then **Blue**. Move the pointer and focus away after each choice. The selected swatch must remain distinguishable without hover or focus.
