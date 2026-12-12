# Import and framing

Open an image on its own canvas or drop it onto an existing canvas as a movable layer.

## Sub-features

- `open` and `paste` import unframed images.
- `sidebar` adds framed backgrounds.
- `overlay` adds layers to the current canvas.

## How to get to it (user POV)

Open **Main menu** and choose **Open images** or **Paste image**. Drop a file anywhere in the left sidebar for a background, or over the canvas for a layer.

## Driving it with Playwright

Preconditions: Use the bundled PNG and a fresh editor.

- **Open and drop.** Run `node --test --test-name-pattern='whole sidebar|bad drop' test/editor.test.cjs`. Opening preserves the image width. A sidebar drop adds a border and padding. A corrupt file leaves valid imports usable.
- **Paste.** Run `node --test --test-name-pattern='clipboard import' test/editor.test.cjs`. A mixed clipboard yields one image canvas.
- **Overlay.** Run `node --test --test-name-pattern='a canvas drop' test/editor.test.cjs`. The tile appears on the existing canvas and in the exported pixels.

## Gotchas

The clipboard test supplies image and text items through the browser clipboard boundary. It does not prove permission prompts. A file dropped on the sidebar and a file dropped on the canvas have different outcomes.
