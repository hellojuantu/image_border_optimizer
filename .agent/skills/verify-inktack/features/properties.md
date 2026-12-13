# Text and properties

Run from the repository root against a finished build. Start each check on a fresh canvas. Use Cmd for Ctrl on macOS.

```sh
.agent/skills/verify-inktack/check.cjs run text properties history
```

## Change width before another action

Draw a rectangle at 2 px and an ellipse at 4 px. Select both. The width presets show a mixed selection and **Custom width** opens an empty field marked **Mixed**. Try each action from that starting point.

| Action | Expected result |
| --- | --- |
| Type `8`, then click or tap **4 px**. Repeat with Shift+Tab and Enter. | Both shapes stay selected at 4 px. One Undo restores 2 and 4 px. No intermediate 8 px edit appears. |
| Type `12` and immediately click halfway along **Opacity**. | Both shapes have 12 px strokes at 50%. Undo restores 100% with both widths still 12 px. Undo again restores the original widths. |
| Give the shapes different opacities. Press Home or End on the mixed slider. | Both reach 0% or 100%, even if one already had that value. One Undo restores both original values. |

On a single 2 px rectangle, enter each width without pressing Enter first.

- Type `12`, press Shift+Tab to focus **4 px**, then Ctrl+D. Both the original and the offset copy have 12 px strokes. Undo removes the copy. Undo again restores 2 px.
- Type `8` and immediately drag the rectangle. Undo returns it to its original position at 8 px. A second Undo restores 2 px.
- Type `17`, open a saved board with Ctrl+O, then undo the import. The original rectangle still measures 17 px. Repeat with an immediate reload. Enter `25` and reload again. The last valid width survives. Check that Escape discards a valid edit and Enter preserves `1.005` exactly.
- Type `20` and save with Ctrl+S. Reopen the file to check the width. On a 120-unit horizontal line, type `20` and press Ctrl+Shift+E. The 1× preview and saved PNG both measure 160 × 60 pixels.

## Apply a style and check focus

1. Group an ellipse and a line. Draw a separate red rectangle with Mint fill, a dashed 6 px stroke and 50% opacity. Copy its style with Ctrl+Alt+C, then turn the rectangle blue. Select the group and press Ctrl+Alt+V. Both outlines take the original red style. Only the ellipse gets the fill. Undo once to restore the group. Repeat while locked or inside a width field. Neither attempt changes the group.
2. Focus **Stroke color** on a rectangle, press Enter, type `#123456` and press Enter again. Focus returns to the same button. Enter reopens the picker. Repeat with preset blue `#245dd1`. Cancel an edit with Escape and check that the previous color remains.
3. With forced colors enabled, choose Red and then Blue. Move focus and the pointer away each time. The selected swatch stays identifiable. In light and dark themes, select a solid and a dashed shape together. Tab between their mixed style buttons. The focus indicator must move while both buttons retain the mixed state.

## Edit text without losing the caret

- At 125% zoom, group free text with a labeled ellipse. Choose **Align text right**, then **Align text top**. Only the ellipse label moves to the top. Undo once. Both remain right-aligned and neither layer changes position.
- Double-click blank space at 150% zoom. The first line centers vertically on the pointer. Type `AB`, move left once, set **Text color** to `#abcdef` and confirm with Enter. Press Escape to return to the text, type `!` and finish with Escape. The layer reads `A!B`. Select the text and change font family. Typing replaces the selection.
- Double-click existing text and replace it with several lines including a blank line. During IME composition, Enter and Escape leave the editor open. Finish with Ctrl+Enter. Hover the Layers row and edit again using Enter without moving the pointer. The row and its tooltip must both show the new lines. Undo restores the previous text in one step.
- At 1280 × 400 and 150% zoom, start near the top and grow one line to eight. The editing hint hides before it covers text and returns when the text shrinks.
- With Text active, click a rectangle to edit its attached label. Alt-click inside it to create independent text. Move and rotate the shape. Only its label follows. Add a label to a short arrow, then lengthen the arrow. The label clears the arrowhead and centers on the longer shaft. Check the gap under the letters in the [export](export.md).
- Use the delayed clipboard in the history suite. Start **Paste** on blank space, type `part` in a new text layer, let the paste finish and type `two`. Expect `parttwo` and a separate pasted layer. Repeat with `18` pending in a rectangle’s width field. Focus stays in that field and Enter applies 18 px to the rectangle.
