const {test} = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, zoomPercent, getBrowser, editor, mouseInput} = require('../test-support/editor.cjs')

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

    return {page, touch, pen: penInput(client), rows: page.locator('.canvas-objects button')}
}

function penInput(client) {
    return (type, x, y) => client.send('Input.dispatchMouseEvent', {
        pointerType: 'pen',
        type,
        x,
        y,
        button: 'left',
        buttons: type === 'mouseReleased' ? 0 : 1,
        clickCount: 1,
    })
}

async function waitForInk(page, x, y) {
    await page.waitForFunction(([x, y]) => {
        const canvas = document.getElementById('id-canvas')
        return canvas.getContext('2d').getImageData(x, y, 1, 1).data[3] > 0
    }, [x, y])
}

for (const {tool, moveAfterPen, secondTap} of cartesian({
    tool: ['a', 'p'],
    moveAfterPen: [true, false],
    secondTap: [null, [720, 280], [1100, 400]],
})) {
    test(`a pen tap cannot finish a mouse drag [${tool}, move after tap=${moveAfterPen}, second tap=${secondTap}]`, async t => {
        const {page, pen, rows} = await touchscreen(t)
        await page.keyboard.press(tool)
        await page.mouse.move(340, 180)
        await page.mouse.down()
        await page.mouse.move(340, 240)
        await pen('mousePressed', 720, 280)
        await pen('mouseReleased', 720, 280)
        if (secondTap) {
            await pen('mousePressed', ...secondTap)
            await pen('mouseReleased', ...secondTap)
        }

        assert.equal(await rows.count(), 0)
        if (moveAfterPen) {
            await page.mouse.move(340, 360)
        }

        await page.mouse.up()
        const {layers} = await boardPanel(page)
        assert.equal(layers.length, 1)
        const [shape] = layers
        const end = moveAfterPen ? 360 : 240
        if (tool === 'a') {
            assert.deepEqual([shape.fromX, shape.fromY, shape.toX, shape.toY], [340, 180, 340, end])
        } else {
            assert.deepEqual([shape.x, shape.y, shape.w, shape.h], [339.5, 180, 1, end - 180])
        }
    })
}

for (const {loseCapture, blockPointerUp} of cartesian({
    loseCapture: [true, false],
    blockPointerUp: [true, false],
})) {
    test(`pen taps over Properties leave the mouse release intact [lost=${loseCapture}, blocked=${blockPointerUp}]`, async t => {
        const intercept = () => {
            window.addEventListener('pointerup', event => {
                if (event.pointerType === 'mouse') {
                    event.stopImmediatePropagation()
                }
            }, true)
        }

        const page = await editor(t, blockPointerUp ? intercept : null)
        const mouse = await mouseInput(page)
        const pen = penInput(await page.context().newCDPSession(page))
        await page.keyboard.press('a')
        if (loseCapture) {
            await page.locator('#id-canvas').evaluate(canvas => {
                canvas.addEventListener('pointerdown', event => canvas.releasePointerCapture(event.pointerId), {once: true})
            })
        }

        await mouse('mousePressed', 340, 200)
        await pen('mousePressed', 1100, 400)
        await pen('mouseReleased', 1100, 400)
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
        await mouse('mouseReleased', 1150, 260)
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.map(({toX, toY}) => [toX, toY]), [[1150, 260]])
    })
}

for (const {scale, panX} of cartesian({
    scale: [2, 1.5],
    panX: [60, -60],
})) {
    test(`two-finger zoom and pan keep the same world point between the fingers without creating text [${scale}x, pan ${panX}]`, async t => {
        const {page, touch, rows} = await touchscreen(t)
        await page.keyboard.press('r')
        await touch('Start', [540, 280])
        await touch('Move', [660, 360])
        await touch('End')
        await page.keyboard.press('t')
        await touch('Start', [500, 320], [700, 320])
        await touch('Move', [660 - 100 * scale, 360], [660 + 100 * scale, 360])
        await touch('End')
        assert.equal(await zoomPercent(page), String(scale * 100))
        assert.equal(await page.locator('#id-text').count(), 0)
        const edge = 660 + 60 * scale - 1
        await waitForInk(page, edge, 340)
        await page.keyboard.press('h')
        await touch('Start', [500, 360], [700, 360])
        await touch('Move', [500 + panX, 310], [700 + panX, 310])
        await touch('End')
        assert.equal(await zoomPercent(page), String(scale * 100))
        await waitForInk(page, edge + panX, 320)
        await page.keyboard.press('v')
        await page.touchscreen.tap(edge + panX, 320)
        assert.equal(await rows.getAttribute('aria-pressed'), 'true')
        await page.keyboard.press('Control+z')
        assert.equal(await rows.count(), 0)
    })
}

for (const {scale, cancelX} of cartesian({
    scale: [2, 1.5],
    cancelX: [600, 340],
})) {
    test(`a second touch or browser cancellation discards provisional ink, and single taps still draw [${scale}x, cancel at ${cancelX}]`, async t => {
        const {page, touch, rows} = await touchscreen(t)
        await page.keyboard.press('p')
        await touch('Start', [420, 240])
        await touch('Move', [500, 240])
        await touch('Start', [500, 240], [700, 240])
        await touch('Move', [650 - 100 * scale, 290], [650 + 100 * scale, 290])
        await touch('End')
        assert.equal(await zoomPercent(page), String(scale * 100))
        await rows.first().waitFor({state: 'detached'})
        await touch('Start', [440, 300])
        await touch('Move', [cancelX, 300])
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
}

for (const {dragX, finish} of cartesian({
    dragX: [550, 390],
    finish: ['End', 'Cancel'],
})) {
    test(`a pinch rolls back an accidental layer drag and restores the selection [drag to ${dragX}, ${finish}]`, async t => {
        const {page, touch, rows} = await touchscreen(t)
        await page.keyboard.press('r')
        await touch('Start', [410, 230])
        await touch('Move', [530, 340])
        await touch('End')
        await touch('Start', [470, 285])
        await touch('Move', [dragX, 330])
        await touch('Start', [dragX, 330], [750, 330])
        await touch(finish)
        assert.equal(await rows.getAttribute('aria-pressed'), 'true')
        const {x, y} = (await boardPanel(page)).layers[0]
        assert.deepEqual([x, y], [410, 230])
        await page.keyboard.press('Control+z')
        assert.equal(await rows.count(), 0)
    })
}

for (const {color, tapX} of cartesian({
    color: [
        {name: 'Red', hex: '#e03131'},
        {name: 'Blue', hex: '#1971c2'},
    ],
    tapX: [680, 100],
})) {
    test(`rotating with Properties open lets the first landscape tap draw in the chosen color [${color.name}, tap at ${tapX}]`, async t => {
        const {page, rows} = await touchscreen(t, true)
        const properties = page.getByRole('button', {name: 'Properties', exact: true})
        await page.getByRole('button', {name: 'Pen', exact: true}).tap()
        await properties.tap()
        await page.getByRole('button', {name: color.name, exact: true}).tap()
        assert.equal(await properties.getAttribute('aria-expanded'), 'true')

        await page.setViewportSize({width: 780, height: 390})
        await page.waitForFunction(() => document.getElementById('id-canvas').width === 780)
        assert.equal(await properties.getAttribute('aria-expanded'), 'false')
        await page.touchscreen.tap(tapX, 160)
        await waitForInk(page, tapX, 160)
        assert.deepEqual(await rows.allInnerTexts(), ['Pen stroke'])
        assert.equal((await boardPanel(page)).layers[0].color, color.hex)
        await page.getByRole('button', {name: 'Undo'}).tap()
        assert.equal(await rows.count(), 0)
    })
}

for (const {scale, halfWidth} of cartesian({
    scale: [2, 1.5],
    halfWidth: [40, 60],
})) {
    test(`rotating a phone after pinching preserves the center of the drawing [${scale}x, width ${halfWidth * 2}]`, async t => {
        const {page, touch} = await touchscreen(t, true)
        await page.keyboard.press('r')
        await touch('Start', [195 - halfWidth, 340])
        await touch('Move', [195 + halfWidth, 440])
        await touch('End')
        await page.keyboard.press('Escape')
        await touch('Start', [145, 390], [245, 390])
        await touch('Move', [195 - 50 * scale, 390], [195 + 50 * scale, 390])
        await touch('End')
        assert.equal(await zoomPercent(page), String(scale * 100))
        await waitForInk(page, 195 - halfWidth * scale, 390)
        await page.setViewportSize({width: 780, height: 390})
        await page.waitForFunction(() => document.getElementById('id-canvas').width === 780)
        await waitForInk(page, 390 - halfWidth * scale, 195)
        assert.equal(await zoomPercent(page), String(scale * 100))
    })
}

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

for (const {example, width} of cartesian({
    example: ['Release flow', 'Sprint retrospective'],
    width: [390, 430],
})) {
    test(`a fitted drawing stays in view when rotating a phone to portrait [${example}, ${width}px]`, async t => {
        const {page} = await touchscreen(t, true)
        await page.setViewportSize({width: 844, height: width})
        await page.getByRole('link', {name: 'Browse examples'}).click()
        await page.getByRole('link', {name: example}).click()
        await page.locator('.canvas-objects button').nth(7).waitFor({state: 'attached'})
        const before = Number(await zoomPercent(page))
        await page.setViewportSize({width, height: 844})
        await page.waitForFunction(width => document.getElementById('id-canvas').width === width, width)
        const after = Number(await zoomPercent(page))
        assert.ok(after < before)
        await page.keyboard.press('Shift+1')
        assert.equal(Number(await zoomPercent(page)), after)
    })
}

for (const {drift, finish} of cartesian({
    drift: [2, 40],
    finish: ['End', 'Cancel'],
})) {
    test(`a pen takes over a provisional touch without leaving a dot or losing the next stroke [drift ${drift}, ${finish}]`, async t => {
        const {pen, page, touch} = await touchscreen(t)
        await page.keyboard.press('p')
        await touch('Start', [710, 210])
        await touch('Move', [710 + drift, 210 + drift])
        for (const x of [400, 550]) {
            await pen('mousePressed', x, 180)
            await pen('mouseMoved', x, 240)
            if (x === 550) {
                await touch(finish)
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
}

for (const {left, top} of cartesian({
    left: [300, 370],
    top: [160, 210],
})) {
    test(`a second contact after Escape and undo cannot revive the old rectangle frame [corner ${left}, ${top}]`, async t => {
        const {page, touch, rows} = await touchscreen(t)
        await page.keyboard.press('r')
        await touch('Start', [330, 180])
        await touch('Move', [575, 406])
        await touch('End')
        await touch('Start', [330, 180])
        await touch('Move', [left, top])
        await touch('End')
        await touch('Start', [450, 280])
        await page.keyboard.press('Escape')
        await page.keyboard.press('Control+z')
        await touch('Start', [450, 280], [700, 300])
        await touch('End')
        await waitForInk(page, 330, 240)
        assert.equal(await rows.getAttribute('aria-pressed'), 'false')
        const oldFrame = await page.locator('#id-canvas').evaluate((canvas, left) => {
            const pixels = canvas.getContext('2d').getImageData(left - 1, 240, 2, 1).data
            return pixels[3] + pixels[7]
        }, left)

        assert.equal(oldFrame, 0)
    })
}
