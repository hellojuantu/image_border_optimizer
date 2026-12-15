const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, choose, setZoom, boardPanel} = require('../test-support/editor.cjs')
const {inkBounds} = require('../test-support/ink_bounds.cjs')

async function draw(page, key, from, to) {
    await page.keyboard.press(key)
    await drag(page, from, to)
}

async function quarterTurn(page, cx, cy, top, degrees = 90) {
    await page.keyboard.down('Shift')
    await drag(page, [cx, top - 24], [cx + Math.sign(degrees) * 100, cy])
    await page.keyboard.up('Shift')
}

async function pixels(page, points) {
    return page.locator('#id-canvas').evaluate(async (canvas, points) => {
        await new Promise(requestAnimationFrame)
        const context = canvas.getContext('2d')
        return points.map(([x, y]) => [...context.getImageData(x, y, 1, 1).data])
    }, points)
}

async function verifyInk(page, ink, blank) {
    await page.keyboard.press('Escape')
    const points = [...ink, ...blank]
    const samples = await pixels(page, points)
    samples.forEach((pixel, i) => assert.equal(pixel[3] > 0, i < ink.length, 'ink at ' + points[i]))
}

for (const {end, rotated} of cartesian({end: ['from', 'to'], rotated: [false, true]})) {
    test(`a straight arrow stays near the pointer as it grazes the ellipse gap [${end}, rotated=${rotated}]`, async t => {
        const page = await editor(t)
        await draw(page, 'o', [480, 340], [960, 380])
        if (rotated) {
            await quarterTurn(page, 720, 360, 340)
        }

        const other = rotated ? [694, 135] : [495, 334]
        for (const delta of [-1, 0, 1]) {
            const point = rotated ? [694 + delta, 515] : [875, 334 + delta]
            const points = end === 'from' ? [point, other] : [other, point]
            await draw(page, 'a', ...points)
            const [arrow] = (await boardPanel(page)).layers
            assert.equal(arrow[end + 'Binding']?.mode, 'orbit', JSON.stringify(arrow))
            const distance = Math.hypot(arrow[end + 'X'] - point[0], arrow[end + 'Y'] - point[1])
            assert.ok(distance < 6, `tip moved ${distance} at ${point}`)
        }
    })
}

for (const {end, axis} of cartesian({end: ['from', 'to'], axis: ['x', 'y']})) {
    test(`stretching an ellipse through the exterior focus limit keeps the arrow attached [${end}, ${axis}]`, async t => {
        const page = await editor(t)
        const point = (x, y) => axis === 'y' ? [x, y] : [y + 150, x - 150]
        await draw(page, 'o', point(500, 300), point(660, 320))
        const near = point(540, 290)
        const other = point(300, 290)
        const points = end === 'from' ? [near, other] : [other, near]
        await draw(page, 'a', ...points)
        const [initial] = (await boardPanel(page)).layers
        await page.locator('.canvas-objects button').nth(1).press('Space')
        let previous = 20
        let last
        for (const size of [53, 54, 53]) {
            await drag(page, point(660, 300 + previous), point(660, 300 + size))
            const [arrow, ellipse] = (await boardPanel(page)).layers
            assert.equal(axis === 'y' ? ellipse.h : ellipse.w, size)
            assert.deepEqual(arrow[end + 'Binding'], initial[end + 'Binding'])
            const x = arrow[end + 'X'], y = arrow[end + 'Y']
            if (last) {
                assert.ok(Math.hypot(x - last[0], y - last[1]) < 2)
            }

            last = [x, y]
            previous = size
        }
    })
}

for (const {source, target} of cartesian({
    source: ['r', 'o'],
    target: ['o', 'r'],
})) {
    test(`a rotated node highlights and binds on its visible edge for straight and loopback arrows [from=${source}, to=${target}]`, async t => {
        const page = await editor(t)
        await draw(page, source, [330, 260], [530, 340])
        await quarterTurn(page, 430, 300, 260)
        await draw(page, target, [700, 260], [900, 340])
        await quarterTurn(page, 800, 300, 260)
        await page.keyboard.press('a')
        await page.mouse.move(430, 215)
        await page.mouse.down()
        await page.mouse.move(800, 215, {steps: 6})
        const [highlight] = await pixels(page, [[840, 300]])
        await page.mouse.up()
        assert.ok(highlight[2] > highlight[0] && highlight[3] > 0, JSON.stringify(highlight))
        await verifyInk(page, [[478, 215], [752, 215]], [[478, 300], [752, 300]])
        await page.mouse.click(610, 215)
        await page.keyboard.press('Delete')
        await draw(page, 'a', [475, 300], [755, 300])
        await verifyInk(page, [[478, 300], [752, 300]], [[473, 300], [757, 300]])
        await page.mouse.click(610, 300)
        await page.keyboard.press('Delete')
        await page.keyboard.press('a')
        await choose(page, 'Route', 'Loopback')
        await drag(page, [430, 300], [800, 300])
        await verifyInk(page, [[430, 411], [615, 496], [800, 411]], [[430, 380], [800, 380]])
        await page.reload()
        await page.locator('.canvas-objects button').nth(2).waitFor()
        await verifyInk(page, [[615, 496]], [[615, 436]])
    })
}

for (const {degrees, spacing} of cartesian({
    degrees: [90, -90],
    spacing: [400, 240],
})) {
    test(`rotating a group routes its loopback beside the stacked boxes without crossing either one [${degrees}°, ${spacing}px]`, async t => {
        const page = await editor(t)
        const left = 600 - spacing / 2
        const right = 600 + spacing / 2
        await draw(page, 'r', [left - 50, 260], [left + 50, 340])
        await draw(page, 'r', [right - 50, 260], [right + 50, 340])
        await page.keyboard.press('a')
        await choose(page, 'Route', 'Loopback')
        await drag(page, [left, 300], [right, 300])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await quarterTurn(page, 600, 348.5, 260, degrees)
        const x = Math.floor(600 + Math.sign(degrees) * 48.5)
        const top = 348 - spacing / 2
        const bottom = 348 + spacing / 2
        const ink = [[x + 52, top], [x + 136, 348], [x + 52, bottom]]
        const blank = [[x, top], [x, 348], [x, bottom], [x + 43, bottom]]
        await verifyInk(page, ink, blank)
        await page.reload()
        await page.locator('.canvas-objects button').nth(2).waitFor()
        await verifyInk(page, ink, blank)
    })
}

for (const {degrees, length} of cartesian({
    degrees: [90, -90],
    length: [200, 240],
})) {
    test(`an arrow within a rotated box follows the box while its label stays horizontal [${degrees}°, ${length}px]`, async t => {
        const page = await editor(t)
        await draw(page, 'r', [350, 220], [650, 380])
        await draw(page, 'a', [500 - length / 2, 300], [500 + length / 2, 300])
        await page.mouse.click(395, 220)
        await quarterTurn(page, 500, 300, 220, degrees)
        const ink = [[500, 320 - length / 2], [500, 260 + length / 2]]
        const blank = [[450, 300], [550, 300]]
        await verifyInk(page, ink, blank)
        await page.mouse.dblclick(500, 300)
        const label = page.getByRole('textbox', {name: 'Shape label'})
        await label.fill('Path')
        const box = await label.boundingBox()
        assert.ok(box.width > box.height)
        await label.press('Escape')
        await page.reload()
        await page.locator('.canvas-objects button').nth(1).waitFor()
        await verifyInk(page, ink, blank)
        await draw(page, 'a', [545, 190], [545, 410])
        await verifyInk(page, [[545, 200], [545, 380]], [[465, 345], [565, 345]])
    })
}

for (const {degrees, axis} of cartesian({
    degrees: [45, -45],
    axis: ['horizontal', 'vertical'],
})) {
    test(`a ${axis} arrow binds to the sloped edge of a diamond rotated ${degrees} degrees`, async t => {
        const page = await editor(t)
        await draw(page, 'd', [350, 250], [550, 350])
        await drag(page, [450, 226], [450 + Math.sign(degrees) * 75, 225])
        const horizontal = axis === 'horizontal'
        const point = offset => horizontal ? [450 + offset, 300] : [450, 300 + offset]
        await draw(page, 'a', point(53), point(horizontal ? 340 : 260))
        await verifyInk(page, [point(55)], [point(50), point(20)])
    })
}

async function verifyEditor(page, clip, text) {
    const input = page.locator('#id-text')
    await input.fill(text)
    await input.press('ArrowRight')
    const editing = await inkBounds(page, clip)
    assert.ok(editing[2] > editing[0] && editing[3] > editing[1])
    await page.mouse.click(920, 440)
    const drawn = await inkBounds(page, clip)
    assert.ok(drawn.every((value, i) => Math.abs(value - editing[i]) <= 2), JSON.stringify({editing, drawn}))
    return {width: drawn[2] - drawn[0], height: drawn[3] - drawn[1]}
}

for (const {labelAngle, textAngle} of cartesian({
    labelAngle: [90, -90],
    textAngle: [90, -90],
})) {
    test(`rotated labels and standalone text retain their on-screen ink on commit at 150% zoom [label=${labelAngle}°, text=${textAngle}°]`, async t => {
        const page = await editor(t)
        await setZoom(page, 150)
        await draw(page, 'r', [340, 210], [660, 390])
        await quarterTurn(page, 500, 300, 210, labelAngle)
        await page.mouse.dblclick(500, 300)
        const label = await verifyEditor(page, {x: 420, y: 150, width: 160, height: 300}, 'Heading\nUpdated')
        assert.ok(label.height > label.width)
        await page.mouse.dblclick(720, 280)
        const field = page.locator('#id-text')
        await field.fill('Heading')
        const {x, y, width, height} = await field.boundingBox()
        await field.press('Escape')
        await quarterTurn(page, x + width / 2, y + height / 2, y, textAngle)
        await page.mouse.dblclick(x + width / 2, y + height / 2)
        const letter = await verifyEditor(page, {x: 650, y: 165, width: 265, height: 300}, 'i')
        assert.ok(letter.width > letter.height)
    })
}
