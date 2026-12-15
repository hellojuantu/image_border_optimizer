const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {zoomPercent, editor, drag} = require('../test-support/editor.cjs')

async function layers(page) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    const bytes = await readFile(await download.path())
    return JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32BE(0))).layers.reverse()
}

async function draw(page, tool, from, to) {
    await page.keyboard.press(tool)
    await drag(page, from, to)
}

async function boxes(t) {
    const page = await editor(t)
    await draw(page, 'r', [400, 200], [480, 240])
    await draw(page, 'r', [560, 260], [640, 320])
    await page.keyboard.press('Control+a')
    return page
}

const geometry = layers => layers.map(({x, y, w, h}) => [x, y, w, h])

test('corner handles resize multiple shapes from the initial bounds in one undo step', async t => {
    const page = await boxes(t)
    const original = await layers(page)
    for (const [x, y, cursor] of [[400, 200, 'nwse'], [640, 200, 'nesw'], [400, 320, 'nesw'], [640, 320, 'nwse']]) {
        await page.mouse.move(x, y)
        assert.equal(await page.locator('#id-canvas').evaluate(canvas => canvas.style.cursor), cursor + '-resize')
    }

    await drag(page, [642, 322], [762, 442])
    const resized = await layers(page)
    assert.deepEqual(geometry(resized), [[400, 200, 120, 80], [640, 320, 120, 120]])
    assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 2)
    await page.keyboard.press('Control+z')
    assert.deepEqual(await layers(page), original)
    await page.keyboard.press('Control+y')
    await page.reload()
    await page.locator('.canvas-objects button').last().waitFor()
    assert.deepEqual(await layers(page), resized)
})

test('zoomed corner handles use screen-size hit targets and resize in board coordinates', async t => {
    const page = await boxes(t)
    const canvas = page.locator('#id-canvas')
    await canvas.dispatchEvent('wheel', {clientX: 640, clientY: 320, ctrlKey: true, deltaY: -139})
    assert.equal(await zoomPercent(page), '200')
    await page.mouse.move(648, 320)
    assert.equal(await canvas.evaluate(element => element.style.cursor), 'default')
    await drag(page, [644, 320], [764, 440])
    assert.deepEqual(geometry(await layers(page)), [[400, 200, 100, 60], [600, 290, 100, 90]])
})

for (const {shift, alt} of cartesian({
    shift: [false, true],
    alt: [false, true],
})) {
    test(`multi-selection corner resize with Shift=${shift} and Alt=${alt} respects proportions and anchor`, async t => {
        const page = await boxes(t)
        const keys = [shift && 'Shift', alt && 'Alt'].filter(Boolean)
        for (const key of keys) {
            await page.keyboard.down(key)
        }

        await drag(page, [640, 200], [700, 200])
        for (const key of keys.reverse()) {
            await page.keyboard.up(key)
        }

        const centered = {
            free: [[340, 200, 120, 40], [580, 260, 120, 60]],
            proportional: [[340, 170, 120, 60], [580, 260, 120, 90]],
        }

        const anchored = {
            free: [[400, 200, 100, 40], [600, 260, 100, 60]],
            proportional: [[400, 170, 100, 50], [600, 245, 100, 75]],
        }

        const bounds = alt ? centered : anchored
        const expected = shift ? bounds.proportional : bounds.free
        assert.deepEqual(geometry(await layers(page)), expected)
    })
}

test('groups scale proportionally, retain their membership and cannot be resized while locked', async t => {
    const page = await boxes(t)
    await page.keyboard.press('Control+g')
    await drag(page, [400, 200], [280, 200])
    const resized = await layers(page)
    assert.deepEqual(geometry(resized), [[280, 140, 120, 60], [520, 230, 120, 90]])
    assert.ok(resized[0].groupIds[0] && resized[0].groupIds[0] === resized[1].groupIds[0])
    await page.keyboard.press('Control+Shift+l')
    await drag(page, [640, 320], [760, 440])
    const locked = await layers(page)
    assert.ok(locked.every(layer => layer.locked))
    assert.deepEqual(geometry(locked), geometry(resized))
})

test('text, labels, strokes and connector anchors follow the resized group', async t => {
    const page = await editor(t)
    await draw(page, 'r', [300, 180], [380, 260])
    await page.keyboard.press('Enter')
    await page.locator('#id-text').fill('A')
    await page.keyboard.press('Escape')
    await draw(page, 'r', [500, 180], [580, 260])
    await draw(page, 'a', [385, 220], [495, 220])
    await page.keyboard.press('t')
    await page.mouse.click(410, 200)
    await page.locator('#id-text').fill('Go')
    await page.keyboard.press('Escape')
    await draw(page, 'l', [400, 230], [470, 235])
    await draw(page, 'p', [405, 240], [475, 250])
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    const original = await layers(page)
    await drag(page, [580, 260], [860, 340])
    const [a, b, arrow, text, line, pen] = await layers(page)
    assert.equal(await page.getByLabel('Font size', {exact: true}).inputValue(), '40')
    assert.equal(a.label.font, '40px system-ui')
    assert.deepEqual([text.x, text.y, text.font], [520, 180 + 2 * (original[3].y - 180), '40px system-ui'])
    assert.deepEqual([arrow.fromBinding.nodeId, arrow.toBinding.nodeId], [a.nodeId, b.nodeId])
    assert.deepEqual([arrow.fromX, arrow.fromY, arrow.toX, arrow.toY], [466, 260, 694, 260])
    assert.deepEqual([line.fromX, line.fromY, line.toX, line.toY], [500, 280, 640, 290])
    assert.deepEqual(geometry([pen]), [[510, 300, 140, 20]])
    await page.getByRole('button', {name: 'Increase font size'}).click()
    const edited = await layers(page)
    assert.equal(edited[0].label.font, '41px system-ui')
    assert.equal(edited[3].font, '41px system-ui')
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+z')
    assert.deepEqual(await layers(page), original)
})

test('Escape and cancelled pointers roll back a resize without consuming undo', async t => {
    const page = await boxes(t)
    const original = await layers(page)
    for (const action of ['Escape', 'pointercancel', 'lostpointercapture']) {
        await page.mouse.move(400, 320)
        await page.mouse.down()
        await page.mouse.move(310, 380, {steps: 3})
        if (action === 'Escape') {
            await page.keyboard.press(action)
        } else {
            await page.locator('#id-canvas').dispatchEvent(action, {pointerId: 1, isPrimary: true, pointerType: 'mouse'})
        }

        await page.mouse.up()
        assert.deepEqual(await layers(page), original)
    }

    await page.keyboard.press('Control+z')
    assert.equal((await layers(page)).length, 1)
})

test('mirroring ink around the center refreshes the path even when the stroke bounds do not change', async t => {
    const page = await editor(t)
    const ink = () => page.locator('#id-canvas').evaluate(async canvas => {
        await new Promise(requestAnimationFrame)
        const context = canvas.getContext('2d')
        return [430, 610].map(x => context.getImageData(x, 220, 1, 1).data[3] > 0)
    })

    await draw(page, 'r', [400, 200], [640, 330])
    await draw(page, 'p', [430, 220], [610, 310])
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    assert.deepEqual(await ink(), [true, false])
    await page.keyboard.down('Alt')
    await drag(page, [640, 330], [400, 330], 1)
    await page.keyboard.up('Alt')
    assert.deepEqual(await ink(), [false, true])
    await page.reload()
    await page.locator('.canvas-objects button').last().waitFor()
    assert.deepEqual(await ink(), [false, true])
})
