<p align="center">
  <a href="https://inktack.com/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="doc/brand/lockup-chalk.svg">
      <img src="doc/brand/lockup-ink.svg" width="240" alt="InkTack">
    </picture>
  </a>
</p>

<p align="center">An infinite whiteboard for sketches, diagrams and flowcharts.</p>

<p align="center">
  <a href="https://github.com/hellojuantu/InkTack/stargazers"><img src="https://img.shields.io/github/stars/hellojuantu/InkTack?style=flat&amp;color=4169cf" alt="GitHub stars"></a>
  <a href="https://github.com/hellojuantu/InkTack/graphs/contributors"><img src="https://img.shields.io/github/contributors/hellojuantu/InkTack?style=flat&amp;color=4169cf" alt="Contributors"></a>
</p>

<p align="center">
  <a href="https://inktack.com/"><strong>Open InkTack</strong></a> ·
  <a href="https://inktack.com/?examples">33&nbsp;examples</a> ·
  <a href="#run-locally">Run&nbsp;locally</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

<a href="https://inktack.com/?demo=release">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="doc/images/release-dark.png">
    <img src="doc/images/release-light.png" width="100%" alt="An editable release flow with a selected prototype, a decision and two connected paths">
  </picture>
</a>

## Try a diagram

Open the [release flow](https://inktack.com/?demo=release). Double-click **Prototype** to rename it. Drag the box and watch the arrows follow.

[Rail ticket app](https://inktack.com/?demo=rail-ticket) · [Cache miss and refill](https://inktack.com/?demo=cache-aside) · [Library seat heatmap](https://inktack.com/?demo=reading-room) · [Meeting decision tree](https://inktack.com/?demo=meeting-format)

## Draw on the whiteboard

| To | Try this |
| --- | --- |
| Sketch freely | Choose the pen. Hold **Space** and drag to pan. Press **Q** to keep a shape tool active. |
| Connect ideas | Press **A** and drag between shape edges. Drop a straight arrow inside a shape to pin it there. When a dashed guide appears, drag its inner circle to steer the arrow along the outline. |
| Arrange a diagram | Drag a selection around several objects to group, align or resize them. Click a locked object and use the padlock beside it to unlock it. |
| Add a reference image | Drag, paste or choose **Insert image**. Multiple images form a grid. Move them together or edit them separately. Double-click to crop, then press **Enter** to apply or **Esc** to cancel. |
| Find text or labels | Press **Ctrl+F** (**⌘F** on Mac). Use **Enter** and **Shift+Enter** to move between matches on this canvas. |
| Change the stacking order | Select an object and use **Layers** in the right panel. To reach an object under another, focus the canvas, press Tab, then use ↑ or ↓ and Space. |

## Save and share

InkTack saves one whiteboard in this browser. **Save board** downloads an editable `.board` file, including the original pixels of cropped images. **Open board** lets you save a copy before replacing a drawing. Dropping a `.board` file replaces the drawing immediately. Hold **Shift** while dropping to add the contents instead. Undo once to reverse either action. This release opens version 5 files and starts a fresh draft without importing earlier drafts.

Click **Export** or press **Ctrl+Shift+E** (**⌘⇧E** on Mac) to preview a selection or the whole canvas. Choose a paper or transparent background.

- **PNG** saves or copies the image at 1×, 2× or 3×.
- **SVG** saves a scalable file or copies its markup. Shapes and text stay editable in vector tools. Imported images are embedded as PNGs after cropping. Text uses fonts available on the viewing device.

## Run locally

Use Node.js 22.13 or newer. The browser tests also require Google Chrome.

```sh
git clone https://github.com/hellojuantu/InkTack.git
cd InkTack
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000/). Run `npm test` for lint, build and tests, or `npm run build` to generate the static site in `dist/`.

InkTack runs on [GenOptimizer](doc/gen_optimizer.md), a standalone JSX component framework and Canvas rendering engine. See the [editor components](src/components/app.jsx) or try [Connect the dots](doc/examples/gen-optimizer.html).

[Brand artwork](doc/brand/) · [Verification guide](.agents/skills/verify-inktack/SKILL.md)

## Contributors

Thank you to everyone who contributes to InkTack!

[![InkTack contributors](https://contributors-img.web.app/image?repo=hellojuantu/InkTack)](https://github.com/hellojuantu/InkTack/graphs/contributors)

[All contributors](https://github.com/hellojuantu/InkTack/graphs/contributors) · [Report an issue](https://github.com/hellojuantu/InkTack/issues/new)
