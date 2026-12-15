const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, boardPanel, drag, setWidth, setZoom, zoomPercent} = require('../test-support/editor.cjs')

async function sample(page, points) {
    return page.locator('#id-canvas').evaluate(async (canvas, points) => {
        await new Promise(requestAnimationFrame)
        const context = canvas.getContext('2d')
        return points.map(([x, y]) => [...context.getImageData(x, y, 1, 1).data])
    }, points)
}

for (const {axis, direction, pattern} of cartesian({
    axis: ['horizontal', 'vertical'],
    direction: ['forward', 'reverse'],
    pattern: ['Solid', 'Dashed', 'Dotted'],
})) {
    test(`at 800% the arrow tail and ${pattern} line have selectable round caps (${axis}, ${direction})`, async t => {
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
        await page.getByRole('button', {name: pattern, exact: true}).click()
        await drag(page, point(0, 160), point(400, 160))
        await page.keyboard.press('Escape')

        const cap = point(-11, 0)
        const start = point(-11, 160)
        const [tail, line] = await sample(page, [cap, start])
        assert.equal(tail[3], 255)
        assert.equal(line[3], 255)
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await page.mouse.click(...point(-18, 160))
        assert.equal(await selected.count(), 0)
        await page.mouse.click(...start)
        assert.deepEqual(await selected.allInnerTexts(), ['Line'])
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

for (const {left, top, inset} of cartesian({left: [true, false], top: [true, false], inset: [2, 10, 11]})) {
    const x = left ? 440 + inset : 800 - inset
    const y = top ? 260 + inset : 500 - inset
    const expected = inset < 11 ? 'Ellipse' : 'Rectangle'
    test(`dragging the painted square corner at ${x},${y} picks the ${expected} at 800%`, async t => {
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
        const before = (await boardPanel(page)).layers
        await drag(page, corner, end)
        assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), [expected])
        const after = (await boardPanel(page)).layers
        const moved = expected === 'Rectangle' ? 0 : 1
        assert.deepEqual(after[1 - moved], before[1 - moved])
        assert.equal(after[moved].x, before[moved].x + 6)
        assert.equal(after[moved].y, before[moved].y + 6)
        await page.keyboard.press('Escape')
        if (expected === 'Rectangle') {
            assert.deepEqual(await sample(page, [corner, end]), [[165, 216, 255, 255], stroke])
        } else {
            assert.deepEqual(await sample(page, [corner]), [stroke])
        }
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

async function hasInk(page) {
    return page.locator('#id-canvas').evaluate(async canvas => {
        await new Promise(requestAnimationFrame)
        const {data} = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
        return data.some(Boolean)
    })
}

for (const {kind, visible} of cartesian({
    kind: ['pen', 'image', 'label'],
    visible: [false, true],
})) {
    test(`a distant ${kind} affects PNG bounds only when it paints [visible=${visible}]`, async t => {
        const page = await editor(t)
        const rect = {
            type: 'rect',
            nodeId: 'box',
            x: 0,
            y: 0,
            w: 120,
            h: 100,
            color: '#1e1e1e',
            fill: 'none',
            border: 4,
            opacity: 100,
            pattern: 'Solid',
            groupIds: [],
        }

        const distant = {x: 90000, y: 0, w: 120, h: 100, border: 4, color: 'transparent', groupIds: []}
        const layers = [rect]
        const files = []
        if (kind === 'image') {
            const image = await readFile(require.resolve('./fixtures/tile.png'))
            const source = {name: 'tile.png', file: {id: 0, size: image.length, type: 'image/png'}}
            files.push(image)
            layers.push({...distant, type: 'image', source, opacity: 100, h: visible ? 9 : 8})
        } else if (kind === 'pen') {
            const point = [0.5, 0.5]
            layers.push({...distant, type: 'pen', color: rect.color, vertices: visible ? [point] : [point, point, point]})
        } else {
            const label = {text: visible ? 'Keep' : '\u200b', font: '20px system-ui', color: rect.color}
            layers.push({...rect, ...distant, nodeId: 'caption', label})
        }

        const paper = {color: '#ffffff', grid: false}
        const header = Buffer.from(JSON.stringify({format: 'inktack', version: 5, name: 'Ink', layers, paper}))
        const size = Buffer.alloc(4)
        size.writeUInt32BE(header.length)
        await page.locator('#board-upload').setInputFiles({
            name: 'ink.board',
            mimeType: 'application/octet-stream',
            buffer: Buffer.concat([size, header, ...files]),
        })

        await page.locator('.canvas-objects button').nth(1).waitFor()
        assert.equal(await zoomPercent(page), visible ? '1' : '100')
        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        assert.equal(await dialog.getByText('Save PNG').isDisabled(), visible)
        if (!visible) {
            assert.equal(await dialog.locator('output').innerText(), '160 × 140 px')
        }
    })
}

for (const {tool, height} of cartesian({
    tool: ['r', 'o'],
    height: [240, 706],
})) {
    test(`fit and return find a label in a transparent frame [${tool}, ${height}px at 1%]`, async t => {
        const page = await editor(t)
        await setZoom(page, 1)
        await page.keyboard.press(tool)
        await drag(page, [100, 4], [850, 4 + height])
        await page.keyboard.press('Enter')
        await page.locator('#id-text').fill('ABCDE')
        await page.keyboard.press('Escape')
        await page.getByLabel('Stroke color').click()
        await page.keyboard.press('q')
        await page.keyboard.press('Escape')
        await page.keyboard.press('Escape')
        await page.keyboard.press('Shift+1')
        assert.ok(await hasInk(page))
        await page.locator('#id-canvas').dispatchEvent('wheel', {deltaX: 5000})
        const back = page.getByRole('button', {name: 'Return to content'})
        await back.click()
        assert.ok(await hasInk(page))
        assert.ok(await back.isHidden())
    })
}

for (const {label, reverse} of cartesian({
    label: ['Yes', '___'],
    reverse: [false, true],
})) {
    test(`return ignores empty margins of a short arrow label [${label}, reverse=${reverse}]`, async t => {
        const page = await editor(t)
        const start = [600, 400], end = [680, 400]
        await page.keyboard.press('a')
        await drag(page, reverse ? end : start, reverse ? start : end)
        await page.keyboard.press('Enter')
        await page.locator('#id-text').fill(label)
        await page.keyboard.press('Escape')
        await page.keyboard.press('Escape')
        const canvas = page.locator('#id-canvas')
        await canvas.dispatchEvent('wheel', {ctrlKey: true, deltaY: -200 * Math.log(8), clientX: 640, clientY: 400})
        const deltaY = await canvas.evaluate(async canvas => {
            await new Promise(requestAnimationFrame)
            const {data} = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height)
            const top = Math.floor(data.findIndex(Boolean) / (canvas.width * 4))
            return top - canvas.height - 20
        })

        await canvas.dispatchEvent('wheel', {deltaY})
        assert.ok(!await hasInk(page))
        const back = page.getByRole('button', {name: 'Return to content'})
        assert.ok(await back.isVisible())
        await canvas.dispatchEvent('wheel', {deltaY: 40})
        assert.ok(await hasInk(page))
        assert.ok(await back.isHidden())
    })
}
