const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag, boardPanel, setZoom} = require('../test-support/editor.cjs')

function selected(page) {
    return page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts()
}

async function overlapping(t) {
    const page = await editor(t)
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

for (const [zoom, x] of [[150, 411], [150, 412], [200, 410]]) {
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

test('a short Alt move followed by a distant release duplicates instead of cycling', async t => {
    const page = await overlapping(t)
    const client = await page.context().newCDPSession(page)
    const pointer = (type, x, y, buttons) => client.send('Input.dispatchMouseEvent', {
        type,
        x,
        y,
        buttons,
        modifiers: 1,
        button: 'left',
        clickCount: 1,
    })

    await pointer('mousePressed', 430, 250, 1)
    await pointer('mouseMoved', 435, 250, 1)
    await pointer('mouseReleased', 620, 320, 0)
    const layers = (await boardPanel(page)).layers
    assert.deepEqual(layers.map(shape => [shape.x, shape.y]), [[580, 280], [390, 210], [320, 180]])
})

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
