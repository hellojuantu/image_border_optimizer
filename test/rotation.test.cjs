const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, editor, drag, choose, setWidth} = require('../test-support/editor.cjs')

async function layers(page) {
    return (await boardPanel(page)).layers
}

async function rectangle(t) {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [400, 240], [600, 320])
    return page
}

for (const {degrees, corner} of cartesian({
    degrees: [90, -90],
    corner: [
        {name: 'bottom left', from: [460, 380], to: [440, 420], origin: [370, 250]},
        {name: 'top right', from: [540, 180], to: [560, 140], origin: [390, 210]},
    ],
})) {
    test(`resizing the ${corner.name} corner after a ${degrees} degree turn fixes the opposite corner`, async t => {
        const page = await rectangle(t)
        const expectedAngle = Math.sign(degrees) * Math.PI / 2
        await drag(page, [500, 216], [500 + Math.sign(degrees) * 64, 280])
        assert.equal((await layers(page))[0].angle, expectedAngle)
        await drag(page, corner.from, corner.to)
        const [{x, y, w, h, angle}] = await layers(page)
        assert.deepEqual([x, y, w, h, angle], [...corner.origin, 240, 100, expectedAngle])
        await page.keyboard.press('Control+z')
        const [original] = await layers(page)
        assert.deepEqual([original.x, original.y, original.w, original.h], [400, 240, 200, 80])
    })
}

for (const {zoom, direction} of cartesian({
    zoom: [
        {percent: 200, deltaY: -139, radius: 104},
        {percent: 50, deltaY: 139, radius: 44},
    ],
    direction: [1, -1],
})) {
    test(`zoom keeps the rotation handle 24px above the shape and Shift snaps to 15 degrees [${zoom.percent}%, ${direction * 45}°]`, async t => {
        const page = await rectangle(t)
        await page.locator('#id-canvas').dispatchEvent('wheel', {clientX: 500, clientY: 280, ctrlKey: true, deltaY: zoom.deltaY})
        await page.keyboard.down('Shift')
        await drag(page, [500, 280 - zoom.radius], [500 + direction * 75, 202])
        await page.keyboard.up('Shift')
        assert.equal((await layers(page))[0].angle, direction * Math.PI / 4)
        const offset = Math.round(zoom.radius / Math.SQRT2)
        await drag(page, [500 + direction * offset, 280 - offset], [500 - direction * zoom.radius, 280])
        assert.equal((await layers(page))[0].angle, -direction * Math.PI / 2)
    })
}

for (const {endX, direction, width, pattern} of cartesian({
    width: [1, 2, 4],
    pattern: ['Solid', 'Dashed', 'Dotted'],
    endX: [800, 840],
    direction: [1, -1],
})) {
    const pivot = (400 + endX) / 2
    test(`a group rotates about one pivot and Escape rolls back every member [${pattern}, ${width}px, end x=${endX}, ${direction * 90}°]`, async t => {
        const page = await rectangle(t)
        await page.keyboard.press('l')
        await setWidth(page, width)
        await page.getByRole('button', {name: pattern, exact: true}).click()
        await drag(page, [700, 280], [endX, 280])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        const original = await layers(page)
        await page.mouse.move(pivot, 216)
        await page.mouse.down()
        await page.mouse.move(pivot + direction * 60, 280)
        await page.keyboard.press('Escape')
        await page.mouse.up()
        assert.deepEqual(await layers(page), original)
        await page.keyboard.down('Shift')
        await drag(page, [pivot, 216], [pivot + direction * 60, 280])
        await page.keyboard.up('Shift')
        const [line, rect] = await layers(page)
        assert.equal(rect.angle, direction * Math.PI / 2)
        assert.deepEqual([rect.x, rect.y], [pivot - 100, 240 - direction * (pivot - 500)])
        const fromY = 280 + direction * (700 - pivot)
        const toY = 280 + direction * (endX - pivot)
        assert.deepEqual([line.fromX, line.fromY, line.toX, line.toY], [pivot, fromY, pivot, toY])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await layers(page), original)
    })
}

for (const {endX, direction} of cartesian({
    endX: [800, 840],
    direction: [1, -1],
})) {
    const pivot = (400 + endX) / 2
    test(`multi-rotation hides the stale bounding box until routed arrows settle [end x=${endX}, ${direction * 45}°]`, async t => {
        const page = await rectangle(t)
        await page.keyboard.press('a')
        await choose(page, 'Route', 'Elbow')
        await drag(page, [600, 280], [endX, 280])
        await page.keyboard.press('Control+a')
        const bluePixels = () => page.locator('#id-canvas').evaluate(async canvas => {
            await new Promise(requestAnimationFrame)
            const data = canvas.getContext('2d').getImageData(300, 80, 640, 440).data
            let blue = 0
            for (let i = 0; i < data.length; i += 4) {
                if (data[i + 3] && data[i + 2] - data[i] > 100) {
                    blue++
                }
            }

            return blue
        })

        assert.ok(await bluePixels() > 500)
        await page.mouse.move(pivot, 216)
        await page.mouse.down()
        await page.mouse.move(pivot + direction * 60, 220)
        assert.ok(await bluePixels() < 150)
        await page.mouse.up()
        assert.ok(await bluePixels() > 500)
    })
}

for (const {height, dx} of cartesian({
    height: [38, 40],
    dx: [30, -30],
})) {
    test(`rotation handle clears the vertical arrow focus [height=${height}, dx=${dx}]`, async t => {
        const page = await editor(t)
        const bottom = 220 + height / 2
        await page.keyboard.press('r')
        await drag(page, [420, 220 - height / 2], [580, bottom])
        await page.keyboard.press('a')
        await page.keyboard.down('Shift')
        await drag(page, [500, bottom + 5], [500, 490])
        await page.keyboard.up('Shift')
        await page.mouse.move(500, bottom + 5 - 48)
        assert.equal(await page.locator('#id-canvas').evaluate(canvas => canvas.style.cursor), 'grab')
        await drag(page, [500, 220], [500 + dx, 220])
        const [arrow] = await layers(page)
        assert.equal(arrow.fromBinding.x, 0.5 + dx / 160)
        assert.deepEqual([arrow.toX, arrow.toY], [500, 490])
    })
}

for (const {width, dx} of cartesian({
    width: [160, 180],
    dx: [25, -25],
})) {
    test(`coincident arrow endpoints retain both bindings when rotation has no direction [width=${width}, dx=${dx}]`, async t => {
        const page = await editor(t)
        for (const y of [170, 410]) {
            await page.keyboard.press('r')
            await drag(page, [500 - width / 2, y], [500 + width / 2, y + 100])
        }

        await page.keyboard.press('a')
        await page.keyboard.down('Shift')
        await drag(page, [500, 275], [500, 405])
        await page.keyboard.up('Shift')
        const [original] = await layers(page)
        await page.keyboard.press('Escape')
        await drag(page, [435, 410], [435, 170])
        await page.locator('.canvas-objects button').first().press('Space')
        await drag(page, [500, 195], [500 + dx, 220])
        await page.mouse.click(850, 400)
        await drag(page, [435, 170], [435, 410])
        assert.deepEqual((await layers(page))[0], original)
    })
}

for (const {direction, offset} of cartesian({
    direction: [1, -1],
    offset: [0, 20],
})) {
    test(`group rotation keeps an external anchor only at the pivot [offset=${offset}, turn=${direction}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [450, 250], [550, 350])
        await page.keyboard.press('a')
        await drag(page, [500 + offset, 300], [610, 300])
        await page.keyboard.press('r')
        await drag(page, [300, 100], [700, 500])
        await page.locator('.canvas-objects button').nth(1).press('Shift+Space')
        await page.keyboard.press('Control+g')
        const [, original] = await layers(page)
        assert.ok(original.fromBinding)
        await drag(page, [500, 76], [500 + direction * 224, 300])
        const [, arrow] = await layers(page)
        assert.deepEqual([arrow.fromX, arrow.fromY, arrow.toX, arrow.toY], [500, 300 + direction * offset, 500, 300 + direction * 110])
        assert.deepEqual(arrow.fromBinding, offset ? undefined : original.fromBinding)
        await page.reload()
        await page.locator('.canvas-objects button').nth(2).waitFor()
        await drag(page, [480, 250], [580, 250])
        const [, moved, box] = await layers(page)
        assert.equal(box.x, 550)
        assert.equal(moved.fromX, offset ? 500 : 600)
    })

    test(`a group rotates the free end of a collapsed arrow with its target [offset=${offset}, turn=${direction}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [300, 200], [500, 400])
        await page.keyboard.press('a')
        await drag(page, [350, 300], [650 + offset, 300])
        await page.keyboard.press('Escape')
        await drag(page, [400, 200], [700, 200])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        const original = await layers(page)
        const [before] = original
        assert.ok(before.fromBinding && !before.toBinding)
        assert.equal(before.toX - before.fromX, offset)
        await drag(page, [700, 176], [700 + direction * 124, 300])
        const [arrow] = await layers(page)
        assert.deepEqual(arrow.fromBinding, before.fromBinding)
        const y = 300 - direction * 50
        assert.deepEqual([arrow.fromX, arrow.fromY, arrow.toX, arrow.toY], [700, y, 700, y + direction * offset])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await layers(page), original)
    })
}

for (const {type, direction} of cartesian({
    type: ['line', 'rect'],
    direction: [1, -1],
})) {
    test(`rotation keeps the last saveable preview at the board limit [${type}, turn=${direction}]`, async t => {
        const page = await editor(t)
        const board = await boardPanel(page)
        const x = 999999910
        for (const y of [180, 420]) {
            const rect = {x, y, w: 80, h: 60, nodeId: String(y), fill: 'none'}
            const line = {fromX: x, fromY: y, toX: x, toY: y + 60}
            const geometry = type === 'line' ? line : rect
            board.layers.push({type, ...geometry, groupIds: [], color: '#1e1e1e', pattern: 'Solid', border: 2, opacity: 100})
        }

        const header = Buffer.from(JSON.stringify(board))
        const size = Buffer.alloc(4)
        size.writeUInt32BE(header.length)
        await page.locator('#board-upload').setInputFiles({
            name: 'limit.board',
            mimeType: 'application/octet-stream',
            buffer: Buffer.concat([size, header]),
        })

        await page.locator('.canvas-objects button').nth(1).waitFor()
        await page.keyboard.press('Control+a')
        await page.mouse.move(640, 190)
        const canvas = page.locator('#id-canvas')
        assert.equal(await canvas.evaluate(c => c.style.cursor), 'grab')
        const blue = await canvas.evaluate(async c => {
            await new Promise(requestAnimationFrame)
            const pixels = c.getContext('2d').getImageData(634, 184, 12, 12).data
            return pixels.some((value, i) => i % 4 === 2 && value - pixels[i - 2] > 100)
        })

        assert.ok(blue)
        await page.keyboard.down('Shift')
        await page.mouse.down()
        await page.mouse.move(640 + direction * 87, 213)
        await page.mouse.move(640 + direction * 174, 364)
        await page.mouse.up()
        await page.keyboard.up('Shift')
        const [upper, lower] = await layers(page)
        if (type === 'line') {
            assert.deepEqual([upper.fromX, lower.toX], [x + direction * 75, x - direction * 75])
        } else {
            assert.deepEqual([upper.x, lower.x], [x + direction * 60, x - direction * 60])
            assert.equal(upper.angle, direction * Math.PI / 6)
            assert.equal(lower.angle, upper.angle)
        }

        await page.keyboard.press('Control+z')
        assert.deepEqual(await layers(page), board.layers)
    })
}

for (const {direction, gap} of cartesian({
    direction: [1, -1],
    gap: [0, 2],
})) {
    test(`rotating away from external anchors never deletes a collapsed arrow [gap=${gap}, turn=${direction}]`, async t => {
        const page = await editor(t)
        for (const y of [170, 410]) {
            await page.keyboard.press('r')
            await drag(page, [420, y], [580, y + 100])
        }

        await page.keyboard.press('r')
        await drag(page, [700, 170], [800, 270])
        await page.keyboard.press('a')
        await page.keyboard.down('Shift')
        await drag(page, [500, 275], [500, 405])
        await page.keyboard.up('Shift')
        await page.locator('.canvas-objects button').nth(1).press('Shift+Space')
        await page.keyboard.press('Control+g')
        await page.keyboard.press('Escape')
        await drag(page, [435, 410], [435, 170 + gap])
        await page.mouse.click(750, 170)
        const before = await layers(page)
        const [arrow] = before
        assert.ok(arrow.fromBinding && arrow.toBinding)
        assert.equal(arrow.fromY === arrow.toY, gap === 0)
        await page.keyboard.down('Shift')
        await drag(page, [650, 146], [650 + direction * 75, 220])
        await page.keyboard.up('Shift')
        const after = await layers(page)
        if (gap) {
            assert.equal(after[1].angle, direction * Math.PI / 2)
            assert.equal(after[0].fromBinding, undefined)
            assert.equal(after[0].toBinding, undefined)
        } else {
            assert.deepEqual(after, before)
        }

        await page.keyboard.press('Escape')
        await drag(page, [435, 170 + gap], [435, 410])
        const [restored] = await layers(page)
        assert.equal(restored.type, 'arrow')
        assert.deepEqual(restored.toBinding, after[0].toBinding)
        assert.deepEqual(restored.fromBinding, after[0].fromBinding)
    })
}
