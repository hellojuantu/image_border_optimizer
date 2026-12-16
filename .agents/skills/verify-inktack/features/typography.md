# Fonts and text alignment

## Sub-features

- Font families, size presets, fractional sizes and relative changes
- Caret and selection retention during formatting
- Horizontal alignment, container alignment and saved font details

## How to get to it

Press T, click blank space and type `AB`. Open **Properties** for **Font family**, **Font size** and **Text align**. Select a rectangle and press Enter to edit its label and reveal **Vertical align**. Free text and arrow labels have only horizontal alignment.

## Driving it

1. Move left once in `AB`, choose **L** and type `C`. Expect `ACB` at 28 px. Select all the characters, choose **Arial**, then **Red**. Type `Review`. It should replace the whole selection.
2. Type `12.05` one digit at a time in **Font size**. The zero must survive until the final digit. Set `34` and check that no preset is pressed. Enter `0` and press Escape. The field returns to 34 and focus returns to the text. Increase once to 35, decrease to 34, finish and reload. Reselect to verify 34 px Arial.
3. Group a 34 px System text layer, a Georgia rectangle label at **S** and an unlabeled diamond. The family reads **Mixed** and the size field is empty. **Increase font size** changes 34 and 16 to 35 and 17. Open the family list with Space. No option is selected. Choose **System** and verify both sizes remain distinct. **M** sets both to 20. Undo restores 35 and 17. The diamond never gains a label.
4. Enter `Longer line` and `M` on separate lines. Press End, choose **Align text right** and type another `M`. The short line reads `MM` at the right edge. Save and reopen the board. The right alignment stays selected.
5. At 125% zoom, group free text with a labeled ellipse. Choose **Align text right**, then **Align text top**. Only the ellipse label moves up. Undo once. Both remain right-aligned and both layer positions stay fixed.

```sh
node --test test/typography.test.cjs test/text_alignment.test.cjs
```

## Gotchas

- Align a rectangle label to the bottom right and rotate the rectangle a quarter turn clockwise. Reopen the label. Its text should stay near the rotated corner during editing and after commit. Reload and verify both alignment buttons remain pressed.
- In the release example, turn the selected shape red. Focus the canvas without changing the selection. Open and close its label unchanged with Enter then Escape. A single Undo must restore the blue stroke and leave Redo available.
- Use the import case in `typography.test.cjs` with `italic 700 27.5px "Open Sans", sans-serif`. Choose **XL** and save. Only the size should change to 36 px. Choose **Times New Roman** and save again. The font must retain italic, weight 700 and the quoted family. At 701 × 760 the controls must fit without horizontal scrolling.
