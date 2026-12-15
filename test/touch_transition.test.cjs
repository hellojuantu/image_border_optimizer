const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, boardPanel, zoomPercent} = require('../test-support/editor.cjs')

async function touchEditor(t, {alt = false} = {}) {
    const page = await editor(t, null, {hasTouch: true})
    const client = await page.context().newCDPSession(page)
    function touch(action, ...points) {
        const touchPoints = points.map(([x, y], index) => ({id: index + 1, x, y}))
        return client.send('Input.dispatchTouchEvent', {type: 'touch' + action, touchPoints, modifiers: alt ? 1 : 0})
    }

    return {page, touch, client, rows: page.locator('.canvas-objects button')}
}

async function startStroke(touch, count, step) {
    await touch('Start', [350, 240])
    for (let i = 1; i < count; i++) {
        await touch('Move', [350 + i * step, 240])
    }

    return 350 + (count - 1) * step
}

for (const {step, pinch} of cartesian({
    step: [20, 24],
    pinch: [{spread: 100, zoom: '200'}, {spread: 50, zoom: '150'}],
})) {
    test(`pinching keeps a ten-point finger stroke as one undoable layer and drops a nine-point one [step ${step}, zoom ${pinch.zoom}%]`, async t => {
        const {page, touch, rows} = await touchEditor(t)
        await page.keyboard.press('p')
        const short = await startStroke(touch, 9, step)
        await touch('Start', [short, 240], [short + 200, 240])
        await touch('End')
        assert.equal(await rows.count(), 0)

        const x = await startStroke(touch, 10, step)
        await touch('Start', [x, 240], [x + 200, 240])
        await touch('Move', [x - pinch.spread, 240], [x + 200 + pinch.spread, 240])
        await touch('End')
        assert.equal(await zoomPercent(page), pinch.zoom)
        assert.deepEqual(await rows.allInnerTexts(), ['Pen stroke'])
        await page.locator('[data-history=undo]:enabled').waitFor({state: 'attached'})
        const [stroke] = (await boardPanel(page)).layers
        assert.deepEqual([stroke.x, stroke.w, stroke.vertices.length], [350, 9 * step, 10])
        await page.keyboard.press('Control+z')
        assert.equal(await rows.count(), 0)
        await page.keyboard.press('Control+Shift+z')
        assert.deepEqual((await boardPanel(page)).layers, [stroke])
    })
}

for (const {count, spread} of cartesian({
    count: [9, 10],
    spread: [50, 100],
})) {
    test(`reloading during a pinch retains only committed ink [${count} points, spread ${spread}]`, async t => {
        const {page, touch} = await touchEditor(t)
        await page.keyboard.press('p')
        const x = await startStroke(touch, count, 20)
        await touch('Start', [x, 240], [x + 200, 240])
        await touch('Move', [x - spread, 240], [x + 200 + spread, 240])
        await page.waitForFunction(zoom => document.querySelector('[data-zoom-menu]').textContent === zoom + '%', 100 + spread)
        assert.equal(await page.locator('.panning').count(), 1)
        assert.equal(await page.getByTitle('Undo').isEnabled(), count === 10)
        await page.reload()
        await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
        assert.equal(await zoomPercent(page), String(100 + spread))
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.map(layer => layer.vertices.length), count === 10 ? [10] : [])
    })
}

for (const {count, step} of cartesian({
    count: [10, 14],
    step: [20, 24],
})) {
    test(`browser cancellation and stylus takeover discard even a long provisional touch [${count} points, step ${step}]`, async t => {
        const {page, touch, client, rows} = await touchEditor(t)
        await page.keyboard.press('p')
        await startStroke(touch, count, step)
        await touch('Cancel')
        assert.equal(await rows.count(), 0)
        await startStroke(touch, count, step)
        for (const type of ['mousePressed', 'mouseReleased']) {
            await client.send('Input.dispatchMouseEvent', {
                type,
                pointerType: 'pen',
                x: 670,
                y: 300,
                button: 'left',
                buttons: type === 'mousePressed' ? 1 : 0,
                clickCount: 1,
            })
        }

        await touch('End')
        assert.deepEqual((await boardPanel(page)).layers.map(layer => layer.vertices.length), [1])
    })
}

for (const {pan, key} of cartesian({
    pan: [[540, 480], [510, 430]],
    key: ['Delete', 'Backspace'],
})) {
    test(`switching from a pan to a pinch cannot restore a deleted selection [pan to ${pan}, ${key}]`, async t => {
        const {page, touch, rows} = await touchEditor(t)
        await page.keyboard.press('r')
        await drag(page, [340, 220], [500, 380])
        await page.keyboard.down('Space')
        await touch('Start', [510, 480])
        await touch('Move', pan)
        await page.keyboard.press(key)
        assert.equal(await rows.count(), 0)
        await touch('Start', pan, [760, 480])
        await touch('End')
        await page.keyboard.up('Space')
        assert.equal(await page.locator('#properties').isVisible(), false)
        await page.getByRole('link', {name: 'Browse examples'}).waitFor()
        assert.deepEqual((await boardPanel(page)).layers, [])
    })
}

for (const {reason, alt} of cartesian({
    reason: ['touchCancel', 'Escape', 'blur', 'pinch'],
    alt: [false, true],
})) {
    test(`${reason} rolls back a touch ${alt ? 'copy' : 'drag'} and restores the previous selection for Delete`, async t => {
        const {page, touch, rows} = await touchEditor(t, {alt})
        await page.keyboard.press('r')
        await drag(page, [340, 220], [500, 380])
        await page.keyboard.press('d')
        await drag(page, [610, 220], [770, 380])
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        assert.deepEqual(await selected.allInnerTexts(), ['Diamond'])
        await touch('Start', [340, 300])
        await touch('Move', [400, 320])
        assert.deepEqual(await selected.allInnerTexts(), ['Rectangle'])
        assert.equal(await rows.count(), alt ? 3 : 2)
        if (reason === 'Escape') {
            await page.keyboard.press('Escape')
        } else if (reason === 'blur') {
            await page.evaluate(() => window.dispatchEvent(new Event('blur')))
        } else if (reason === 'pinch') {
            await touch('Start', [400, 320], [700, 320])
        }

        await touch(reason === 'touchCancel' ? 'Cancel' : 'End')
        assert.deepEqual(await selected.allInnerTexts(), ['Diamond'])
        await page.keyboard.press('Delete')
        assert.deepEqual(await rows.allInnerTexts(), ['Rectangle'])
        const [rectangle] = (await boardPanel(page)).layers
        assert.deepEqual([rectangle.x, rectangle.y], [340, 220])
    })
}
