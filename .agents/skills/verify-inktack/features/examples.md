# Examples and separate demo drafts

## Sub-features

- Gallery filters, previews, direct links and keyboard focus
- Independent edits, reload after clearing and editable board downloads

## How to get to it

Choose **Browse examples** on **Getting started**, use **Main menu → Examples** while editing, or open `?examples` directly. Use the same profile and origin to switch drawings. Start each independent scenario with a fresh profile.

## Driving it

```sh
node --test .agents/skills/editor-ui/readme.test.cjs
node --test test/examples.test.cjs .agents/skills/verify-inktack/gallery.test.cjs
.agents/skills/verify-inktack/check.cjs drive activate link 'Browse examples' activate link 'Release flow' expect button Prototype press Control+f fill searchbox 'Find on canvas' Publish see '1 of 1' press Control+Shift+e click SVG download 'Save SVG'
```

The drive command opens **Release flow** in a new profile, finds **Publish** and saves just that shape as a 230 × 124 SVG.

1. At 320 × 568 check **All** for 33 unique links without horizontal overflow. Press Enter on **Planning** for nine cards, then **Design**, **Systems** and **Data** for eight each. Focus stays on the pressed filter. Scroll each list to see the previews draw. Return to **All** and check the first preview again.
2. On **My board** draw a rectangle labeled `Primary`. Use **Main menu → Examples** to open **Release flow** in the same tab. Expect `?demo=release`, eight layers and **Prototype** selected. Delete the selected layer, open **Main menu → Examples**, then press Escape. Seven layers remain. Undo restores eight.
3. Reselect **Prototype** and delete it again. Switch to another example through **Main menu → Examples** and add an ellipse labeled `Demo`. Revisit both drawings. Expect seven layers in **Release flow** and the `Demo` ellipse only in the other drawing. **Main menu → My board** returns to the primary draft. Verify the original `Primary` rectangle remains and revisit both examples to check that neither acquired the rectangle.
4. In a fresh profile open **Release flow** and record the selected layer and zoom, turn off **Grid**, zoom in and choose **Clear**. Undo restores the layers and Redo empties the canvas. Reload for the original layers, selection, grid and zoom with **Undo** disabled.
5. In a fresh **Release flow**, select the **Yes** arrow. Its handles sit just outside **Ready?** and **Publish**. Check both labels for stray circles or dashed guides. Move **Publish** and confirm the arrow follows its left edge.
6. For every gallery link check the tab title and suggested download name. Use **Save board**, then [open the download](board-files.md) in a fresh profile. Compare the paper and all layers in order, including bindings and group IDs.
7. Compare both [README](../../../../README.md) images with **Release flow** at 1344 × 984. Open the direct link and the gallery in separate fresh profiles. Check that **Prototype** is selected and the right inspector shows **Layers** and **Actions** in full. Follow the [screenshot update steps](../../editor-ui/SKILL.md#readme-screenshots) if the UI changed.

## Gotchas

- If preview observation fails, the plain links must still open their drawings. The examples suite disables `IntersectionObserver` to exercise this fallback. Close the gallery, restore observation and reopen it in the same tab. Scroll to **Release flow** and check for drawing pixels before opening its eight layers.
- Count the gallery subtests by drawing name. TAP also counts their parent.
