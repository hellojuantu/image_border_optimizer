# Copy and paste style

## Sub-features

- Shared style clipboard for layer menus and keyboard shortcuts
- Stroke, fill and opacity transfer across groups
- Label typography, image borders and incompatible targets

## How to get to it

Select a source and press Ctrl+Alt+C for **Copy style**. Select the destination and press Ctrl+Alt+V for **Paste style**. On macOS use Cmd+Option+C and Cmd+Option+V. Right-click a layer or press Shift+F10 on its focused object button for the same actions.

## Driving it

1. In a fresh session draw a 2 px ellipse and a 4 px rectangle. Open the rectangle menu with Shift+F10. **Paste style** is disabled. Press End, Up and Enter to copy. Focus returns to the object button. Select the ellipse and paste by shortcut. Undo should take it from 4 px to 2 px. Change the rectangle to 1 px, copy by shortcut and paste from the ellipse menu. Check for 1 px.
2. Group an ellipse and a line with Ctrl+G. Draw a separate red rectangle with **Fill Mint**, a dashed 4 px stroke and 50% opacity. Copy its style, then turn it blue. Paste onto the group. Both outlines become red, dashed and 4 px at 50%. Only the ellipse gains Mint fill. Undo once restores the whole group. Redo reapplies the snapshot and the source stays blue.
3. Group free text `Heading`, an arrow labeled `Arrow` and an ellipse labeled `Target`. Add a rectangle last and edit its label `Source`. Choose **Red**, **L**, **Align text right** and **Align text bottom**. Finish editing, select all and copy with the rectangle at the front of the stack. Paste onto the group alone. All three texts become red, 28 px and right-aligned. Only the ellipse label moves to the bottom. Wording and layer positions stay unchanged.
4. Insert `test/fixtures/tile.png`, leave its border at zero and choose **Blue**. Copy its style onto a 2 px line. The line turns blue and keeps its width.

```sh
node --test test/style_clipboard.test.cjs test/context_menu.test.cjs
node --test .agents/skills/verify-inktack/style-transfer.test.cjs
```

## Gotchas

- Before pasting the red style, lock the target group with Ctrl+Shift+L and try the shortcut. Unlock it and repeat with focus in the **Hex color** field. Neither attempt should change the group. Return focus to the canvas before retrying.
- Open a layer menu and press either style shortcut. The menu should close and focus should return to the invoking object.
- Give the image a 1 px border and 0% opacity. Paste its style onto a 2 px line at 100% opacity. Expect a 1 px line at 100% opacity. Check this separately from the zero-width case.
