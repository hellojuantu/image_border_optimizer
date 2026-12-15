const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {anchors, snapMove} = require('../src/controls/smart_guides.js')

const box = (x, y, w, h) => anchors({x, y, w, h})
const arrow = (toX, toY) => anchors({segments: true, fromX: 90, fromY: 360, toX, toY})
const moving = box(10, 20, 100, 60)

for (const {toX, toY} of cartesian({
    toX: [250, 290],
    toY: [150, 190],
})) {
    test(`a box snaps to the actual arrow endpoint in either drag direction [${toX}, ${toY}]`, () => {
        const line = arrow(toX, toY)
        const top = toY - 20
        assert.deepEqual(snapMove(moving, line, 391, top + 5, 1), {
            dx: 391,
            dy: top,
            guides: [[toX, toY, 501, toY]],
        })

        const dx = 110 - toX
        const dy = 80 - toY
        assert.deepEqual(snapMove(line, moving, dx - 2, dy - 7, 1), {
            dx,
            dy,
            guides: [[110, 20, 110, 80], [10, 80, 110, 80]],
        })
    })
}

for (const {x, y} of cartesian({
    x: [
        {drag: 142, dx: 140, guide: 200, top: 150, bottom: 250},
        {drag: 97, dx: 98, guide: 208, top: 254, bottom: 314},
    ],
    y: [
        {drag: 169, dy: 170, guide: 250, left: 160, right: 240},
        {drag: 173, dy: 174, guide: 254, left: 208, right: 308},
    ],
})) {
    test(`each axis picks the nearest edge or center and guides use the final position [${x.drag}, ${y.drag}]`, () => {
        const targets = [...box(160, 150, 80, 100), ...box(208, 254, 100, 60)]
        assert.deepEqual(snapMove(moving, targets, x.drag, y.drag, 1), {
            dx: x.dx,
            dy: y.dy,
            guides: [
                [x.guide, Math.min(x.top, 20 + y.dy), x.guide, Math.max(x.bottom, 80 + y.dy)],
                [Math.min(y.left, 10 + x.dx), y.guide, Math.max(y.right, 110 + x.dx), y.guide],
            ],
        })
    })
}

const line = arrow(250, 150)
for (const {zoom, axis} of cartesian({
    zoom: [0.5, 1, 2, 4],
    axis: ['y', 'x'],
})) {
    test(`${axis} snapping at zoom ${zoom} holds at eight screen pixels and releases at nine`, () => {
        const alongX = axis === 'x'
        const [dx, dy] = alongX ? [240, 390] : [390, 130]
        const guide = alongX ? [250, 150, 250, 470] : [250, 150, 500, 150]
        const delta = pixels => {
            const distance = pixels / zoom
            return alongX ? [dx + distance, dy] : [dx, dy + distance]
        }

        assert.deepEqual(snapMove(moving, line, ...delta(8), zoom), {dx, dy, guides: [guide]})
        const [freeX, freeY] = delta(9)
        assert.deepEqual(snapMove(moving, line, freeX, freeY, zoom), {dx: freeX, dy: freeY, guides: []})
    })
}
