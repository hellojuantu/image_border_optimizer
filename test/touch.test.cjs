const {test} = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, zoomPercent, getBrowser} = require('../test-support/editor.cjs')

async function touchscreen(t, mobile = false) {
    const page = await getBrowser().newPage({
        hasTouch: true,
        isMobile: mobile,
        viewport: mobile ? {width: 390, height: 780} : {width: 1280, height: 720},
    })

    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    t.after(async () => {
        await page.close()
        assert.deepEqual(errors, [])
    })

    page.setDefaultTimeout(5000)
    await page.route('https://**/*', route => route.abort())
    await page.goto('file://' + path.resolve('dist/index.html'))
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    const client = await page.context().newCDPSession(page)
    function touch(action, ...points) {
        const touchPoints = points.map(([x, y], index) => ({id: index + 1, x, y}))
        return client.send('Input.dispatchTouchEvent', {type: 'touch' + action, touchPoints})
    }

    const pen = (type, x, y) => client.send('Input.dispatchMouseEvent', {
        pointerType: 'pen',
        type,
        x,
        y,
        button: 'left',
        buttons: type === 'mouseReleased' ? 0 : 1,
        clickCount: 1,
    })

    return {page, touch, pen, rows: page.locator('.canvas-objects button')}
}

async function waitForInk(page, x, y) {
    await page.waitForFunction(([x, y]) => {
        const canvas = document.getElementById('id-canvas')
        return canvas.getContext('2d').getImageData(x, y, 1, 1).data[3] > 0
    }, [x, y])
}

test('two-finger zoom and pan keep the same world point between the fingers without creating text', async t => {
    const {page, touch, rows} = await touchscreen(t)
    await page.keyboard.press('r')
    await touch('Start', [540, 280])
    await touch('Move', [660, 360])
    await touch('End')
    await page.keyboard.press('t')
    await touch('Start', [500, 320], [700, 320])
    await touch('Move', [460, 360], [860, 360])
    await touch('End')
    assert.equal(await zoomPercent(page), '200')
    assert.equal(await page.locator('#id-text').count(), 0)
    await waitForInk(page, 779, 340)
    await page.keyboard.press('h')
    await touch('Start', [500, 360], [700, 360])
    await touch('Move', [560, 310], [760, 310])
    await touch('End')
    assert.equal(await zoomPercent(page), '200')
    await waitForInk(page, 839, 320)
    await page.keyboard.press('v')
    await page.touchscreen.tap(839, 320)
    assert.equal(await rows.getAttribute('aria-pressed'), 'true')
    await page.keyboard.press('Control+z')
    assert.equal(await rows.count(), 0)
})

test('a second touch or browser cancellation discards provisional ink, and single taps still draw', async t => {
    const {page, touch, rows} = await touchscreen(t)
    await page.keyboard.press('p')
    await touch('Start', [420, 240])
    await touch('Move', [500, 240])
    await touch('Start', [500, 240], [700, 240])
    await touch('Move', [450, 290], [850, 290])
    await touch('End')
    await rows.first().waitFor({state: 'detached'})
    await touch('Start', [440, 300])
    await touch('Move', [600, 300])
    await touch('Cancel')
    await rows.first().waitFor({state: 'detached'})
    assert.ok(await page.getByTitle('Undo').isDisabled())
    await page.touchscreen.tap(650, 290)
    await waitForInk(page, 650, 290)
    assert.deepEqual(await rows.allInnerTexts(), ['Pen stroke'])
    await page.reload()
    await rows.first().waitFor()
    assert.deepEqual(await rows.allInnerTexts(), ['Pen stroke'])
    await waitForInk(page, 650, 290)
})

test('a pinch rolls back an accidental layer drag and restores the selection', async t => {
    const {page, touch, rows} = await touchscreen(t)
    await page.keyboard.press('r')
    await touch('Start', [410, 230])
    await touch('Move', [530, 340])
    await touch('End')
    await touch('Start', [470, 285])
    await touch('Move', [550, 330])
    await touch('Start', [550, 330], [750, 330])
    await touch('End')
    assert.equal(await rows.getAttribute('aria-pressed'), 'true')
    const {x, y} = (await boardPanel(page)).layers[0]
    assert.deepEqual([x, y], [410, 230])
    await page.keyboard.press('Control+z')
    assert.equal(await rows.count(), 0)
})

test('rotating with Properties open lets the first landscape tap draw in the chosen color', async t => {
    const {page, rows} = await touchscreen(t, true)
    const properties = page.getByRole('button', {name: 'Properties', exact: true})
    await page.getByRole('button', {name: 'Pen', exact: true}).tap()
    await properties.tap()
    await page.getByRole('button', {name: 'Red', exact: true}).tap()
    assert.equal(await properties.getAttribute('aria-expanded'), 'true')

    await page.setViewportSize({width: 780, height: 390})
    await page.waitForFunction(() => document.getElementById('id-canvas').width === 780)
    assert.equal(await properties.getAttribute('aria-expanded'), 'false')
    await page.touchscreen.tap(680, 160)
    await waitForInk(page, 680, 160)
    assert.deepEqual(await rows.allInnerTexts(), ['Pen stroke'])
    assert.equal((await boardPanel(page)).layers[0].color, '#e03131')
    await page.getByRole('button', {name: 'Undo'}).tap()
    assert.equal(await rows.count(), 0)
})

test('rotating a phone after pinching preserves the center of the drawing', async t => {
    const {page, touch} = await touchscreen(t, true)
    await page.keyboard.press('r')
    await touch('Start', [155, 340])
    await touch('Move', [235, 440])
    await touch('End')
    await page.keyboard.press('Escape')
    await touch('Start', [145, 390], [245, 390])
    await touch('Move', [95, 390], [295, 390])
    await touch('End')
    assert.equal(await zoomPercent(page), '200')
    await waitForInk(page, 115, 390)
    await page.setViewportSize({width: 780, height: 390})
    await page.waitForFunction(() => document.getElementById('id-canvas').width === 780)
    await waitForInk(page, 310, 195)
    assert.equal(await zoomPercent(page), '200')
})

for (const {contacts, finish} of cartesian({
    contacts: [2, 1],
    finish: ['End', 'Cancel'],
})) {
    test(`${contacts}-finger touch${finish} does not interrupt a stylus drawing or change its viewport`, async t => {
        const {pen, page, touch, rows} = await touchscreen(t)
        await page.keyboard.press('p')
        await pen('mousePressed', 440, 180)
        await pen('mouseMoved', 440, 215)
        await touch('Start', ...[[500, 240], [700, 240]].slice(0, contacts))
        await touch('Move', ...[[450, 290], [850, 290]].slice(0, contacts))
        await touch(finish)
        await pen('mouseMoved', 440, 300)
        await pen('mouseReleased', 440, 300)
        assert.equal(await zoomPercent(page), '100')
        assert.deepEqual(await rows.allInnerTexts(), ['Pen stroke'])
        await waitForInk(page, 440, 280)
    })
}

test('a fitted drawing stays in view when rotating a phone to portrait', async t => {
    const {page} = await touchscreen(t, true)
    await page.setViewportSize({width: 844, height: 390})
    await page.getByRole('link', {name: 'Browse examples'}).click()
    await page.getByRole('link', {name: 'Release flow'}).click()
    await page.locator('.canvas-objects button').nth(7).waitFor({state: 'attached'})
    const before = Number(await zoomPercent(page))
    await page.setViewportSize({width: 390, height: 844})
    await page.waitForFunction(() => document.getElementById('id-canvas').width === 390)
    const after = Number(await zoomPercent(page))
    assert.ok(after < before)
    await page.keyboard.press('Shift+1')
    assert.equal(Number(await zoomPercent(page)), after)
})

test('a pen takes over a provisional touch without leaving a dot or losing the next stroke', async t => {
    const {pen, page, touch} = await touchscreen(t)
    await page.keyboard.press('p')
    await touch('Start', [710, 210])
    await touch('Move', [712, 212])
    for (const x of [400, 550]) {
        await pen('mousePressed', x, 180)
        await pen('mouseMoved', x, 240)
        if (x === 550) {
            await touch('End')
        }

        await pen('mouseReleased', x, 320)
    }

    const strokes = async () => (await boardPanel(page)).layers.map(({x, y, h}) => [x, y, h])
    assert.deepEqual(await strokes(), [[549.5, 180, 140], [399.5, 180, 140]])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await strokes(), [[399.5, 180, 140]])
    await page.touchscreen.tap(710, 210)
    await waitForInk(page, 710, 210)
})

test('a second contact after Escape and undo cannot revive the old rectangle frame', async t => {
    const {page, touch, rows} = await touchscreen(t)
    await page.keyboard.press('r')
    await touch('Start', [330, 180])
    await touch('Move', [575, 406])
    await touch('End')
    await touch('Start', [330, 180])
    await touch('Move', [300, 160])
    await touch('End')
    await touch('Start', [450, 280])
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+z')
    await touch('Start', [450, 280], [700, 300])
    await touch('End')
    await waitForInk(page, 330, 240)
    assert.equal(await rows.getAttribute('aria-pressed'), 'false')
    const oldFrame = await page.locator('#id-canvas').evaluate(canvas => {
        const pixels = canvas.getContext('2d').getImageData(299, 240, 2, 1).data
        return pixels[3] + pixels[7]
    })

    assert.equal(oldFrame, 0)
})
