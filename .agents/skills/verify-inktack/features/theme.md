# Display theme

## Sub-features

- System appearance, keyboard selection and saved overrides
- Canvas and minimap colors, image fidelity and export consistency

## How to get to it

Open **Main menu → Theme** in a fresh profile. **System** should be selected. Tab into the radio group and leave the menu open while changing the operating system appearance.

## Driving it

```sh
node --test test/theme.test.cjs test/focus.test.cjs test/board.test.cjs
node --test test/file_menu.test.cjs test/context_menu.test.cjs
node --test .agents/skills/editor-ui/layout.test.cjs
```

1. Change the system appearance from light to dark. The editor follows immediately. From **System** press Right to wrap to **Light**, then Right again for **Dark**. Escape closes the menu and focuses its trigger. Change the system to light and reload. The editor should stay dark. Choose **System** to return to light and verify another live system change. **Undo** should still be disabled.
2. In **Light** insert `test/fixtures/tile.png`, draw a graphite rectangle over it and open **Minimap**. Save the board and export the whole canvas as PNG and SVG. Switch to **Dark**. On browsers with canvas filters the paper and minimap darken and the stroke lightens. The tile retains its colors. Repeat all three downloads with identical options and compare each pair byte for byte.
3. Focus a theme radio on separate menu visits. Ctrl+Z should close the menu and remove the rectangle, leaving the tile. Ctrl+Y restores the rectangle. Ctrl+F focuses canvas search. Ctrl+Shift+E opens **Export image**. Check the menu closes each time.
4. In both appearances open the zoom menu with Down and press Escape. Focus returns to the zoom button without a lingering outline. Tab then Shift+Tab should show keyboard focus again.

## Gotchas

- In each theme, focus **Font size** and the phone's **Zoom percentage**. The outline should enclose the whole control, including the step buttons or percentage sign. **Find on canvas** and the image link **URL** field should keep their fill as focus moves. Submit an invalid URL to check the error border.
- Block local storage before opening the editor. **Light** and **Dark** should still work for the session. Browsers without canvas filter support keep the original paper and ink together on canvases containing images.
- At widths of 1280, 701, 390 and 320 px check that **Theme** and [Background](main-menu.md) have equal control sizes, aligned labels and an 8 px gap between rows. Check both grid thumb positions in each appearance.
- Open **Release flow** at 1280 × 500 and scroll to the bottom of the inspector. Check the action buttons in both themes. In forced colors check that the scrollbar remains visible.
