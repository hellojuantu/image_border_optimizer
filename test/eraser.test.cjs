const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {setWidth, setZoom, editor, drag, mouseInput} = require('../test-support/editor.cjs')

async function board(t) {
    const page = await editor(t)
    await page.getByTitle('Pen', {exact: true}).click()
    await setWidth(page, 4)
    for (const x of [380, 520]) {
        await drag(page, [x, 180], [x, 300])
    }

    await page.keyboard.press('e')
    return page
}

async function alpha(page, x, y) {
    return page.locator('#id-canvas').evaluate(async (canvas, [x, y]) => {
        await new Promise(requestAnimationFrame)
        return canvas.getContext('2d').getImageData(x, y, 1, 1).data[3]
    }, [x, y])
}

async function sweep(page, path, y) {
    await page.mouse.move(path.from, y)
    await page.mouse.down()
    await page.mouse.move(path.to, y)
}

for (const {path, y} of cartesian({
    path: [
        {from: 320, to: 580, retrace: 480, erased: 380, recovered: 520},
        {from: 580, to: 320, retrace: 420, erased: 520, recovered: 380},
    ],
    y: [240, 300],
})) {
    test(`a fast sweep previews the whole stroke and commits on release as one undo step [${path.from}→${path.to}, y=${y}]`, async t => {
        const page = await board(t)
        const canvas = page.locator('#id-canvas')
        const rows = page.locator('.canvas-objects button')
        assert.match(await canvas.evaluate(el => getComputedStyle(el).cursor), /url\(/)
        await sweep(page, path, y)
        assert.equal(await rows.count(), 2)
        for (const x of [380, 520]) {
            const preview = await alpha(page, x, 200)
            assert.ok(preview > 0 && preview < 128)
        }

        await page.mouse.up()
        await rows.first().waitFor({state: 'detached'})
        await page.keyboard.press('Control+z')
        assert.equal(await rows.count(), 2)
        assert.equal(await alpha(page, 380, 200), 255)
        await page.keyboard.press('Control+Shift+z')
        assert.equal(await rows.count(), 0)
    })

    test(`Escape and pointer cancellation clear the preview without creating history [${path.from}→${path.to}, y=${y}]`, async t => {
        const page = await board(t)
        for (const type of ['Escape', 'pointercancel', 'lostpointercapture']) {
            await sweep(page, path, y)
            assert.ok(await alpha(page, 380, 200) < 128)
            if (type === 'Escape') {
                await page.keyboard.press(type)
            } else {
                await page.locator('#id-canvas').dispatchEvent(type, {pointerId: 1, isPrimary: true, pointerType: 'mouse'})
            }

            assert.equal(await alpha(page, 380, 200), 255)
            await page.mouse.up()
            assert.equal(await page.locator('.canvas-objects button').count(), 2)
        }

        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('.canvas-objects button').count(), 1)
    })

    test(`Alt recovers only retraced objects and erasing one grouped object includes its siblings [${path.from}→${path.to}, y=${y}]`, async t => {
        const page = await board(t)
        const rows = page.locator('.canvas-objects button')
        await sweep(page, path, y)
        await page.keyboard.down('Alt')
        await page.mouse.move(path.retrace, y)
        await page.keyboard.up('Alt')
        await page.mouse.up()
        await rows.nth(1).waitFor({state: 'detached'})
        assert.equal(await alpha(page, path.erased, 200), 0)
        assert.equal(await alpha(page, path.recovered, 200), 255)
        await page.keyboard.press('Control+z')
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press('e')
        await page.mouse.click(path.erased, y)
        await rows.first().waitFor({state: 'detached'})
    })
}

for (const {zoom, slope} of cartesian({
    zoom: [100, 5],
    slope: [0, 33],
})) {
    test(`a one-pixel group member catches fast sweeps and Alt retraces [${zoom}%, rise=${slope}]`, async t => {
        const page = await editor(t)
        const rows = page.locator('.canvas-objects button')
        await page.keyboard.press('r')
        await drag(page, [640, 220], [640 + 100 / zoom, 500], 1)
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await page.keyboard.press('r')
        await drag(page, [840, 550], [920, 640])
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press('e')
        await setZoom(page, zoom)
        const {y, height} = await page.locator('.center').boundingBox()
        const middle = y + height / 2
        const from = [490, middle - slope]
        const to = [791, middle + slope]
        const sibling = () => alpha(page, 640 + 240 * zoom / 100, middle + (595 - middle) * zoom / 100)
        assert.equal(await sibling(), 255)
        await page.mouse.move(...from)
        await page.mouse.down()
        await page.mouse.move(...to)
        const preview = await sibling()
        assert.ok(preview > 0 && preview < 128)
        await page.keyboard.down('Alt')
        await page.mouse.move(...from)
        await page.mouse.up()
        await page.keyboard.up('Alt')
        assert.equal(await sibling(), 255)
        assert.equal(await rows.count(), 2)
        await drag(page, from, to, 1)
        await rows.first().waitFor({state: 'detached'})
    })
}

for (const {reverse, steps} of cartesian({
    reverse: [false, true],
    steps: [1, 20],
})) {
    test(`a filled diamond edge catches the same sweep and Alt retrace [reverse=${reverse}, steps=${steps}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('d')
        await setWidth(page, 4)
        await drag(page, [400, 200], [600, 400])
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await page.keyboard.press('r')
        await drag(page, [700, 300], [820, 420])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press('e')

        const path = [[320, 380], [543, 157]]
        const [from, to] = reverse ? path.reverse() : path
        const sibling = () => alpha(page, 755, 355)
        assert.equal(await sibling(), 255)
        await page.mouse.move(...from)
        await page.mouse.down()
        await page.mouse.move(...to, {steps})
        const preview = await sibling()
        assert.ok(preview > 0 && preview < 128)
        await page.keyboard.down('Alt')
        await page.mouse.move(...from, {steps})
        await page.mouse.up()
        await page.keyboard.up('Alt')
        assert.equal(await sibling(), 255)
        assert.equal(await page.locator('.canvas-objects button').count(), 2)
    })
}

for (const {tool, fill} of cartesian({
    tool: ['o', 'd'],
    fill: ['Sky', 'Clear'],
})) {
    test(`a flat shape can be erased on its outer dashed stroke [${tool}, ${fill}]`, async t => {
        const page = await editor(t)
        await setZoom(page, 800)
        await page.keyboard.press(tool)
        await setWidth(page, 4)
        await page.getByRole('button', {name: 'Dashed', exact: true}).click()
        await page.getByRole('button', {name: `Fill ${fill}`}).click()
        await drag(page, [360, 200], [840, 240])
        await page.keyboard.press('e')
        assert.equal(await alpha(page, 808, 210), 255)
        await page.mouse.click(808, 210)
        assert.equal(await alpha(page, 808, 210), 0)
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
    })
}

for (const {edge, opacity} of cartesian({
    edge: [340, 579],
    opacity: [50, 20],
})) {
    test(`hollow shapes survive interior passes and preserve opacity after a cancelled edge hit [x=${edge}, ${opacity}%]`, async t => {
        const page = await editor(t)
        await page.getByTitle('Rectangle', {exact: true}).click()
        await drag(page, [340, 180], [580, 340])
        await page.getByLabel('Opacity').fill(String(opacity))
        await page.getByTitle('Eraser', {exact: true}).click()
        await drag(page, [380, 250], [540, 250])
        const normal = await alpha(page, edge, 200)
        assert.ok(Math.abs(normal - opacity * 255 / 100) < 7.5)
        await page.mouse.move(edge, 250)
        await page.mouse.down()
        const preview = await alpha(page, edge, 200)
        assert.ok(preview > 0 && preview < normal / 2)
        await page.keyboard.press('Escape')
        await page.mouse.up()
        assert.equal(await alpha(page, edge, 200), normal)
    })
}

for (const {direction, move} of cartesian({
    direction: ['right', 'left'],
    move: ['partial', 'none'],
})) {
    test(`eraser sweeps ${direction} through release with move=${move}`, async t => {
        const page = await board(t)
        const send = await mouseInput(page)
        const right = direction === 'right'
        const [start, end] = right ? [320, 590] : [590, 320]
        await send('mousePressed', start, 240)
        if (move === 'partial') {
            await send('mouseMoved', 440, 240)
        }

        await send('mouseReleased', end, 240)
        const rows = page.locator('.canvas-objects button')
        await rows.first().waitFor({state: 'detached'})
        await page.keyboard.press('Control+z')
        assert.equal(await rows.count(), 2)
    })
}

for (const {tip, width} of cartesian({tip: [360, 680], width: [2, 4]})) {
    test(`the eraser respects the rounded stroke join at a sharp diamond tip [x=${tip}, ${width}px]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('d')
        await setWidth(page, width)
        await drag(page, [360, 200], [680, 280])
        await page.keyboard.press('e')
        const outside = tip === 360 ? tip - 4 : tip + 4
        await page.mouse.click(outside, 240)
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        const rows = page.locator('.canvas-objects button')
        assert.equal(await rows.count(), 1)
        await page.mouse.click(tip, 240)
        await rows.first().waitFor({state: 'detached'})
        await page.keyboard.press('Control+z')
        assert.equal(await rows.count(), 1)
    })
}
