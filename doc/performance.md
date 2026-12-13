# InkTack performance measurements

The biggest gains came from reusing a stable JSX branch and skipping offscreen layers. Rebuilding the list, loading the editor, and rasterizing visible ink have different costs. The [verification guide](../.agent/skills/verify-gen-optimizer/SKILL.md#performance-comparison) explains how to repeat each test.

## Editor and framework

Chrome 159.0.8154.58 on macOS, comparing the production editor at `a24c39e` with the optimized build at `56b49b2`. The framework tests import each revision’s standalone ESM package directly. The two revisions ran in alternating order on the same machine. The tables show the median and the range in milliseconds across nine runs after warmup.

| Operation | Before | After |
| --- | ---: | ---: |
| Local navigation to empty editor ready | 51.7 (50.5–55.1) | 38.6 (36.4–46.7) |
| Counter update, reuse 250 rows | 0.09832 (0.09576–0.10124) | 0.00084 (0.00080–0.00092) |
| Counter update, rebuild 250 rows | 0.1465 (0.1405–0.1490) | 0.1075 (0.1050–0.1185) |

The local page test uses fresh browser contexts, checks the welcome state and opens the menu. Production startup scripts shrank from 132,711 to 75,680 bytes when gzipped. Network latency, actual transfer compression and presentation to a physical display are outside the measurement.

In a separate CPU profile, reconciliation and patching dominated repeated updates. Each timed run changes a sibling counter 2,500 times with a reused list or 200 times with a rebuilt list. The test checks the final counter, row count, text and node identity. Reuse skips the stable branch. The editor uses this for SVG icons. An interactive layer list still handles selection, sorting, focus and scrolling.

## Canvas

At 1280 × 720 and 100% zoom, the image test pans across a grid of rotated, rounded image layers. Most images in the large cases lie outside the viewport. The pen test continues an existing stroke. Each revision ran seven batches of 60 moves per workload after warmup. Times below include one pixel readback per move.

| Workload | Before (ms per move) | After (ms per move) |
| --- | ---: | ---: |
| 4,096 images | 11.813 (8.752–16.178) | 1.390 (1.372–1.485) |
| 1,024 images | 3.315 (2.865–3.602) | 1.270 (1.255–1.398) |
| 16 images | 1.388 (1.227–1.557) | 1.358 (1.240–1.537) |
| Stroke starting at 4,096 points | 1.762 (1.700–1.915) | 1.738 (1.650–1.855) |
| Stroke starting at 64 points | 0.142 (0.108–0.192) | 0.133 (0.097–0.180) |

On the largest board, issuing commands through the frame callback took 9.525 ms (6.570–13.833) before and 0.062 ms (0.037–0.078) after. Drawing the visible pixels and synchronizing with the renderer still take time. The small board and pen results overlap. All 40 pairs of end-of-batch pixel hashes matched, including warmups. There were no page errors.
