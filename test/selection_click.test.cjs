const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, boardPanel, setZoom, mouseInput} = require('../test-support/editor.cjs')

function selected(page) {
    return page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts()
}

async function overlapping(t, zoom = 100) {
    const page = await editor(t)
    if (zoom !== 100) {
        await setZoom(page, zoom)
    }

    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [320, 180], [460, 300])
    await page.keyboard.press('o')
    await drag(page, [390, 210], [530, 330])
    return page
}

test('clicking empty space in a selected outline clears it but a drag moves it', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [320, 180], [520, 380])
    await drag(page, [420, 280], [440, 310])
    assert.deepEqual(await selected(page), ['Rectangle'])
    await page.mouse.click(440, 310)
    assert.deepEqual(await selected(page), [])
    const [shape] = (await boardPanel(page)).layers
    assert.deepEqual([shape.x, shape.y], [340, 210])
})

test('Alt cycles overlapping objects without creating text or resizing on a slight handle drag', async t => {
    const page = await overlapping(t)
    await page.keyboard.press('Escape')
    await page.keyboard.down('Alt')
    await page.mouse.click(430, 250)
    assert.deepEqual(await selected(page), ['Ellipse'])
    await page.mouse.click(430, 250)
    assert.deepEqual(await selected(page), ['Rectangle'])
    await drag(page, [460, 300], [465, 305])
    assert.deepEqual(await selected(page), ['Ellipse'])
    await page.mouse.dblclick(430, 250)
    await page.keyboard.up('Alt')
    assert.deepEqual(await selected(page), ['Ellipse'])
    assert.equal(await page.locator('#id-text').count(), 0)
    const layers = (await boardPanel(page)).layers
    assert.deepEqual(layers.map(shape => [shape.w, shape.h]), [[140, 120], [140, 120]])
})

for (const {zoom, x} of cartesian({zoom: [150, 200], x: [410, 411, 412]})) {
    test(`Alt duplication starts at ten screen pixels from x=${x} at ${zoom}% zoom`, async t => {
        const page = await editor(t)
        await setZoom(page, zoom)
        await page.keyboard.press('r')
        await drag(page, [320, 180], [560, 300])
        await page.keyboard.down('Alt')
        await drag(page, [x, 180], [x + 9, 180])
        assert.equal(await page.locator('.canvas-objects button').count(), 1)
        await drag(page, [x, 180], [x + 10, 180])
        await page.keyboard.up('Alt')
        const layers = (await boardPanel(page)).layers
        assert.equal(layers.length, 2)
        const [copy, source] = layers
        const screenOffset = (copy.x - source.x) * zoom / 100
        assert.ok(Math.abs(screenOffset - 10) < 1e-9)
    })
}

test('at fractional zoom a ten-pixel Alt drag duplicates the selected overlap instead of cycling', async t => {
    const page = await editor(t)
    await setZoom(page, 150)
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [320, 180], [560, 300])
    await page.keyboard.press('o')
    await drag(page, [360, 180], [500, 300])
    await page.keyboard.down('Alt')
    await drag(page, [412, 240], [422, 240])
    await page.keyboard.up('Alt')
    assert.deepEqual(await selected(page), ['Ellipse'])
    assert.equal((await boardPanel(page)).layers.length, 3)
})

test('Alt uses the locked axis and keeps the last pointer position when Ctrl toggles', async t => {
    const page = await editor(t)
    await setZoom(page, 150)
    await page.keyboard.press('r')
    await drag(page, [320, 180], [560, 300])
    await page.keyboard.down('Alt')
    await page.keyboard.down('Shift')
    await page.mouse.move(412, 180)
    await page.mouse.down()
    await page.mouse.move(421, 188)
    await page.keyboard.press('Control')
    assert.equal(await page.locator('.canvas-objects button').count(), 1)
    await page.mouse.move(422, 188)
    await page.mouse.up()
    await page.keyboard.up('Shift')
    await page.keyboard.up('Alt')
    const [copy, source] = (await boardPanel(page)).layers
    assert.equal(copy.y, source.y)
    assert.ok(Math.abs((copy.x - source.x) * 1.5 - 10) < 1e-9)
})

async function altDrag(page, start, move, release) {
    const alt = 1
    const send = await mouseInput(page, alt)
    await send('mousePressed', ...start)
    await send('mouseMoved', ...move)
    await send('mouseReleased', ...release)
}

test('a short Alt move followed by a distant release duplicates instead of cycling', async t => {
    const page = await overlapping(t)
    await altDrag(page, [430, 250], [435, 250], [620, 320])
    const layers = (await boardPanel(page)).layers
    assert.deepEqual(layers.map(shape => [shape.x, shape.y]), [[580, 280], [390, 210], [320, 180]])
})

for (const {move, release} of cartesian({move: [366, 390], release: [366, 450]})) {
    test(`Alt drags a bound arrow tip over its target via x=${move} to x=${release}`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await drag(page, [300, 160], [500, 320])
        await page.keyboard.press('a')
        await page.keyboard.down('Alt')
        await drag(page, [180, 240], [360, 240])
        await page.keyboard.up('Alt')
        await altDrag(page, [360, 240], [move, 240], [release, 240])
        assert.deepEqual(await selected(page), ['Arrow'])
        const [arrow, box] = (await boardPanel(page)).layers
        assert.deepEqual([arrow.toX, arrow.toY], [release, 240])
        assert.equal(arrow.toBinding.nodeId, box.nodeId)
        assert.equal(arrow.toBinding.mode, 'inside')
    })
}

test('pressing Shift while paused at an overlapping Alt resize handle preserves the aspect ratio', async t => {
    const page = await overlapping(t)
    await page.mouse.click(350, 250)
    await page.keyboard.down('Alt')
    await page.mouse.move(460, 300)
    await page.mouse.down()
    await page.mouse.move(500, 310, {steps: 5})
    await page.keyboard.down('Shift')
    await page.mouse.up()
    await page.keyboard.up('Shift')
    await page.keyboard.up('Alt')
    const [, box] = (await boardPanel(page)).layers
    assert.equal(box.w, 220)
    assert.ok(Math.abs(box.h - 220 * 120 / 140) < 1e-9)
})

const overlapCases = cartesian({
    zoom: [100, 150, 200],
    shift: [false, true],
    dx: [9, 10],
    dy: [0, 8],
    sample: ['none', 'early', 'full'],
})

for (const {zoom, shift, dx, dy, sample} of overlapCases) {
    test(`Alt overlap at ${zoom}% Shift=${shift} delta=(${dx},${dy}) move=${sample}`, async t => {
        const page = await overlapping(t, zoom)
        const alt = 1
        const altShift = 9
        const keys = shift ? altShift : alt
        const send = await mouseInput(page, alt)
        await send('mousePressed', 430, 250)
        if (sample === 'early') {
            await send('mouseMoved', 431, 250, keys)
        } else if (sample === 'full') {
            await send('mouseMoved', 430 + dx, 250 + dy, keys)
        }

        await send('mouseReleased', 430 + dx, 250 + dy, keys)
        const {layers} = await boardPanel(page)
        const cycle = dx === 9 && (dy === 0 || shift)
        if (cycle) {
            assert.deepEqual(await selected(page), ['Rectangle'])
            assert.equal(layers.length, 2)
            return
        }

        assert.deepEqual(await selected(page), ['Ellipse'])
        assert.equal(layers.length, 3)
        const [copy, source] = layers
        const expectedY = shift ? 0 : dy
        assert.ok(Math.abs((copy.x - source.x) * zoom / 100 - dx) < 1e-9)
        assert.ok(Math.abs((copy.y - source.y) * zoom / 100 - expectedY) < 1e-9)
    })
}

test('dragging through a lock requires selecting the lower shape first', async t => {
    const page = await overlapping(t)
    await page.keyboard.press('Control+Shift+l')
    await page.keyboard.press('Escape')
    await drag(page, [430, 250], [490, 290])
    const positions = async () => (await boardPanel(page)).layers.map(shape => [shape.x, shape.y])
    assert.deepEqual(await positions(), [[390, 210], [320, 180]])
    await page.mouse.click(430, 250)
    assert.deepEqual(await selected(page), ['Rectangle'])
    await drag(page, [430, 250], [490, 290])
    assert.deepEqual(await positions(), [[390, 210], [380, 220]])
})

test('Ctrl selects a group member but Ctrl+Shift toggles the entire group', async t => {
    const page = await overlapping(t)
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    await page.keyboard.press('d')
    await drag(page, [600, 210], [740, 330])
    await page.keyboard.press('Control+a')
    await page.keyboard.down('Control')
    await page.keyboard.down('Shift')
    await page.mouse.click(350, 240)
    await page.keyboard.up('Shift')
    assert.deepEqual(await selected(page), ['Diamond'])
    await page.mouse.click(350, 240)
    await page.keyboard.up('Control')
    assert.deepEqual(await selected(page), ['Rectangle'])
    await page.keyboard.down('Alt')
    await page.mouse.click(430, 250)
    await page.keyboard.up('Alt')
    assert.deepEqual(await selected(page), ['Ellipse'])
    await page.keyboard.press('Escape')
    await page.mouse.click(430, 250)
    assert.deepEqual(await selected(page), ['Ellipse', 'Rectangle'])
})

test('Shift adds an overlapping layer without moving the selection on a two-pixel wobble', async t => {
    const page = await overlapping(t)
    await page.mouse.click(340, 240)
    await page.keyboard.down('Shift')
    await drag(page, [430, 250], [432, 250], 1)
    await page.keyboard.up('Shift')
    assert.deepEqual(await selected(page), ['Ellipse', 'Rectangle'])
    const {layers} = await boardPanel(page)
    assert.deepEqual(layers.map(shape => shape.x), [390, 320])
})
