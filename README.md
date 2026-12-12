# Image Border Optimizer

Add a border, shadow, or annotation to screenshots in your browser. [Open the editor](https://genoptimizer.cn/).

![A rectangle and arrow highlight the search field on a framed screenshot](src/public/img/demo.png)

## Edit an image

1. Choose **Open images**, select **Paste image**, or drop files on **Canvases**. Each image opens on a separate canvas. The limit is 3 MiB per file.
2. Adjust **Padding**, **Border width**, and **Shadow blur** in **Properties**. Use the toolbar to draw or add text. Drop an image directly on the canvas to place it over the current image.
3. Double-click a name to rename a canvas. Drag thumbnails to change the order.
4. Use the download or copy icon below a thumbnail for one PNG. **Export all** saves every canvas in a ZIP. Duplicate names get a numeric suffix.

Under **Settings**, choose `original` to keep file names with a PNG extension or `number` to use the canvas order. Reload the editor after changing **HiDPI canvas**.

Images stay in the browser by default. If you select `tinyPng` and supply a [TinyPNG API key](https://tinypng.com/developers), the editor sends the exported image and key to the configured compression server. The browser stores settings locally.

## Run locally

Use Node.js 20 or later.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The development build uses `http://localhost:8222` for optional compression.

Run `npm test` to build and test the editor in Google Chrome. Use `npm run build` to produce the static site in `dist/`.

See [GenOptimizer](doc/gen_optimizer.md) for the canvas and event APIs. Thanks to [@lzy2005](https://github.com/lzy2005) for the [file picker](https://github.com/hellojuantu/image_border_optimizer/pull/10).
