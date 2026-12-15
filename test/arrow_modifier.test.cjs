const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, boardPanel} = require('../test-support/editor.cjs')

async function diagram(t) {
    const page = await editor(t)
    for (const x of [300, 700]) {
        await page.keyboard.press('r')
        await drag(page, [x, 160], [x + 100, 240])
    }

    await page.keyboard.press('a')
    return page
}

async function ink(page, ...xs) {
    return page.locator('#id-canvas').evaluate(async (canvas, xs) => {
        await new Promise(requestAnimationFrame)
        const context = canvas.getContext('2d')
        return xs.map(x => context.getImageData(x, 200, 1, 1).data[3] > 0)
    }, xs)
}

for (const {key, direction} of cartesian({
    key: ['Control', 'Meta'],
    direction: ['right', 'left'],
})) {
    test(`${key} hides the hover outline and draws an unbound arrow pointing ${direction} through both boxes`, async t => {
        const page = await diagram(t)
        const rightward = direction === 'right'
        const [from, to] = rightward ? [350, 750] : [750, 350]
        const outline = from - 51
        await page.mouse.move(from, 200)
        assert.deepEqual(await ink(page, outline), [true])
        await page.keyboard.down(key)
        assert.deepEqual(await ink(page, outline), [false])
        await page.keyboard.up(key)
        assert.deepEqual(await ink(page, outline), [true])
        await page.keyboard.down(key)
        await drag(page, [from, 200], [to, 200])
        await page.keyboard.up(key)
        await drag(page, [350, 240], [350, 360])
        await drag(page, [750, 240], [750, 360])
        assert.deepEqual(await ink(page, 375, 550, 725), [true, true, true])
    })
}

for (const {key, deltaX} of cartesian({
    key: ['Control', 'Meta'],
    deltaX: [400, -400],
})) {
    test(`wheel pan keeps arrow hover under the stationary pointer after ${key} [dx=${deltaX}]`, async t => {
        const page = await diagram(t)
        const x = deltaX > 0 ? 350 : 750
        await page.mouse.move(x, 200)
        const pan = () => page.locator('#id-canvas').dispatchEvent('wheel', {clientX: x, clientY: 200, deltaX})
        const outlines = () => ink(page, x - deltaX - 51, x - 51)
        await pan()
        assert.deepEqual(await outlines(), [false, true])
        await page.keyboard.down(key)
        assert.deepEqual(await outlines(), [false, false])
        await page.keyboard.up(key)
        assert.deepEqual(await outlines(), [false, true])
        await pan()
        assert.deepEqual(await outlines(), [false, false])
    })
}

async function panWithoutSnapshot(page, deltaX) {
    const captures = await page.locator('#id-canvas').evaluate(async (canvas, deltaX) => {
        const stringify = JSON.stringify
        let count = 0
        JSON.stringify = function (value, ...args) {
            if (Array.isArray(value?.layers)) {
                count++
            }

            return stringify(value, ...args)
        }

        try {
            canvas.dispatchEvent(new WheelEvent('wheel', {bubbles: true, deltaX}))
            await new Promise(requestAnimationFrame)
        } finally {
            JSON.stringify = stringify
        }

        return count
    }, deltaX)

    assert.equal(captures, 0)
}

for (const {shift, deltaX} of cartesian({shift: [true, false], deltaX: [-1, 1]})) {
    test(`stationary midpoint preview follows Shift before and after pan [shift=${shift}, dx=${deltaX}]`, async t => {
        const page = await diagram(t)
        if (!shift) {
            await page.keyboard.down('Shift')
        }

        await page.mouse.move(405, 205)
        assert.deepEqual(await ink(page, 402), [shift])
        if (shift) {
            await page.keyboard.down('Shift')
        } else {
            await page.keyboard.up('Shift')
        }

        assert.deepEqual(await ink(page, 402), [!shift])
        await panWithoutSnapshot(page, deltaX)
        assert.deepEqual(await ink(page, 402 - deltaX), [!shift])
        await page.mouse.down()
        await page.mouse.move(600, 205)
        await page.mouse.up()
        await page.keyboard.up('Shift')
        const [arrow] = (await boardPanel(page)).layers
        assert.equal(arrow.fromBinding.y === 0.5, !shift)
    })
}

for (const {end, deltaX} of cartesian({end: [550, 590], deltaX: [-100, 100]})) {
    test(`wheel clears the released endpoint hover under a stationary pointer [end=${end}, dx=${deltaX}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('a')
        await drag(page, [400, 200], [550, 200])
        if (end === 550) {
            await page.mouse.click(end, 200)
        } else {
            await drag(page, [550, 200], [end, 200])
        }

        assert.deepEqual(await ink(page, end + 8), [true])
        await panWithoutSnapshot(page, deltaX)
        assert.deepEqual(await ink(page, end + 8 - deltaX), [false])
    })
}

async function penClick(page, {x, y, modifiers, start, change}) {
    const client = await page.context().newCDPSession(page)
    for (const [type, force] of [['mousePressed', start], ['mouseMoved', change], ['mouseReleased', 0]]) {
        await client.send('Input.dispatchMouseEvent', {
            type,
            force,
            pointerType: 'pen',
            x,
            y,
            modifiers,
            button: 'left',
            buttons: type === 'mouseReleased' ? 0 : 1,
            clickCount: 1,
        })
    }
}

for (const {pressure: [start, change], x} of cartesian({
    pressure: [[0.1, 0.7], [0.9, 0.2]],
    x: [550, 475],
})) {
    test(`Shift-click with only a pen pressure change deselects the arrow without detaching it or adding history [${start}→${change}, x=${x}]`, async t => {
        const page = await diagram(t)
        await drag(page, [405, 200], [695, 200])
        const {layers} = await boardPanel(page)
        assert.ok(layers[0].fromBinding && layers[0].toBinding)
        await penClick(page, {x, y: 200, modifiers: 8, start, change})
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 0)
        assert.deepEqual((await boardPanel(page)).layers, layers)
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, layers.slice(1))
    })
}

for (const {key, endX} of cartesian({
    key: ['Control', 'Meta'],
    endX: [750, 790],
})) {
    test(`changing the modifier before release only detaches the end being placed [${key}, x=${endX}]`, async t => {
        const page = await diagram(t)
        await page.mouse.move(405, 200)
        await page.mouse.down()
        await page.mouse.move(endX, 200)
        await page.keyboard.down(key)
        assert.deepEqual(await ink(page, 375, 725), [false, true])
        await page.mouse.up()
        await page.keyboard.up(key)
        const [arrow] = (await boardPanel(page)).layers
        assert.ok(arrow.fromBinding)
        assert.equal(arrow.toBinding, undefined)
        assert.equal(arrow.toX, endX)
        await drag(page, [350, 240], [400, 240])
        assert.deepEqual(await ink(page, 430, 725), [false, true])
    })
}

for (const {key, moveBy} of cartesian({
    key: ['Meta', 'Control'],
    moveBy: [100, 200],
})) {
    test(`endpoint edits respond to modifier changes without another pointer move and undo restores the binding [${key}, box +${moveBy}px]`, async t => {
        const page = await diagram(t)
        await drag(page, [405, 200], [695, 200])
        await page.keyboard.down(key)
        await page.mouse.move(694, 200)
        await page.mouse.down()
        await page.mouse.move(686, 200)
        assert.deepEqual(await ink(page, 375, 693), [false, false])
        await page.keyboard.up(key)
        assert.deepEqual(await ink(page, 693), [true])
        await page.keyboard.down(key)
        await page.mouse.up()
        await page.keyboard.up(key)
        const [free] = (await boardPanel(page)).layers
        assert.equal(free.toBinding, undefined)
        assert.equal(free.toX, 686)
        await page.keyboard.press('Control+z')
        await drag(page, [750, 240], [750 + moveBy, 240])
        assert.deepEqual(await ink(page, 670 + moveBy), [true])
    })
}

for (const {bound, force} of cartesian({
    bound: [true, false],
    force: [0.1, 0.9],
})) {
    test(`pen pressure alone preserves endpoint binding and undo history [bound=${bound}, force=${force}]`, async t => {
        const page = await diagram(t)
        if (!bound) {
            await page.keyboard.down('Control')
        }

        await drag(page, [550, 200], [750, 200])
        if (!bound) {
            await page.keyboard.up('Control')
        }

        const {layers} = await boardPanel(page)
        const [arrow] = layers
        assert.equal(!!arrow.toBinding, bound)
        await penClick(page, {x: arrow.toX, y: arrow.toY, modifiers: bound ? 2 : 0, start: 0.5, change: force})
        assert.deepEqual((await boardPanel(page)).layers, layers)
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, layers.slice(1))
    })
}
