const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, setWidth, setZoom, boardPanel} = require('../test-support/editor.cjs')

async function frame(page) {
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve())))
}

for (const {zoom, batched} of cartesian({
    zoom: [100, 200],
    batched: [true, false],
})) {
    test(`pen turns survive coalesced pointer moves at ${zoom}% [batched=${batched}]`, async t => {
        const page = await editor(t)
        await setZoom(page, zoom)
        await page.keyboard.press('p')
        await page.mouse.move(340, 400)
        await page.mouse.down()
        if (batched) {
            await page.locator('#id-canvas').evaluate(canvas => {
                canvas.addEventListener('pointermove', event => {
                    event.getCoalescedEvents = () => [
                        new PointerEvent('pointermove', {clientX: 520, clientY: 160}),
                        new PointerEvent('pointermove', {clientX: 700, clientY: 400}),
                    ]
                }, {capture: true, once: true})
            })
        } else {
            await page.mouse.move(520, 160)
        }

        await page.mouse.move(700, 400)
        await page.mouse.up()
        const [stroke] = (await boardPanel(page)).layers
        assert.deepEqual([stroke.w, stroke.h], [36000 / zoom, 24000 / zoom])
        assert.deepEqual(stroke.vertices, [[0, 1], [0.5, 0], [1, 1]])
    })
}

for (const {stroke, width} of cartesian({
    stroke: [
        {name: 'zigzag', points: [[330, 210], [374, 164], [486, 266], [390, 182], [490, 190]]},
        {name: 'first segment', points: [[330, 210], [385, 165]]},
    ],
    width: [2, 4],
})) {
    test(`pen previews extend each quadratic once and match a full redraw through the moving tip [${stroke.name}, ${width}px]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('p')
        await setWidth(page, width)
        const canvas = page.locator('#id-canvas')
        const {x, y} = await canvas.boundingBox()
        const {points} = stroke
        await page.evaluate(() => {
            window.curves = 0
            const curve = Path2D.prototype.quadraticCurveTo
            Path2D.prototype.quadraticCurveTo = function (...args) {
                ++window.curves
                return curve.apply(this, args)
            }
        })

        await page.mouse.move(x + points[0][0], y + points[0][1])
        await page.mouse.down()
        for (const [px, py] of points.slice(1)) {
            await page.mouse.move(x + px, y + py)
            await frame(page)
        }

        assert.equal(await page.evaluate(() => window.curves), points.length - 1)
        const equal = await canvas.evaluate((canvas, {points, width}) => {
            const path = new Path2D()
            path.moveTo(...points[0])
            for (let i = 1; i < points.length; ++i) {
                const [x, y] = points[i - 1], [nx, ny] = points[i]
                path.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2)
            }

            path.lineTo(...points.at(-1))
            const reference = canvas.cloneNode().getContext('2d')
            reference.strokeStyle = '#1e1e1e'
            reference.lineWidth = width
            reference.lineJoin = reference.lineCap = 'round'
            reference.stroke(path)
            const pixels = context => context.getImageData(0, 0, canvas.width, canvas.height).data
            const expected = pixels(reference)
            return pixels(canvas.getContext('2d')).every((value, i) => value === expected[i])
        }, {points, width})

        assert.ok(equal)
        await page.mouse.up()
    })
}

for (const {axis, distance} of cartesian({
    axis: ['deltaX', 'deltaY'],
    distance: [5000, -5000],
})) {
    test(`panning ${axis} by ${distance} skips offscreen image draws and returns to identical pixels`, async t => {
        const page = await editor(t)
        await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        await page.locator('.canvas-objects button').waitFor()
        await page.keyboard.press('Escape')
        await frame(page)
        const canvas = page.locator('#id-canvas')
        const original = await canvas.evaluate(canvas => {
            const context = canvas.getContext('2d')
            const drawImage = context.drawImage.bind(context)
            window.draws = 0
            context.drawImage = (...args) => {
                ++window.draws
                drawImage(...args)
            }

            return canvas.toDataURL()
        })

        await canvas.dispatchEvent('wheel', {[axis]: distance})
        await frame(page)
        assert.equal(await page.evaluate(() => window.draws), 0)
        assert.notEqual(await canvas.evaluate(canvas => canvas.toDataURL()), original)
        await canvas.dispatchEvent('wheel', {[axis]: -distance})
        await frame(page)
        assert.ok(await page.evaluate(() => window.draws) > 0)
        assert.equal(await canvas.evaluate(canvas => canvas.toDataURL()), original)
    })
}

for (const {axis, offset} of cartesian({
    axis: ['deltaX', 'deltaY'],
    offset: [50, -50],
})) {
    test(`pen ink from imported vertices outside nominal frame stays visible and selectable [${axis}, offset=${offset}]`, async t => {
        const page = await editor(t)
        const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
        const bytes = await readFile(await file.path())
        const board = JSON.parse(bytes.subarray(4))
        const horizontal = axis === 'deltaX'
        const [x, y] = horizontal ? [offset, 0] : [0, offset]
        const vertices = [[x, y], [x + 1, y + 1]]
        board.layers.push({type: 'pen', x: 0, y: 0, w: 100, h: 100, vertices, color: '#245dd1', border: 10, groupIds: []})

        const header = Buffer.from(JSON.stringify(board))
        const size = Buffer.alloc(4)
        size.writeUInt32BE(header.length)
        await page.locator('#board-upload').setInputFiles({
            name: 'legacy.board',
            mimeType: 'application/octet-stream',
            buffer: Buffer.concat([size, header]),
        })

        await page.locator('.canvas-objects button').waitFor()
        const canvas = page.locator('#id-canvas')
        const hasInk = () => canvas.evaluate(c =>
            c.getContext('2d').getImageData(0, 0, c.width, c.height).data.some(n => n))

        await frame(page)
        assert.ok(await hasInk())
        await canvas.dispatchEvent('wheel', {[axis]: 5000})
        await frame(page)
        assert.equal(await hasInk(), false)
        await canvas.dispatchEvent('wheel', {[axis]: -5000})
        await frame(page)
        assert.ok(await hasInk())
        const center = await page.locator('.center').boundingBox()
        await page.mouse.click(center.x + center.width / 2, center.y + center.height / 2, {button: 'right'})
        assert.ok(await page.getByRole('menu', {name: 'Layer actions'}).isVisible())
        assert.equal(await page.locator('.canvas-objects button').getAttribute('aria-pressed'), 'true')
    })
}
