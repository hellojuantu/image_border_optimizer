# Free text and attached labels

## Sub-features

- Inline editing, blank lines, IME composition and layer names after commit
- Label attachment, duplication, wrapping and rotation
- Arrow label placement and gaps in the shaft

## How to get to it

Double-click blank space in **Select** or press T and click to start free text. Double-click existing text or select its layer and press Enter to edit. With **Text** active, click a shape for its label or Alt-click inside for separate text. Escape or Ctrl+Enter finishes editing. Use Cmd+Enter on macOS.

## Driving it

1. At 150% zoom, double-click blank space. The pointer should sit vertically halfway down the first line. Choose **L**, type `First` and add a second line `Second`. Finish and reopen with Enter. The first line stays anchored and selection handles stay out of the editor.
2. Create a separate `Initial text` layer and finish editing. Double-click it. Type `First`, press Enter then Shift+Enter, type `Last`, press Enter and finish with Ctrl+Enter. The layer title retains the empty middle line and trailing newline. Undo once restores `Initial text`. Redo, select the text on the canvas and press Enter without moving the pointer. Replace the text with `New` and `Name` on separate lines. Finish and check the accessible object name and the saved text.
3. Start Japanese IME composition with `ka`. Try Enter, Escape and Ctrl+Enter during separate compositions. The editor must remain open while the IME handles each key. Commit `かな` through the IME, then press Ctrl+Enter. Expect one layer named `かな`.
4. Double-click a rectangle, diamond, ellipse or arrow and enter `Plan`. Reopen with Enter and replace it with `Review`. The same layer changes name. Clear the label and finish. The original shape name returns.
5. Give a rectangle a red label and reload while editing. Check that the label survives, the outline remains Graphite and the PNG includes red lettering. Press T and Alt-click inside the rectangle to add separate text, then move and rotate the rectangle. Only its label follows. Duplicate the rectangle with Ctrl+D and rename the copy’s label. Undo and Redo must leave the original untouched.
6. Label an 80-unit rightward arrow `Yes`. The text sits above both wings and opens on double-click. Check that the PNG includes the whole label. Repeat on an upward arrow for a label to the right. Lengthen the horizontal arrow to 300 units and check that the label centers on the shaft.
7. With **Lock tool** off, type `ABC` beside a filled rectangle. Drag the rectangle without leaving the editor first. Undo restores its position and a second Undo removes the text. Repeat with a click instead. The text commits and nothing is selected. While editing a shape label, drag the free text quickly. The label commits and the text moves by the full drag distance.

```sh
node --test test/text_editing.test.cjs test/text_next_drag.test.cjs test/shape_label.test.cjs test/arrow_labels.test.cjs test/arrow_label_gap.test.cjs test/color_focus.test.cjs test/pending_paste.test.cjs
node --test .agents/skills/verify-inktack/label-position.test.cjs
```

## Gotchas

- Paste `New`, a blank line and `Name` into free text and a rectangle label. Repeat by typing `New`, pressing Enter and pasting a line break followed by `Name`. Finish with Escape and reload. Select each object and press Enter. Both editors should show exactly three lines.
- Edit a rectangle label inside a group. Type `Label`, press and hold on a sibling, type `XYZ`, then drag the sibling and release. Undo once. The sibling should return to its original position and the label should read `LabelXYZ`. Undo again to remove the new label.
- At 200% zoom, simulate a browser double-click on blank paper. Two clicks 35 screen pixels apart open the text editor. A 30-pixel horizontal and 20-pixel vertical offset exceeds the limit.
- At 1280 × 400 and 150% zoom, type near the top. Grow one line to eight, then shrink to one. The editing hint hides before covering text, returns below the shorter text and disappears on finish. Wrap `Awaiting review and approval` in a rectangle and check that the letters shift by at most two pixels on commit.
- On paper colored `#aaddcc`, cross a vertical line with a long horizontal arrow. Type two capital I characters separated by twelve spaces as its label. Only the shaft should disappear under the text. The crossing line and paper remain visible. Check the dark minimap and [export](export.md) from another active canvas.
- In the delayed clipboard case in `pending_paste.test.cjs`, choose **Paste** on blank space. Start free text, type `part`, release the paste and type `two`. Finish and expect separate `parttwo` and `Late paste` layers. Undo restores `part`. Another Undo removes only the paste.
