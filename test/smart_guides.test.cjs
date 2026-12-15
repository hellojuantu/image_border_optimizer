const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {anchors, snapMove} = require('../src/controls/smart_guides.js')

const box = (x, y, w, h) => anchors({x, y, w, h})
const line = anchors({segments: true, fromX: 90, fromY: 360, toX: 250, toY: 150})
const moving = box(10, 20, 100, 60)

test('a box snaps to the actual arrow endpoint in either drag direction', () => {
    assert.deepEqual(snapMove(moving, line, 391, 135, 1), {
        dx: 391,
        dy: 130,
        guides: [[250, 150, 501, 150]],
    })

    assert.deepEqual(snapMove(line, moving, -142, -77, 1), {
        dx: -140,
        dy: -70,
        guides: [[110, 20, 110, 80], [10, 80, 110, 80]],
    })
})

test('each axis picks the nearest edge or center and guides use the final position', () => {
    const targets = [...box(160, 150, 80, 100), ...box(208, 254, 100, 60)]
    assert.deepEqual(snapMove(moving, targets, 142, 169, 1), {
        dx: 140,
        dy: 170,
        guides: [[200, 150, 200, 250], [150, 250, 250, 250]],
    })
})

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
