# InkTack performance measurements

The biggest gains came from reusing a stable JSX branch and skipping offscreen layers. Rebuilding the list, loading the editor, and rasterizing visible ink have different costs. The [verification guide](../.agent/skills/verify-gen-optimizer/SKILL.md#performance-comparison) explains how to repeat each test.

## Editor and framework

Chrome 159.0.8154.58 on macOS, comparing the production editor at `a24c39e` with the optimized build. The framework tests import each revision’s standalone ESM package directly. The two revisions ran in alternating order on the same machine. The tables show the median and the range in milliseconds across nine runs after warmup.

| Operation | Before | After |
| --- | ---: | ---: |
| Local navigation to empty editor ready | 63.5 (57.5–69.2) | 47.5 (43.6–54.8) |
| Counter update, reuse 250 rows | 0.11616 (0.11252–0.11828) | 0.00096 (0.00084–0.00116) |
| Counter update, rebuild 250 rows | 0.1690 (0.1625–0.1785) | 0.1235 (0.1080–0.1335) |

The local page test uses fresh browser contexts, checks the welcome state and opens the menu. Production startup scripts shrank from 132,711 to 74,272 bytes when gzipped. Network latency, actual transfer compression and presentation to a physical display are outside the measurement.

In a separate CPU profile, reconciliation and patching dominated repeated updates. Each timed run changes a sibling counter 2,500 times with a reused list or 200 times with a rebuilt list. The test checks the final counter, row count, text and node identity. Reuse skips the stable branch. The editor uses this for SVG icons. An interactive layer list still handles selection, sorting, focus and scrolling.

## Canvas

At 1280 × 720 and 100% zoom, the image test pans across a grid of rotated, rounded image layers. Most images in the large cases lie outside the viewport. The pen test continues an existing stroke. Each revision ran seven batches of 60 moves per workload after warmup. Times below include one pixel readback per move.

| Workload | Before (ms per move) | After (ms per move) |
| --- | ---: | ---: |
| 4,096 images | 13.118 (10.750–16.010) | 1.587 (1.563–1.705) |
| 1,024 images | 3.675 (3.502–3.868) | 1.427 (1.397–1.530) |
| 16 images | 1.440 (1.387–1.445) | 1.428 (1.408–1.457) |
| Stroke starting at 4,096 points | 1.980 (1.917–2.153) | 1.965 (1.892–2.108) |
| Stroke starting at 64 points | 0.162 (0.123–0.213) | 0.157 (0.102–0.198) |

On the largest board, issuing commands through the frame callback took 10.478 ms (8.223–13.343) before and 0.072 ms (0.047–0.100) after. Drawing the visible pixels and synchronizing with the renderer still take time. The small board and pen results overlap. All 40 pairs of end-of-batch pixel hashes matched, including warmups. There were no page errors.
