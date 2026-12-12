# Image Border Optimizer

Add a border, shadow, or annotation to screenshots in your browser. [Open the editor](https://genoptimizer.cn/).

![A rectangle and arrow highlight the search field on a framed screenshot](src/public/img/demo.png)

Copy a PNG, download a ZIP, or save separate PNGs to a folder in supported browsers.

Images stay in your browser unless you enable [TinyPNG](https://tinypng.com/developers) compression. The compression server receives the exported image and your API key.

## Run locally

Requires Node.js 20 or later.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The development build uses `http://localhost:8222` for optional compression.

Run `npm test` to build and test the editor in Google Chrome. Use `npm run build` to produce the static site in `dist/`.

See [GenOptimizer](doc/gen_optimizer.md) for the canvas and event APIs. Thanks to [@lzy2005](https://github.com/lzy2005) for the [file picker](https://github.com/hellojuantu/image-border-optimizer/pull/10).
