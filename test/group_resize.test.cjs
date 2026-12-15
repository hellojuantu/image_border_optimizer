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

function scaledBoxes(sx, sy, x = 400, y = 200) {
    return [[x, y, 80 * sx, 40 * sy], [x + 160 * sx, y + 60 * sy, 80 * sx, 60 * sy]]
}

for (const {dx, dy} of cartesian({
    dx: [120, -60],
    dy: [120, -60],
})) {
    test(`corner handles resize multiple shapes from the initial bounds in one undo step [dx=${dx}, dy=${dy}]`, async t => {
        const page = await boxes(t)
        const original = await layers(page)
        for (const [x, y, cursor] of [[400, 200, 'nwse'], [640, 200, 'nesw'], [400, 320, 'nesw'], [640, 320, 'nwse']]) {
            await page.mouse.move(x, y)
            assert.equal(await page.locator('#id-canvas').evaluate(canvas => canvas.style.cursor), cursor + '-resize')
        }

        await drag(page, [642, 322], [642 + dx, 322 + dy])
        const resized = await layers(page)
        assert.deepEqual(geometry(resized), scaledBoxes(1 + dx / 240, 1 + dy / 120))
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 2)
        await page.keyboard.press('Control+z')
        assert.deepEqual(await layers(page), original)
        await page.keyboard.press('Control+y')
        await page.reload()
        await page.locator('.canvas-objects button').last().waitFor()
        assert.deepEqual(await layers(page), resized)
    })
}

for (const {zoom, distance} of cartesian({
    zoom: [{deltaY: -139, percent: 200}, {deltaY: 139, percent: 50}],
    distance: [120, -30],
})) {
    test(`zoomed corner handles use screen-size hit targets and resize in board coordinates [${zoom.percent}%, drag=${distance}]`, async t => {
        const page = await boxes(t)
        const canvas = page.locator('#id-canvas')
        await canvas.dispatchEvent('wheel', {clientX: 640, clientY: 320, ctrlKey: true, deltaY: zoom.deltaY})
        assert.equal(await zoomPercent(page), String(zoom.percent))
        await page.mouse.move(648, 320)
        assert.equal(await canvas.evaluate(element => element.style.cursor), 'default')
        await drag(page, [644, 320], [644 + distance, 320 + distance])
        const delta = distance * 100 / zoom.percent
        assert.deepEqual(geometry(await layers(page)), scaledBoxes(1 + delta / 240, 1 + delta / 120))
    })
}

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

for (const {corner, growth} of cartesian({
    corner: [{y: 200, fixedY: 320}, {y: 320, fixedY: 200}],
    growth: [120, 60],
})) {
    test(`groups scale proportionally, retain their membership and cannot be resized while locked [y=${corner.y}, growth=${growth}]`, async t => {
        const page = await boxes(t)
        await page.keyboard.press('Control+g')
        await drag(page, [400, corner.y], [400 - growth, corner.y])
        const resized = await layers(page)
        const scale = 1 + growth / 240
        const top = corner.fixedY + (200 - corner.fixedY) * scale
        assert.deepEqual(geometry(resized), scaledBoxes(scale, scale, 400 - growth, top))
        assert.ok(resized[0].groupIds[0] && resized[0].groupIds[0] === resized[1].groupIds[0])
        await page.keyboard.press('Control+Shift+l')
        await drag(page, [640, corner.fixedY], [760, corner.fixedY + 120])
        const locked = await layers(page)
        assert.ok(locked.every(layer => layer.locked))
        assert.deepEqual(geometry(locked), geometry(resized))
    })
}

for (const {corner, scale} of cartesian({
    corner: [{y: 260, fixedY: 180}, {y: 180, fixedY: 260}],
    scale: [2, 1.5],
})) {
    test(`text, labels, strokes and connector anchors follow the resized group [y=${corner.y}, scale=${scale}]`, async t => {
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
        const x = value => 300 + (value - 300) * scale
        const y = value => corner.fixedY + (value - corner.fixedY) * scale
        const size = 20 * scale
        await drag(page, [580, corner.y], [x(580), y(corner.y)])
        const [a, b, arrow, text, line, pen] = await layers(page)
        assert.equal(await page.getByLabel('Font size', {exact: true}).inputValue(), String(size))
        assert.equal(a.label.font, size + 'px system-ui')
        assert.deepEqual([text.x, text.y, text.font], [x(410), y(original[3].y), size + 'px system-ui'])
        assert.deepEqual([arrow.fromBinding.nodeId, arrow.toBinding.nodeId], [a.nodeId, b.nodeId])
        assert.deepEqual([arrow.fromX, arrow.fromY, arrow.toX, arrow.toY], [x(380) + 6, y(220), x(500) - 6, y(220)])
        assert.deepEqual([line.fromX, line.fromY, line.toX, line.toY], [x(400), y(230), x(470), y(235)])
        assert.deepEqual(geometry([pen]), [[x(405), y(240), 70 * scale, 10 * scale]])
        await page.getByRole('button', {name: 'Increase font size'}).click()
        const edited = await layers(page)
        assert.equal(edited[0].label.font, size + 1 + 'px system-ui')
        assert.equal(edited[3].font, size + 1 + 'px system-ui')
        await page.keyboard.press('Control+z')
        await page.keyboard.press('Control+z')
        assert.deepEqual(await layers(page), original)
    })
}

for (const {corner, alt} of cartesian({
    corner: [{x: 400, end: 310}, {x: 640, end: 730}],
    alt: [false, true],
})) {
    test(`Escape and cancelled pointers roll back a resize without consuming undo [x=${corner.x}, Alt=${alt}]`, async t => {
        const page = await boxes(t)
        const original = await layers(page)
        for (const action of ['Escape', 'pointercancel', 'lostpointercapture']) {
            if (alt) {
                await page.keyboard.down('Alt')
            }

            await page.mouse.move(corner.x, 320)
            await page.mouse.down()
            await page.mouse.move(corner.end, 380, {steps: 3})
            if (action === 'Escape') {
                await page.keyboard.press(action)
            } else {
                await page.locator('#id-canvas').dispatchEvent(action, {pointerId: 1, isPrimary: true, pointerType: 'mouse'})
            }

            await page.mouse.up()
            if (alt) {
                await page.keyboard.up('Alt')
            }

            assert.deepEqual(await layers(page), original)
        }

        await page.keyboard.press('Control+z')
        assert.equal((await layers(page)).length, 1)
    })
}

for (const {reflection, stroke} of cartesian({
    reflection: [{axis: 'x', to: [400, 330]}, {axis: 'y', to: [640, 200]}],
    stroke: [{fromY: 220, toY: 310}, {fromY: 310, toY: 220}],
})) {
    test(`mirroring ink around the center refreshes the path even when the stroke bounds do not change [axis=${reflection.axis}, startY=${stroke.fromY}]`, async t => {
        const page = await editor(t)
        const ink = () => page.locator('#id-canvas').evaluate(async (canvas, y) => {
            await new Promise(requestAnimationFrame)
            const context = canvas.getContext('2d')
            return [430, 610].map(x => context.getImageData(x, y, 1, 1).data[3] > 0)
        }, stroke.fromY)

        await draw(page, 'r', [400, 200], [640, 330])
        await draw(page, 'p', [430, stroke.fromY], [610, stroke.toY])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        assert.deepEqual(await ink(), [true, false])
        await page.keyboard.down('Alt')
        await drag(page, [640, 330], reflection.to, 1)
        await page.keyboard.up('Alt')
        assert.deepEqual(await ink(), [false, true])
        await page.reload()
        await page.locator('.canvas-objects button').last().waitFor()
        assert.deepEqual(await ink(), [false, true])
    })
}
