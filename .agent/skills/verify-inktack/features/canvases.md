# Canvases

Start in a disposable profile. Keep the origin and profile unchanged across draft reloads. On a single blank canvas, choosing a tool can reveal its properties. The **Canvases and layers** button stays hidden until a layer appears. Toggling it leaves the properties panel and zoom controls available. With multiple canvases, keep the switcher available and the guide hidden. Delete back to one empty canvas and check that the guide returns at the center of the window.

For example isolation, open **Browse examples**, choose **Release flow** and return through **My board**. Check cancelled gestures before reloading. A refresh can conceal a stale guide.

## Launch and recovery

```sh
node --test test/activity.test.cjs test/startup.test.cjs test/history_navigation.test.cjs
```

## Welcome, examples and interrupted gestures

```sh
node --test test/welcome.test.cjs test/welcome_layout.test.cjs test/examples.test.cjs
```

## Paper, zoom and navigation

```sh
node --test test/choice.test.cjs test/board.test.cjs test/edges.test.cjs test/viewport.test.cjs test/find.test.cjs test/zoom_menu.test.cjs test/focus.test.cjs test/minimap.test.cjs
```

## Canvas management and touch

```sh
node --test test/editor.test.cjs test/keyed_layers.test.cjs test/mobile.test.cjs test/touch.test.cjs
```

## Conflicting tabs and editable files

```sh
node --test test/draft_tabs.test.cjs test/board_file.test.cjs
```

If another tab changed the draft, use **Save board** before reloading. A reload can discard the local edits. Open the saved file in a fresh profile to check recovery. To exercise append on an empty canvas, enable **Grid** before opening the file.
