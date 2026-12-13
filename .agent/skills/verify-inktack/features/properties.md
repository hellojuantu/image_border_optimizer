# Stroke width, pattern and opacity

## Sub-features

- Preset and custom widths, mixed values and numeric validation
- Group styling, opacity endpoints and keyboard focus
- Pending widths across selection changes, history, save and export

## How to get to it

Draw a rectangle at 2 px and an ellipse at 4 px on an empty canvas. Select both with Ctrl+A. In **Properties**, both width presets indicate a mixed selection. Open **Custom width**. The empty **Stroke width** field shows **Mixed**.

## Driving it

Start each row with the original pair at 100% opacity. Leave the number unconfirmed before the next action.

| Action | Expected result |
| --- | --- |
| Type `8` and click **4 px**. Repeat by tapping, then by pressing Shift+Tab and Enter. | Both stay selected at 4 px. The custom button title shows 4 px. One Undo restores 2 and 4 px without stopping at 8 px. |
| Type `12` and click the midpoint of **Opacity**. | Both reach 12 px and 50%. Undo restores 100% at 12 px. Undo again restores the different widths. |
| Set the rectangle to 45% and the ellipse to 0%. Select both and press Home on **Opacity**. Repeat with 100% and End, then 50% and a midpoint click. | Both take the requested value even when the first layer already has it. Undo restores the two original values. |

For the next four checks start with a single 2 px rectangle. Leave the typed width unconfirmed.

- Type `12`, press Shift+Tab to focus **4 px**, then Ctrl+D. The offset copy and original both measure 12 px. Undo removes the copy, then restores 2 px. Repeat with Right Arrow to move one unit instead of duplicating.
- Type `8` and immediately drag the rectangle. Undo restores its position at 8 px. A second Undo restores 2 px.
- Type `17`, open a saved board with Ctrl+O and undo the import. Check for 17 px. Repeat with an immediate reload. Type `25` and reload again. The width stays at 17 px.
- Type `20`, save with Ctrl+S and reopen the file. Expect 20 px. Draw a 120-unit horizontal line and set its width to 2 px. Type `20` and press Ctrl+Shift+E. The 1× preview and saved PNG must both measure 160 × 60 pixels.

Return to the rectangle and ellipse from the table. Group the pair with a line and free text. Apply **Blue**, **Fill Sky**, **4 px**, **Dotted** and 61% opacity. Only the closed shapes gain fill. The line takes the stroke and opacity. Free text takes only the color. Reload, reselect and lock the group. The editable rows disappear and unlocking restores the same values.

```sh
node --test test/selection_style.test.cjs test/width_commit.test.cjs test/commit.test.cjs test/pending_paste.test.cjs test/color_focus.test.cjs
```

## Gotchas

- On a 4 px shape, Escape after `12` and Enter after `25` must both retain 4 px. Enter after `1.005` preserves every digit on reopening. One Undo returns to 4 px.
- Select a solid and a dashed shape. In light and dark themes, Tab and Shift+Tab between **Solid** and **Dashed**. Focus must move while both buttons still report mixed.
- With the delayed clipboard in `pending_paste.test.cjs`, start **Paste** on blank space, reselect the rectangle and type `18`. Release the paste. Focus must stay in the field and Enter must apply 18 px to the original rectangle.
