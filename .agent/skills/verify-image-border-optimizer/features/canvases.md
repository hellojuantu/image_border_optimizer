# Canvases

Each thumbnail selects a canvas with its own size, frame and annotations.

## Sub-features

- `switch` changes the active canvas.
- `manage` creates, renames or deletes canvases.
- `draft` restores editable work after a reload.
- `fit` changes the viewing scale.

## How to get to it (user POV)

Choose **New canvas** from **Main menu** or click a thumbnail. Drag thumbnails to reorder them. To rename, double-click a name or focus it and press F2 or Enter. Choose **Delete canvas** to remove it. Hold Space to pan or choose **Fit** to center the drawing. Only imported backgrounds have width and height controls. Reload the same browser tab to recover its draft.

## Driving it with Playwright

Preconditions: Start at desktop width with the initial blank canvas.

- **Resize and switch.** Run `node --test --test-name-pattern='a resized canvas' test/editor.test.cjs`. The original size and rectangle survive switching and deleting the neighboring canvas.
- **Rename.** Run `node --test --test-name-pattern='survive renaming|renaming preserves' test/editor.test.cjs`. The download name is `Review.png`. F2 selects only the base name. Delete initially focuses Cancel and Escape preserves the canvas.
- **Restore.** Run `node --test --test-name-pattern='reload restores' test/editor.test.cjs`. The draft reopens without a prompt. Check the active canvas, overlapping images, text, ink and frame values. Clear and reload to check that annotations stay deleted.
- **Fit and zoom.** Run `node --test --test-name-pattern='properties align|switching tools' test/editor.test.cjs`. The fitted canvas stays inside the workspace, labels align and the text editor follows zoom.

## Gotchas

Draft recovery requires the same browser profile and origin. Separate verification runs have no shared draft. The mobile view shows an example and a desktop notice. Use a desktop viewport for editing. Width and height change exported dimensions. Zoom only changes the view.
