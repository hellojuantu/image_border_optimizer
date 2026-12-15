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
