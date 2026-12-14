# Zoom and pan

## Sub-features

- Zoom around the pointer, fit the drawing or enlarge a selection
- Pan with Hand, Space, the wheel or two fingers
- Keep independent views across canvas switches, resizing and reload

## How to get to it

On a blank desktop board open the **100%** menu beside **Minimap**. Press H for **Hand** or hold Space while dragging with a drawing tool active. At 390 × 844 the zoom buttons, percentage field and **Fit** appear inline.

## Driving it

```sh
node --test test/zoom_menu.test.cjs test/history_navigation.test.cjs test/viewport.test.cjs test/touch.test.cjs
node --test test/board.test.cjs test/canvas_frames.test.cjs test/edges.test.cjs
```

1. Check that **Zoom to selection** is disabled. Choose **Zoom in** for 125%. Reopen the menu and press End to focus **Reset zoom**. Escape closes the menu and focuses the percentage button. Shift+0 restores 100% and Undo stays disabled.
2. Draw a filled 160 × 90 rectangle. Shift+2 centers it and enlarges it above 100%. Shift+1 fits the whole drawing at 100%. Repeat Shift+2, open the stroke picker, focus **Hex color** and press Shift+0. Zoom stays unchanged.
3. Dismiss the picker with Escape and reset to 100%. Press V, hold Space and drag 80 pixels right and 40 down. Release Space and select the rectangle at its new screen position. Pan back with Hand. Scroll vertically and use Shift+wheel to pan horizontally. Ctrl+wheel over a corner keeps that corner under the pointer while zooming. One Undo removes the rectangle.
4. Set the first canvas to 125%. Create a second canvas and import a 1600 × 800 image at 1280 × 720. It fits below 100%. Pan, zoom in once and record the percentage. Switch back for 125%, reopen the second canvas and reload. Its position and recorded zoom persist.
5. On a touch screen at 100% draw a rectangle and select Text. Place two fingers 200 pixels apart across a rectangle and spread them to 400 pixels apart. Expect 200% with the same point between the fingers and no text editor. Move both fingers together to pan without changing zoom.

## Gotchas

- At phone width enter `1` in **Zoom percentage**. Zoom out stays at 1%. Zoom in reaches 2%. On desktop start at 1% and send Ctrl+wheel (Cmd on macOS) with `deltaY = -100` for 2%.
- Open the **Release flow** example at 1440 × 900. Shrink to 701 × 610 and expect a fit below 100%. Enlarge the window again for 100%. Zoom in manually and resize to 800 × 610. The view stays at 125%.
- Ctrl+= and Ctrl+- work from the board and the open zoom menu. With the shortcuts dialog open, Ctrl+= leaves editor zoom unchanged. Use [Find](find.md) for browser magnification checks.
