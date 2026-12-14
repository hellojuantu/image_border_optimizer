const {test} = require('node:test')
const assert = require('node:assert/strict')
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

test('snap distance stays at eight screen pixels and moving away releases the snap', () => {
    for (const zoom of [0.5, 1, 2, 4]) {
        const dx = 390
        assert.equal(snapMove(moving, line, dx, 130 + 8 / zoom, zoom).dy, 130)
        const dy = 130 + 9 / zoom
        assert.deepEqual(snapMove(moving, line, dx, dy, zoom), {dx, dy, guides: []})
    }
})
