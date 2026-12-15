const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, setWidth, setZoom} = require('../test-support/editor.cjs')

async function sample(page, points) {
    return page.locator('#id-canvas').evaluate(async (canvas, points) => {
        await new Promise(requestAnimationFrame)
        const context = canvas.getContext('2d')
        return points.map(([x, y]) => [...context.getImageData(x, y, 1, 1).data])
    }, points)
}

for (const {axis, direction} of cartesian({
    axis: ['horizontal', 'vertical'],
    direction: ['forward', 'reverse'],
})) {
    test(`at 800% only the round arrow tail is clickable past the endpoint (${axis}, ${direction})`, async t => {
        const page = await editor(t)
        const horizontal = axis === 'horizontal'
        const forward = direction === 'forward'
        const point = (offset, lane) => {
            const distance = forward ? offset : 400 - offset
            return horizontal ? [440 + distance, 260 + lane] : [440 + lane, 160 + distance]
        }

        await setZoom(page, 800)
        await page.keyboard.press('a')
        await setWidth(page, 4)
        await drag(page, point(0, 0), point(400, 0))
        await page.keyboard.press('l')
        await drag(page, point(0, 160), point(400, 160))
        await page.keyboard.press('Escape')

        const cap = point(-11, 0)
        const flush = point(-11, 160)
        const [tail, line] = await sample(page, [cap, flush])
        assert.equal(tail[3], 255)
        assert.equal(line[3], 0)
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await page.mouse.click(...flush)
        assert.equal(await selected.count(), 0)
        await page.mouse.click(...cap)
        assert.deepEqual(await selected.allInnerTexts(), ['Arrow'])
    })
}

for (const {width, fill} of cartesian({
    width: [4, 1],
    fill: [
        {name: 'Sky', rgba: [165, 216, 255, 255], hex: '#a5d8ff'},
        {name: 'Mint', rgba: [178, 242, 187, 255], hex: '#b2f2bb'},
    ],
})) {
    test(`tiny shapes with transparent strokes retain their fill on the canvas and in SVG [${width}px, ${fill.name}]`, async t => {
        const page = await editor(t)
        for (const [tool, y, height] of [['r', 180, 8], ['o', 240, 6], ['d', 300, 4], ['r', 360, 9]]) {
            await page.keyboard.press(tool)
            await drag(page, [340, y], [500, y + height])
        }

        await page.keyboard.press('Control+a')
        await setWidth(page, width)
        await page.getByRole('button', {name: `Fill ${fill.name}`}).click()
        await page.getByLabel('Stroke color').click()
        await page.keyboard.press('q')
        await page.keyboard.press('Escape')
        await page.keyboard.press('Escape')
        const points = [[420, 184], [420, 243], [420, 302], [420, 364]]
        assert.deepEqual(await sample(page, points), points.map(() => fill.rgba))

        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.getByRole('button', {name: 'Transparent'}).click()
        await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
        const fills = await dialog.getByAltText('SVG preview').evaluate(async image => {
            const source = await (await fetch(image.src)).text()
            const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
            return [...doc.querySelectorAll('rect, ellipse, polygon')].map(node => node.getAttribute('fill'))
        })

        assert.deepEqual(fills, points.map(() => fill.hex))
    })
}

for (const {x, y} of cartesian({x: [442, 798], y: [262, 498]})) {
    test(`dragging the painted square corner at ${x},${y} moves the hollow rectangle above an ellipse`, async t => {
        const page = await editor(t)
        await setZoom(page, 800)
        await page.keyboard.press('o')
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await drag(page, [x - 80, y - 80], [x + 80, y + 80])
        await page.keyboard.press('r')
        await setWidth(page, 4)
        await page.getByRole('button', {name: 'Fill Clear'}).click()
        await drag(page, [440, 260], [800, 500])
        await page.keyboard.press('Escape')

        const corner = [x, y]
        const end = [x + 48, y + 48]
        const stroke = [30, 30, 30, 255]
        assert.deepEqual(await sample(page, [corner]), [stroke])
        await drag(page, corner, end)
        assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), ['Rectangle'])
        await page.keyboard.press('Escape')
        assert.deepEqual(await sample(page, [corner, end]), [[165, 216, 255, 255], stroke])
    })
}

for (const {tool, zoom} of cartesian({tool: ['r', 'o', 'd'], zoom: [25, 100]})) {
    test(`a one-pixel-high ${tool} keeps its screen picking tolerance at ${zoom}%`, async t => {
        const page = await editor(t)
        await page.keyboard.press(tool)
        await drag(page, [360, 241], [760, 242], 1)
        await page.keyboard.press('Escape')
        await setZoom(page, zoom)
        const y = await page.locator('#id-canvas').evaluate(async canvas => {
            await new Promise(requestAnimationFrame)
            const column = canvas.getContext('2d').getImageData(620, 0, 1, canvas.height)
            const index = column.data.findIndex((value, i) => i % 4 === 3 && value > 0)
            return Math.floor(index / 4)
        })

        assert.ok(y > 0)
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await page.mouse.click(620, y - 10)
        assert.equal(await selected.count(), 0)
        await page.mouse.click(620, y - 3)
        assert.equal(await selected.count(), 1)
    })
}

for (const {pattern, tool} of cartesian({
    pattern: [{name: 'Dotted', dash: '0 10'}, {name: 'Dashed', dash: '16 12'}],
    tool: ['r', 'o', 'd'],
})) {
    test(`${pattern.name} ${tool} at twice the stroke width retains gaps and fill in canvas and SVG`, async t => {
        const page = await editor(t)
        await page.keyboard.press(tool)
        await setWidth(page, 4)
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await page.getByRole('button', {name: pattern.name, exact: true}).click()
        await drag(page, [340, 240], [540, 248])
        await page.keyboard.press('Escape')

        const colors = await page.locator('#id-canvas').evaluate(async canvas => {
            await new Promise(requestAnimationFrame)
            const {data} = canvas.getContext('2d').getImageData(340, 240, 200, 8)
            const distinct = new Set()
            for (let i = 0; i < data.length; i += 4) {
                distinct.add(data.slice(i, i + 4).join(','))
            }

            return [...distinct]
        })

        assert.ok(colors.includes('165,216,255,255'))
        assert.ok(colors.includes('30,30,30,255'))
        assert.ok(colors.includes('0,0,0,0'))

        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.getByRole('button', {name: 'Transparent'}).click()
        await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
        const style = await dialog.getByAltText('SVG preview').evaluate(async image => {
            const source = await (await fetch(image.src)).text()
            const shape = new DOMParser().parseFromString(source, 'image/svg+xml').querySelector('rect, ellipse, polygon')
            return [shape.getAttribute('fill'), shape.getAttribute('stroke-dasharray')]
        })

        assert.deepEqual(style, ['#a5d8ff', pattern.dash])
    })
}
