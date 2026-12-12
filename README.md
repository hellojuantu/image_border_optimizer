# Image Border Optimizer

[Draw on an infinite whiteboard](https://genoptimizer.cn/) or [browse 33 editable examples](https://genoptimizer.cn/?examples). Drop an image on the board to move it as a layer. Drop it on **Canvases** to add a frame.

![Editable release flow diagram with the rectangle inspector open](src/public/img/demo.png)

Hold Space to pan or pinch to zoom. Press Q to keep drawing with the same tool.

Drafts are saved in this browser. Choose **Save board** to take all canvases and images with you. Use **Open board** to edit the `.board` file on another device.

Images stay in your browser unless you enable [TinyPNG](https://tinypng.com/developers) compression. The compression server receives the exported image and your API key.

## Run locally

Requires Node.js 22.13+ and Google Chrome for tests.

```sh
npm ci
npm run dev
```

Open [localhost:3000](http://localhost:3000). The development build uses `http://localhost:8222` for optional compression.

Run `npm test` to lint, build and test the editor. Use `npm run build` to produce the static site in `dist/`.

See [GenOptimizer](doc/gen_optimizer.md) for the canvas and event APIs. Thanks to [@lzy2005](https://github.com/lzy2005) for the [file picker](https://github.com/hellojuantu/image-border-optimizer/pull/10).
