# Layers and drawing

Start on a blank board at 100% zoom. Keep focus outside editable fields for canvas shortcuts. Use the [desktop checks](../../editor-ui/layout.test.cjs) for nonadjacent grouping and the [focus journey](../../verify-gen-optimizer/features/lists.md) for keyboard reordering.

## Drawing, text and styles

```sh
node --test test/tool_lifecycle.test.cjs test/drawing.test.cjs test/text_editing.test.cjs test/typography.test.cjs test/text_alignment.test.cjs test/board.test.cjs test/style_clipboard.test.cjs
```

## Connectors, labels and guides

```sh
node --test test/shape_label.test.cjs test/arrow_labels.test.cjs test/arrow_label_gap.test.cjs test/connectors.test.cjs test/arrow_gestures.test.cjs test/arrow_modifier.test.cjs test/smart_guides.test.cjs test/guide_drag.test.cjs
```

## Pen previews and offscreen images

```sh
node --test test/canvas_frames.test.cjs
```

## Images and cropping

```sh
node --test test/image_properties.test.cjs test/image_board.test.cjs test/crop.test.cjs test/mirrored_image.test.cjs
```

## Groups and transforms

```sh
node --test test/nested_groups.test.cjs test/group_editing.test.cjs test/alt_drag.test.cjs test/group_resize.test.cjs test/selection_style.test.cjs test/transform.test.cjs test/mobile.test.cjs
```

## Rotation and saved geometry

```sh
node --test test/rotation.test.cjs test/rotation_storage.test.cjs test/rotated_bindings.test.cjs test/rotated_hits.test.cjs
```

## Selection, stacking and history

```sh
node --test test/editor.test.cjs test/keyed_layers.test.cjs test/context_menu.test.cjs test/lock.test.cjs test/alignment.test.cjs test/history.test.cjs test/eraser.test.cjs
```

Use synthetic images for crop checks. A saved board includes the original pixels outside the crop. Inspect the PNG separately before sharing. For copies between canvases, use [clipboard checks](import.md).
