# Stroke width, pattern, edges and opacity

## Sub-features

- Three line widths, stroke patterns and mixed selections
- Sharp and round corners on rectangles, diamonds and images
- Layer order, alignment and selection actions

## How to get to it

Draw a rectangle at 2 px and an ellipse at 4 px on an empty canvas. Select both with Ctrl+A. In **Properties**, the 2 px and 4 px buttons both indicate mixed values. The width row offers only 1, 2 and 4 px.

## Driving it

1. Click **4 px**. Both layers should stay selected and have a 4 px stroke. Undo restores the original widths. Reselect and repeat with touch and keyboard.
2. With the pair selected, choose **1 px** and click the midpoint of **Opacity**. Undo restores 100% at 1 px. Undo again restores the original widths.
3. Set the rectangle to 45% and the ellipse to 0%. Select both and press Home on **Opacity**. Repeat with 100% and End, then 50% and a midpoint click. Both layers take the requested value. Undo restores their individual values.
4. Select a rectangle and a diamond with an ellipse. Choose **Round** under **Edges**. Only the rectangle and diamond change. Verify the curved corners in PNG and SVG, then save and reopen the board. **Sharp** restores the corners.
5. Select an ellipse above a rectangle. Use **Send to back** and **Bring forward** under **Layers**. Check the order in **Canvas objects** after each move. Select both and use **Group**, **Duplicate**, **Lock**, **Unlock**, **Ungroup** and **Delete** in **Actions**. Undo restores the two deleted copies.
6. Choose **4 px** and immediately move a rectangle. Undo restores its position at 4 px. A second Undo restores its original width. Repeat the width change and reload. The new width should persist.

```sh
node --test test/selection_route.test.cjs
node --test test/alignment.test.cjs test/selection_style.test.cjs test/width_commit.test.cjs test/commit.test.cjs test/pending_paste.test.cjs test/color_focus.test.cjs test/board_file.test.cjs test/export_svg.test.cjs
```

## Gotchas

- Selecting an image's active width again removes its border. An image starts without a border.
- Select a solid and a dashed shape. In light and dark themes, Tab and Shift+Tab between **Solid** and **Dashed**. Focus must move while both buttons still report mixed.
- Only closed shapes gain fill. A line takes the stroke and opacity. Free text takes only the color. Locking a group hides the editable rows.
