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
| Add a reference image | Drag, paste or choose **Insert image**. Each file becomes an editable layer on the current canvas. Double-click to crop, then press **Enter** to apply or **Esc** to cancel. |
| Find text or labels | Press **Ctrl+F** (**⌘F** on Mac). Use **Enter** and **Shift+Enter** to move between matches on this canvas. |
| Explore another version | Choose **New canvas**. Switch between canvases in the sidebar or drag their handles to reorder them. |

## Save and share

InkTack saves drafts in this browser. This release clears earlier drafts on upgrade and opens only version 4 `.board` files. Use **Save board** to keep an editable copy of all canvases in a `.board` file. It includes the original pixels of cropped images.

Click **Export** or press **Ctrl+Shift+E** (**⌘⇧E** on Mac) to preview a selection or the whole canvas. Choose a paper or transparent background.

- **PNG** saves or copies the image at 1×, 2× or 3×.
- **SVG** saves a scalable file or copies its markup. Shapes and text stay editable in vector tools. Imported images are embedded as PNGs after cropping. Text uses fonts available on the viewing device.

Use the export button beside a canvas name to preview that canvas without switching to it. To export every canvas, choose **All** in the preview. InkTack applies the same format and background choice to every canvas. **Settings → Export mode** lets you save a ZIP or separate files in browsers with folder access.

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

[Brand artwork](doc/brand/) · [Verification guide](.agent/skills/verify-inktack/SKILL.md)

## Contributors

<a href="https://github.com/hellojuantu"><img src="https://avatars.githubusercontent.com/u/114718692?s=112" width="52" height="52" alt="hellojuantu"></a>
<a href="https://github.com/lzy2005"><img src="https://avatars.githubusercontent.com/u/153064781?s=112" width="52" height="52" alt="lzy2005"></a>
<a href="https://github.com/sgweo8ys"><img src="https://avatars.githubusercontent.com/u/153994590?s=112" width="52" height="52" alt="sgweo8ys"></a>

Thanks to [@lzy2005](https://github.com/hellojuantu/InkTack/pull/10) for the file picker and [@sgweo8ys](https://github.com/hellojuantu/InkTack/pull/12) for the export options.

[All contributors](https://github.com/hellojuantu/InkTack/graphs/contributors) · [Report an issue](https://github.com/hellojuantu/InkTack/issues/new)
