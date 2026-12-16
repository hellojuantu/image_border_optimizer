# InkTack editor integration

## Sub-features

- Follow startup and overlapping image imports through the workspace busy state.
- Track focus, selection and the text caret across toolbar and layer updates.
- Switch themes, filter example previews and navigate layers on a phone.

## How to get to it

Use the [matching production build](../SKILL.md#launch). The [editor fixture](../../../../test-support/editor.cjs) serves local `dist` files in a fresh browser context. Start on the empty board for **Browse examples**. With an existing drawing, open **Main menu** and choose **Examples**. Theme, Background and Grid are in the same menu.

## Driving it

Run from the repository root. Use the separate [keyboard recording](../SKILL.md#drive) for the layer focus trace.

```sh
node --test test/startup.test.cjs test/activity.test.cjs test/welcome.test.cjs
node --test test/file_menu.test.cjs test/focus.test.cjs test/keyed_layers.test.cjs
node --test test/board.test.cjs test/typography.test.cjs test/theme.test.cjs
node --test test/examples.test.cjs test/mobile.test.cjs
```

1. Use a fresh fixture for each of the following three cases. Save a board containing an image and delay decoding on reload. The loading line stays visible until the restored board is ready. In the second fixture import two images and finish the second first. **Importing images** stays visible until both finish. In the third fixture fail canvas startup once and use **Reload** in the alert to return to the welcome screen.
2. Press R on an empty board. The hints disappear before drawing. Focus **Main menu** and press ArrowUp, ArrowDown and Tab. Expect **GitHub**, **Paste image** and **Open board** in order. Escape returns focus to the trigger with Rectangle still active.
3. Try both **Bring forward** and **Send backward** with each menu key, Shift+F10 and ContextMenu. For each case, draw a rectangle with R and an ellipse with O. From the canvas, press Tab to focus Ellipse. For **Bring forward**, press ArrowDown to focus Rectangle first. Open the menu and choose the move. The original button keeps focus in its new position, first for Rectangle or last for Ellipse. Reopen **Layer actions** with the same key and press Escape. The same button stays focused and pressed. Reload and check that Rectangle still precedes Ellipse.
4. With a rectangle selected, set Background to `#123456` and toggle Grid with Space. The selection stays on Rectangle. Undo once to remove the grid and again to restore white. In a fresh text edit, type `AB`, move between the letters, choose **L** and type `C`. Expect `ACB` at size 28.
5. Start with a dark OS theme. From **System**, press ArrowRight twice to select **Light** then **Dark**. Escape returns focus to **Main menu**. Change the OS to light and reload. Dark stays selected. Choose System and check that the editor follows the next OS change without adding an undo step.
6. Open `?examples` at 320 × 568. Press Enter on **Planning**, **Design**, **Systems** and **Data**. Expect 9, 8, 8 and 8 links respectively. Each filter stays focused and pressed. Scroll through the previews, return to **All** and verify the first canvas is the original node. Closing disconnects the observer once while the grid is still connected.
7. Disable `IntersectionObserver` before loading the editor. Open **Browse examples** and choose **Release flow** from the fallback links. Expect eight layers. In a fresh context, open `?demo=release`, delete one layer, reopen **Examples** and press Escape. The demo stays open with seven layers and Undo restores eight.
8. Draw a rectangle on the primary board. In the `carbon-12` example, replace all layers with one ellipse. Visit `meeting-format` and return to `carbon-12`. Expect only the ellipse. Choose **My board** to recover the original rectangle.
9. On a phone, choose **More tools** then **Ellipse** and draw. Select **Red** in **Properties**. Dismiss Properties, tap the ellipse outline and reopen Properties. Expect stroke color `#e03131`. Tap **Undo** twice to remove the ellipse and **Redo** once to bring it back.

## Gotchas

- Compare node identity before reload. After reload, compare the saved order. The [recording helper](../focus.cjs) captures both stages.
- Dark mode changes the displayed ink and minimap. Inserted image pixels, saved board data and PNG bytes should stay identical. With storage blocked, check switching within the page.
- Gallery previews load as cards approach the viewport. Filtering keeps the observer alive. Reloading an empty demo restores its original drawing.
