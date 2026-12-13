<p align="center">
  <a href="https://inktack.com/">
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="doc/brand/lockup-chalk.svg">
      <img src="doc/brand/lockup-ink.svg" width="240" alt="InkTack">
    </picture>
  </a>
</p>

<p align="center">Draw diagrams, annotate screenshots and export them in batches.</p>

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

Open the [release flow](https://inktack.com/?demo=release), double-click **Prototype** to rename it, then drag the box. Its arrows follow. Each example saves separately, so you can return to **My board** without losing your draft.

[Rail ticket app](https://inktack.com/?demo=rail-ticket) · [Cache miss and refill](https://inktack.com/?demo=cache-aside) · [Library seat heatmap](https://inktack.com/?demo=reading-room) · [Meeting decision tree](https://inktack.com/?demo=meeting-format)

## Work with screenshots

| What you want | How to start |
| --- | --- |
| Mark up a screenshot at its original size | Choose **Open images**. Each file gets its own canvas. |
| Frame a batch of screenshots | Drop them on the left sidebar. Adjust the border, padding and shadow. On an empty board, choose **Show panels** first. |
| Compare several images side by side | Drop them directly onto the board. Each image becomes a movable layer. |

Double-click an image layer to crop it. Drag an edge and press **Enter** to apply or **Esc** to cancel. An editable board keeps the original pixels, so you can expand the crop later. Share a PNG if the hidden area is private.

Hold **Space** and drag to pan. Press **Q** to keep a drawing tool active. Select multiple objects to group, align or resize them together.

**Export all** saves a ZIP or separate PNGs, depending on **Settings → Export mode** and browser support. Use **Save board** for an editable `.board` file. Automatic drafts stay in the current browser on the current site.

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
