const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, choose, drag, editor, setWidth, setZoom} = require('../test-support/editor.cjs')
const {inkBounds} = require('../test-support/ink_bounds.cjs')

for (const {height, direction} of cartesian({height: [80, 120], direction: [1, -1]})) {
    test(`a tight marquee encloses the rotated hollow outline only with rounded corners [${height}px, ${direction * 45}°]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Round', exact: true}).click()
        const handleY = 280 - height / 2 - 24
        await drag(page, [400, 280 - height / 2], [600, 280 + height / 2])
        await drag(page, [500, handleY], [500 + direction * (280 - handleY), handleY])
        await page.keyboard.press('Escape')

        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await page.mouse.click(500, 280)
        assert.equal(await selected.count(), 0)
        const [left, top, right, bottom] = await inkBounds(page, {x: 390, y: 170, width: 220, height: 220})
        const start = [390 + left - 2, 170 + top - 2]
        const end = [390 + right + 2, 170 + bottom + 2]
        await drag(page, start, [end[0] - 5, end[1]])
        assert.equal(await selected.count(), 0)
        await drag(page, start, end)
        assert.equal(await selected.count(), 1)
        await page.getByRole('button', {name: 'Sharp', exact: true}).click()
        await page.keyboard.press('Escape')
        await drag(page, start, end)
        assert.equal(await selected.count(), 0)
    })
}

async function rotatedSquare(t) {
    const page = await editor(t)
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Round', exact: true}).click()
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [400, 200], [560, 360])
    await drag(page, [480, 176], [584, 176])
    await page.keyboard.press('Escape')
    return page
}

for (const {nearY, insideY} of cartesian({nearY: [171, 167], insideY: [200, 179, 183]})) {
    test(`the transparent cutout can attract a straight arrow without binding it inside [near ${nearY}, inside ${insideY}]`, async t => {
        const page = await rotatedSquare(t)
        await page.keyboard.press('a')
        await drag(page, [290, 140], [480, nearY])
        await page.keyboard.press('a')
        await drag(page, [290, 300], [480, insideY])
        const [inside, near, square] = (await boardPanel(page)).layers
        assert.equal(near.toBinding.nodeId, square.nodeId)
        assert.equal(near.toBinding.mode, 'orbit')
        const inset = square.border / 2
        const top = 280 - (80 - inset - 32 / 4) * Math.SQRT2 - inset
        assert.ok(Math.abs(top - near.toY - 5 - square.border / 2) < 0.01)
        assert.equal(inside.toBinding.mode, 'inside')
        assert.deepEqual([inside.toX, inside.toY].map(Math.round), [480, insideY])
    })
}

for (const {y, border} of cartesian({y: [250, 410], border: [2, 4]})) {
    test(`a straight arrow extends horizontally to the rounded corner gap after a board round trip [y=${y}, ${border}px]`, async t => {
        const source = await editor(t)
        await source.keyboard.press('r')
        await source.getByRole('button', {name: 'Round', exact: true}).click()
        await setWidth(source, border)
        await drag(source, [500, 250], [660, 410])
        await source.keyboard.press('a')
        await drag(source, [400, y], [500, y])
        const [file] = await Promise.all([source.waitForEvent('download'), source.keyboard.press('Control+s')])
        const page = await editor(t)
        await page.locator('#board-upload').setInputFiles(await file.path())
        await page.locator('.canvas-objects button').nth(1).waitFor()

        const [arrow, square] = (await boardPanel(page)).layers
        assert.equal(arrow.toBinding.mode, 'orbit')
        assert.equal(arrow.toBinding.nodeId, square.nodeId)
        assert.equal(square.border, border)
        assert.equal(arrow.toY, y)
        const inset = border / 2
        let distance = Infinity
        for (let i = 0; i <= 1000; i++) {
            const t = i / 1000
            const dx = 500 + inset + 32 * t ** 2 - arrow.toX
            const dy = inset + 32 * (1 - t) ** 2
            distance = Math.min(distance, Math.hypot(dx, dy))
        }

        assert.ok(arrow.toX > 500 && arrow.toX < 500 + inset + 32)
        assert.ok(Math.abs(distance - border - 5) < 0.01)
    })
}

for (const {route, tipY} of cartesian({route: ['Straight', 'Elbow'], tipY: [171, 177]})) {
    test(`${route} arrow follows the rounded corner with the usual gap [y=${tipY}]`, async t => {
        const page = await rotatedSquare(t)
        await page.keyboard.press('a')
        if (route === 'Elbow') {
            await choose(page, 'Route', route)
        }

        await drag(page, [480, 110], [480, tipY])
        const [arrow, square] = (await boardPanel(page)).layers
        const inset = square.border / 2
        const top = 280 - (80 - inset - 32 / 4) * Math.SQRT2 - inset
        assert.equal(arrow.toBinding.mode, 'orbit')
        assert.ok(Math.abs(arrow.toX - 480) < 0.01)
        assert.ok(Math.abs(top - arrow.toY - 5 - square.border / 2) < 0.01)
    })
}

for (const {width, border} of cartesian({width: [600, 540], border: [2, 4]})) {
    test(`a rounded diamond fits its visible outline and only binds inside the painted tip [width ${width}, stroke ${border}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('d')
        await page.getByRole('button', {name: 'Round', exact: true}).click()
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await setWidth(page, border)
        await drag(page, [380, 150], [380 + width, 550])
        await page.keyboard.press('Escape')

        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await drag(page, [400, 155], [369 + width, 542])
        assert.equal(await selected.count(), 0)
        await drag(page, [393, 155], [369 + width, 542])
        assert.equal(await selected.count(), 1)
        await page.keyboard.press('Escape')
        await page.mouse.click(384, 350)
        assert.equal(await selected.count(), 0)

        for (const x of [379, 384, 404]) {
            await page.keyboard.press('a')
            await drag(page, [265, 350], [x, 350])
        }

        const [inside, near, far, diamond] = (await boardPanel(page)).layers
        assert.equal(diamond.border, border)
        assert.equal(far.toBinding, undefined)
        assert.equal(near.toBinding.nodeId, diamond.nodeId)
        assert.equal(near.toBinding.mode, 'orbit')
        const left = diamond.x + (diamond.w - diamond.border) / 32
        assert.ok(Math.abs(left - near.toX - 5 - diamond.border / 2) < 0.01)
        assert.equal(near.toY, 350)
        assert.equal(inside.toBinding.mode, 'inside')
        assert.equal(inside.toX, 404)
    })
}

for (const {zoom, border, tool} of cartesian({
    zoom: [800, 600],
    border: [4, 2],
    tool: ['a', 'l'],
})) {
    test(`a marquee must include both round caps at high zoom [${tool}, ${zoom}%, ${border}px]`, async t => {
        const page = await editor(t)
        await setZoom(page, zoom)
        await page.keyboard.press(tool)
        await setWidth(page, border)
        await drag(page, [440, 260], [840, 260])
        await page.keyboard.press('Escape')

        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await drag(page, [438, 85], [900, 430])
        assert.equal(await selected.count(), 0)
        const cap = 840 + border * zoom / 200
        await drag(page, [420, 85], [cap - 1, 430])
        assert.equal(await selected.count(), 0)
        await drag(page, [420, 85], [cap + 1, 430])
        assert.equal(await selected.count(), 1)
    })
}

for (const {width, height} of cartesian({width: [100, 240], height: [3, 2]})) {
    test(`hovering an arrow over an ellipse thinner than its stroke still previews a target [${width}×${height}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('o')
        await setWidth(page, 4)
        await drag(page, [400 - width / 2, 200], [400 + width / 2, 200 + height])
        await page.keyboard.press('a')
        await page.mouse.move(400, 201)
        const highlight = await page.locator('#id-canvas').evaluate(async canvas => {
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
            return [...canvas.getContext('2d').getImageData(400, 200, 1, 1).data]
        })

        assert.deepEqual(highlight, [106, 189, 252, 255])
        await drag(page, [400, 201], [600, 201])
        const [arrow, ellipse] = (await boardPanel(page)).layers
        assert.equal(arrow.fromBinding.nodeId, ellipse.nodeId)
    })
}

for (const {scale, corner, fill} of cartesian({
    scale: [{zoom: 400, miss: 23, hit: 30}, {zoom: 800, miss: 24, hit: 32}],
    corner: ['left', 'right'],
    fill: ['filled', 'hollow'],
})) {
    const {zoom, miss, hit} = scale
    test(`a ${fill} round rectangle excludes the cutout beyond the stroke tolerance at high zoom [${zoom}%, ${corner}]`, async t => {
        const page = await editor(t)
        await setZoom(page, zoom)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Round', exact: true}).click()
        const paint = fill === 'filled' ? 'Fill Sky' : 'Fill Clear'
        await page.getByRole('button', {name: paint}).click()
        await setWidth(page, 4)
        await drag(page, [400, 160], [800, 560])
        await page.keyboard.press('Escape')

        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        const x = inset => corner === 'left' ? 400 + inset : 800 - inset
        const points = [miss, hit].map(inset => [x(inset), 160 + inset])
        const painted = await page.locator('#id-canvas').evaluate(async (canvas, samples) => {
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
            const context = canvas.getContext('2d')
            return samples.map(([left, top]) => context.getImageData(left, top, 1, 1).data[3] > 0)
        }, points)

        assert.deepEqual(painted, [false, true])
        await page.mouse.click(x(miss), 160 + miss)
        assert.equal(await selected.count(), 0)
        await page.mouse.click(x(hit), 160 + hit)
        assert.equal(await selected.count(), 1)
    })
}

for (const {scale, fill} of cartesian({
    scale: [{zoom: 400, first: 3}, {zoom: 800, first: 5}],
    fill: ['Sky', 'Clear'],
})) {
    const {zoom, first} = scale
    test(`the diagonal hit distance at a sharp corner is independent of fill [${zoom}%, ${fill}]`, async t => {
        const page = await editor(t)
        await setZoom(page, zoom)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Sharp', exact: true}).click()
        await page.getByRole('button', {name: 'Fill ' + fill, exact: true}).click()
        await setWidth(page, 4)
        await drag(page, [400, 160], [800, 560])
        await page.keyboard.press('Escape')
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await page.mouse.click(400 + first - 1, 160 + first - 1)
        assert.equal(await selected.count(), 0)
        await page.mouse.click(400 + first, 160 + first)
        assert.equal(await selected.count(), 1)
    })
}

for (const {zoom, direction} of cartesian({zoom: [200, 400], direction: [1, -1]})) {
    test(`an elbow stays attached to the rotated round diamond tip after reload [${zoom}%, ${direction * 90}°]`, async t => {
        const page = await editor(t)
        await setZoom(page, zoom)
        await page.keyboard.press('d')
        await page.getByRole('button', {name: 'Round', exact: true}).click()
        await drag(page, [420, 270], [820, 430])
        await drag(page, [620, 246], [620 + direction * 104, 350])
        await page.keyboard.press('a')
        await choose(page, 'Route', 'Elbow')
        await drag(page, [620, 100], [620, 153])
        await page.reload()
        await page.locator('.canvas-objects button').nth(1).waitFor()

        const [arrow, diamond] = (await boardPanel(page)).layers
        assert.ok(Math.abs(diamond.angle - direction * Math.PI / 2) < 0.01)
        assert.equal(arrow.toBinding.nodeId, diamond.nodeId)
        assert.equal(arrow.toBinding.mode, 'orbit')
        const top = diamond.y + (diamond.h - diamond.w) / 2 + (diamond.w - diamond.border) / 32
        assert.ok(Math.abs(arrow.toX - diamond.x - diamond.w / 2) < 0.01)
        assert.ok(Math.abs(top - arrow.toY - 5 - diamond.border / 2) < 0.01)
    })
}

for (const {fixed, size} of cartesian({fixed: [true, false], size: [[320, 240], [240, 320]]})) {
    const gesture = fixed ? 'Alt' : 'same-target'
    const [width, height] = size
    test(`${gesture} diamond pins stay valid through save, reload, style changes and resize [${width}×${height}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('d')
        await page.getByRole('button', {name: 'Round', exact: true}).click()
        await setWidth(page, 4)
        await drag(page, [400, 200], [600, 400])
        await page.keyboard.press('a')
        if (fixed) {
            await page.keyboard.down('Alt')
            await drag(page, [760, 200], [555, 245])
            await page.keyboard.up('Alt')
        } else {
            await drag(page, [445, 355], [555, 245])
        }

        const {layers} = await boardPanel(page)
        const [arrow, diamond] = layers
        assert.equal(arrow.toBinding.nodeId, diamond.nodeId)
        assert.equal(arrow.toBinding.mode, 'inside')
        assert.deepEqual([arrow.toX, arrow.toY].map(Math.round), [550, 250])
        if (!fixed) {
            assert.equal(arrow.fromBinding.mode, 'inside')
            assert.deepEqual([arrow.fromX, arrow.fromY].map(Math.round), [450, 350])
        }

        await page.reload()
        const row = page.locator('.canvas-objects button').nth(1)
        await row.waitFor()
        assert.deepEqual((await boardPanel(page)).layers, layers)
        await row.press('Space')
        await setWidth(page, 1)
        await page.getByRole('button', {name: 'Sharp', exact: true}).click()
        await drag(page, [600, 400], [400 + width, 200 + height])
        const resized = (await boardPanel(page)).layers
        assert.equal(resized[1].border, 1)
        assert.ok(!resized[1].rounded)
        assert.deepEqual([resized[1].w, resized[1].h], size)
        assert.deepEqual(resized[0].toBinding, arrow.toBinding)
        assert.deepEqual(resized[0].fromBinding, arrow.fromBinding)
        await page.reload()
        await row.waitFor()
        assert.deepEqual((await boardPanel(page)).layers, resized)
    })
}

for (const {axis, xSign, ySign} of cartesian({axis: ['wide', 'tall'], xSign: [-1, 1], ySign: [-1, 1]})) {
    const side = (ySign < 0 ? 'upper' : 'lower') + (xSign < 0 ? ' left' : ' right')
    test(`an Alt pin on a ${axis} rounded diamond stays near the pointer on the ${side} slope`, async t => {
        const wide = axis === 'wide'
        const page = await editor(t, undefined, {viewport: {width: 1280, height: wide ? 720 : 1100}})
        function point(offset) {
            if (wide) {
                return [700 + xSign * 200, 300 + ySign * offset]
            }

            return [700 + xSign * offset, 550 + ySign * 200]
        }

        await page.keyboard.press('d')
        await page.getByRole('button', {name: 'Round', exact: true}).click()
        await setWidth(page, 4)
        if (wide) {
            await drag(page, [300, 290], [1100, 310])
        } else {
            await drag(page, [690, 150], [710, 950])
        }

        await page.keyboard.press('a')
        await page.keyboard.down('Alt')
        await drag(page, point(150), point(15))
        await page.keyboard.up('Alt')
        const [arrow, diamond] = (await boardPanel(page)).layers
        const [x, y] = point(5)
        assert.equal(arrow.toBinding.nodeId, diamond.nodeId)
        assert.equal(arrow.toBinding.mode, 'inside')
        assert.ok(Math.hypot(arrow.toX - x, arrow.toY - y) < 1)
    })
}
