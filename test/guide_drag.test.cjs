const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, editor, drag} = require('../test-support/editor.cjs')

async function dragNearArrow(t, offset = 4, endpoint = 'tip') {
    const page = await editor(t)
    await page.keyboard.press('a')
    const points = [[550, 150], [800, 250]]
    if (endpoint === 'tail') {
        points.reverse()
    }

    await drag(page, ...points)
    await page.keyboard.press('r')
    await drag(page, [350, 370], [480, 460])
    await page.mouse.move(415, 415)
    await page.mouse.down()
    await page.mouse.move(415, 295 + offset)
    return page
}

async function guide(page) {
    return page.locator('#id-canvas').evaluate(async canvas => {
        await new Promise(requestAnimationFrame)
        const [r, g, b, a] = canvas.getContext('2d').getImageData(520, 250, 1, 1).data
        return a ? [r, g, b] : null
    })
}

async function checkGuideColor(page, expected) {
    const rgb = await guide(page)
    assert.ok(rgb && rgb.every((value, i) => Math.abs(value - expected[i]) <= 2), `Guide color was ${rgb}`)
}

async function position(page) {
    const {x, y} = (await boardPanel(page)).layers[0]
    return [x, y]
}

for (const {endpoint, offset} of cartesian({
    endpoint: ['tip', 'tail'],
    offset: [4, -8],
})) {
    test(`Meta toggles the arrow endpoint guide without moving the pointer and release restores free dragging [${endpoint}, ${offset}px]`, async t => {
        const page = await dragNearArrow(t, offset, endpoint)
        assert.equal(await guide(page), null)
        await page.keyboard.down('Meta')
        await checkGuideColor(page, [244, 63, 117])
        await page.keyboard.up('Meta')
        assert.equal(await guide(page), null)
        await page.mouse.up()
        assert.deepEqual(await position(page), [350, 250 + offset])
    })
}

for (const {key, theme} of cartesian({
    key: ['Control', 'Meta'],
    theme: [
        {colorScheme: 'dark', rgb: [255, 128, 165]},
        {colorScheme: 'light', rgb: [244, 63, 117]},
    ],
})) {
    test(`${key} snaps the top edge to an arrow tip in ${theme.colorScheme} mode and pointerup clears the guide before undo`, async t => {
        const page = await dragNearArrow(t)
        await page.emulateMedia({colorScheme: theme.colorScheme})
        await page.locator(`html[data-theme=${theme.colorScheme}]`).waitFor({state: 'attached'})
        await page.keyboard.down(key)
        await page.mouse.move(415, 304)
        assert.equal(await guide(page), null)
        await page.mouse.move(415, 303)
        await checkGuideColor(page, theme.rgb)
        await page.mouse.up()
        assert.equal(await guide(page), null)
        await page.keyboard.up(key)
        assert.deepEqual(await position(page), [350, 250])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await position(page), [350, 370])
    })
}

for (const {key, offset} of cartesian({
    key: ['Control', 'Meta'],
    offset: [4, -8],
})) {
    test(`Escape clears the active guide and restores the original position without recording a move [${key}, ${offset}px]`, async t => {
        const page = await dragNearArrow(t, offset)
        await page.keyboard.down(key)
        assert.ok(await guide(page))
        await page.keyboard.press('Escape')
        assert.equal(await guide(page), null)
        await page.mouse.up()
        await page.keyboard.up(key)
        assert.deepEqual(await position(page), [350, 370])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Arrow'])
    })
}

for (const {offsetX, offsetY} of cartesian({
    offsetX: [-6, 8],
    offsetY: [4, -8],
})) {
    test(`snapping a group on both axes preserves the offset between members [x=${offsetX}, y=${offsetY}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [320, 300], [380, 350])
        await page.keyboard.press('r')
        await drag(page, [460, 405], [520, 455])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press('r')
        await drag(page, [700, 110], [850, 200])
        await page.keyboard.down('Control')
        await drag(page, [350, 300], [530 + offsetX, 200 + offsetY])
        await page.keyboard.up('Control')
        await page.keyboard.press('Control+Shift+g')
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.map(({x, y}) => [x, y]), [[700, 110], [640, 305], [500, 200]])
    })
}

for (const {axis, offset} of cartesian({
    axis: [
        {name: 'horizontal', from: [700, 205], to: [800, 305], end: offset => [650 + offset, 210], expected: [600, 200]},
        {name: 'vertical', from: [305, 500], to: [405, 600], end: offset => [360, 400 + offset], expected: [300, 400]},
    ],
    offset: [-4, 8],
})) {
    test(`Shift keeps the drag on its axis while Control snaps the moving edge [${axis.name}, ${offset}px]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, axis.from, axis.to)
        await page.keyboard.press('o')
        await drag(page, [300, 200], [400, 300])
        await page.keyboard.down('Shift')
        await page.keyboard.down('Control')
        await drag(page, [350, 200], axis.end(offset))
        await page.keyboard.up('Control')
        await page.keyboard.up('Shift')
        assert.deepEqual(await position(page), axis.expected)
    })
}
