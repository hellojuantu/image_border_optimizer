# InkTack performance measurements

The biggest gains came from reusing a stable JSX branch and skipping offscreen layers. Rebuilding the list, loading the editor, and rasterizing visible ink have different costs. The [verification guide](../.agent/skills/verify-gen-optimizer/SKILL.md#performance-comparison) explains how to repeat each test.

## Editor and framework

Chrome 159.0.8154.58 on macOS, comparing the production editor at `a24c39e` with the optimized build at `71b6d4e`. The framework tests import each revision’s standalone ESM package directly. The two revisions ran in alternating order on the same machine. The tables show the median and the range in milliseconds across nine runs after warmup.

| Operation | Before | After |
| --- | ---: | ---: |
| Local navigation to empty editor ready | 58.0 (48.8–61.7) | 42.7 (39.8–45.8) |
| Counter update, reuse 250 rows | 0.10336 (0.10212–0.10636) | 0.00092 (0.00084–0.00100) |
| Counter update, rebuild 250 rows | 0.1520 (0.1475–0.1555) | 0.1150 (0.1125–0.1275) |

The local page test uses fresh browser contexts, checks the welcome state and opens the menu. Production startup scripts shrank from 132,711 to 74,934 bytes when gzipped. Network latency, actual transfer compression and presentation to a physical display are outside the measurement.

In a separate CPU profile, reconciliation and patching dominated repeated updates. Each timed run changes a sibling counter 2,500 times with a reused list or 200 times with a rebuilt list. The test checks the final counter, row count, text and node identity. Reuse skips the stable branch. The editor uses this for SVG icons. An interactive layer list still handles selection, sorting, focus and scrolling.

## Canvas

At 1280 × 720 and 100% zoom, the image test pans across a grid of rotated, rounded image layers. Most images in the large cases lie outside the viewport. The pen test continues an existing stroke. Each revision ran seven batches of 60 moves per workload after warmup. Times below include one pixel readback per move.

| Workload | Before (ms per move) | After (ms per move) |
| --- | ---: | ---: |
| 4,096 images | 11.548 (8.540–12.855) | 1.447 (1.367–1.498) |
| 1,024 images | 3.255 (3.040–4.105) | 1.347 (1.228–1.373) |
| 16 images | 1.250 (1.213–1.305) | 1.235 (1.218–1.275) |
| Stroke starting at 4,096 points | 1.870 (1.697–2.038) | 1.880 (1.730–1.942) |
| Stroke starting at 64 points | 0.140 (0.100–0.185) | 0.132 (0.095–0.185) |

On the largest board, issuing commands through the frame callback took 9.303 ms (6.383–10.487) before and 0.058 ms (0.048–0.070) after. Drawing the visible pixels and synchronizing with the renderer still take time. The small board and pen results overlap. All 40 pairs of end-of-batch pixel hashes matched, including warmups. There were no page errors.
