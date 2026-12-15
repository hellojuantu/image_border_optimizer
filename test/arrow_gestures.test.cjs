const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, boardPanel} = require('../test-support/editor.cjs')

async function diagram(t, fill) {
    const page = await editor(t)
    for (const x of [300, 700]) {
        await page.keyboard.press('r')
        if (fill && x === 700) {
            await page.getByRole('button', {name: 'Fill ' + fill, exact: true}).click()
        }

        await drag(page, [x, 160], [x + 100, 240])
    }

    await page.keyboard.press('a')
    return page
}

async function cancel(page, action) {
    if (action === 'Escape') {
        await page.keyboard.press(action)
    } else {
        await page.locator('#id-canvas').dispatchEvent(action, {pointerId: 1, isPrimary: true, pointerType: 'mouse'})
    }

    await page.mouse.up()
}

async function hasInk(page, x) {
    return page.locator('#id-canvas').evaluate(async (canvas, x) => {
        await new Promise(requestAnimationFrame)
        return canvas.getContext('2d').getImageData(x, 200, 1, 1).data[3] > 0
    }, x)
}

for (const {key, input} of cartesian({
    key: ['Control', 'Shift'],
    input: ['pressure', 'return'],
})) {
    test(`a snapped arrow ending at the press point adds no history [${key}, ${input}]`, async t => {
        const page = await diagram(t)
        const client = await page.context().newCDPSession(page)
        const send = (type, x, force, modifiers = 0) => client.send('Input.dispatchMouseEvent', {
            type,
            x,
            y: 209,
            pointerType: input === 'pressure' ? 'pen' : 'mouse',
            force,
            modifiers,
            button: 'left',
            buttons: type === 'mouseReleased' ? 0 : 1,
            clickCount: 1,
        })

        const modifiers = key === 'Control' ? 2 : 8
        await send('mousePressed', 405, 0.2)
        await send('mouseMoved', input === 'pressure' ? 405 : 550, 0.6)
        await page.keyboard.down(key)
        if (input === 'return') {
            await send('mouseMoved', 405, 0.6, modifiers)
        }

        await send('mouseReleased', 405, 0, modifiers)
        await page.keyboard.up(key)
        assert.deepEqual((await boardPanel(page)).layers.map(layer => layer.type), ['rect', 'rect'])
        await page.keyboard.press('Control+z')
        assert.equal((await boardPanel(page)).layers.length, 1)
    })
}

for (const {end, gesture} of cartesian({
    end: ['from', 'to'],
    gesture: ['snap', 'return'],
})) {
    test(`an unchanged binding preserves manual order and redo [${end}, ${gesture}]`, async t => {
        const page = await diagram(t, 'Rose')
        const right = gesture === 'snap' ? 695 : 750
        const points = end === 'to' ? [405, right] : [right, 405]
        await drag(page, [points[0], 200], [points[1], 200])
        const sendBackward = page.getByRole('button', {name: 'Send backward'})
        await sendBackward.click()
        await sendBackward.click()
        const back = await boardPanel(page)
        assert.equal(back.layers[2].type, 'arrow')
        await page.keyboard.press('Control+z')
        const middle = await boardPanel(page)
        const arrow = middle.layers[1]
        assert.equal(arrow.type, 'arrow')
        await page.locator('.canvas-objects button').nth(1).press('Space')
        const x = arrow[end + 'X']
        await page.mouse.move(x, 200)
        await page.mouse.down()
        await page.mouse.move(x - 1, 200)
        if (gesture === 'return') {
            const shaft = () => page.locator('#id-canvas').evaluate(async canvas => {
                await new Promise(requestAnimationFrame)
                return Array.from(canvas.getContext('2d').getImageData(720, 200, 1, 1).data)
            })

            assert.deepEqual(await shaft(), [30, 30, 30, 255])
            await page.mouse.move(x, 200)
            assert.deepEqual(await shaft(), [255, 201, 201, 255])
        }

        await page.mouse.up()
        assert.deepEqual(await boardPanel(page), middle)
        await page.keyboard.press('Control+Shift+z')
        assert.deepEqual(await boardPanel(page), back)
    })
}

for (const {action, source} of cartesian({
    action: ['Escape', 'pointercancel', 'lostpointercapture'],
    source: [
        {name: 'bound', creationX: 350, rebindX: 405},
        {name: 'free', creationX: 450, rebindX: 450},
    ],
})) {
    test(`${action} discards a new connector with a ${source.name} start without adding an undo step`, async t => {
        const page = await diagram(t)
        await page.mouse.move(source.creationX, 200)
        await page.mouse.down()
        await page.mouse.move(750, 200, {steps: 4})
        assert.ok(await hasInk(page, 550))
        await cancel(page, action)
        assert.equal(await hasInk(page, 550), false)
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle', 'Rectangle'])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle'])
    })

    test(`${action} restores a dragged endpoint and its binding with a ${source.name} start`, async t => {
        const page = await diagram(t)
        await drag(page, [source.rebindX, 200], [695, 200])
        await page.mouse.move(694, 200)
        await page.mouse.down()
        await page.mouse.move(560, 330, {steps: 4})
        assert.equal(await hasInk(page, 650), false)
        await cancel(page, action)
        assert.ok(await hasInk(page, 650))
        await drag(page, [750, 160], [850, 160])
        assert.ok(await hasInk(page, 745))
        await page.keyboard.press('Control+z')
        assert.equal(await hasInk(page, 745), false)
        await page.keyboard.press('Control+z')
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Rectangle', 'Rectangle'])
    })
}
