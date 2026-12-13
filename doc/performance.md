# InkTack performance measurements

The biggest gains came from reusing a stable JSX branch and skipping offscreen layers. Rebuilding the list, loading the editor, and rasterizing visible ink have different costs. The [verification guide](../.agent/skills/verify-gen-optimizer/SKILL.md#performance-comparison) explains how to repeat each test.

## Editor and framework

Chrome 159.0.8154.58 on macOS, comparing the production editor at `a24c39e` with the optimized build at `76dc427`. The framework tests import each revision’s standalone ESM package directly. The two revisions ran in alternating order on the same machine. The tables show the median and the range in milliseconds across nine runs after warmup.

| Operation | Before | After |
| --- | ---: | ---: |
| Local navigation to empty editor ready | 51.1 (46.5–53.3) | 38.5 (34.9–44.8) |
| Counter update, reuse 250 rows | 0.09408 (0.09260–0.09672) | 0.00096 (0.00088–0.00100) |
| Counter update, rebuild 250 rows | 0.1375 (0.1365–0.1450) | 0.1060 (0.1020–0.1085) |

The local page test uses fresh browser contexts, checks the welcome state and opens the menu. Production startup scripts shrank from 132,711 to 77,161 bytes when gzipped. Network latency, actual transfer compression and presentation to a physical display are outside the measurement.

In a separate CPU profile, reconciliation and patching dominated repeated updates. Each timed run changes a sibling counter 2,500 times with a reused list or 200 times with a rebuilt list. The test checks the final counter, row count, text and node identity. Reuse skips the stable branch. The editor uses this for SVG icons. An interactive layer list still handles selection, sorting, focus and scrolling.

## Canvas

At 1280 × 720 and 100% zoom, the image test pans across a grid of rotated, rounded image layers. Most images in the large cases lie outside the viewport. The pen test continues an existing stroke. Each revision ran seven batches of 60 moves per workload after warmup. Times below include one pixel readback per move.

| Workload | Before (ms per move) | After (ms per move) |
| --- | ---: | ---: |
| 4,096 images | 11.122 (8.472–13.615) | 1.390 (1.380–1.455) |
| 1,024 images | 3.073 (2.938–3.342) | 1.242 (1.223–1.255) |
| 16 images | 1.252 (1.218–1.262) | 1.232 (1.220–1.255) |
| Stroke starting at 4,096 points | 1.772 (1.713–1.887) | 1.750 (1.668–1.838) |
| Stroke starting at 64 points | 0.142 (0.103–0.182) | 0.132 (0.093–0.182) |

On the largest board, issuing commands through the frame callback took 8.860 ms (6.317–11.272) before and 0.070 ms (0.047–0.075) after. Drawing the visible pixels and synchronizing with the renderer still take time. The small board and pen results overlap. All 40 pairs of end-of-batch pixel hashes matched, including warmups. There were no page errors.
