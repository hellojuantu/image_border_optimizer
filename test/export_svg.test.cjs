const test = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {saveCanvasPng, editor, drag} = require('../test-support/editor.cjs')

async function saveSVG(page, dialog, filename) {
    const preview = await dialog.getByAltText('SVG preview').evaluate(async image => {
        await image.decode()
        return (await fetch(image.src)).text()
    })

    const [file] = await Promise.all([
        page.waitForEvent('download'),
        dialog.getByRole('button', {name: 'Save SVG'}).click(),
    ])

    assert.equal(file.suggestedFilename(), filename)
    const svg = await readFile(await file.path(), 'utf8')
    assert.equal(svg, preview)
    await dialog.waitFor({state: 'hidden'})
    return svg
}

test('transparent SVG fits only the rotated selection and preserves XML characters in its label', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [330, 240], [450, 320])
    await page.keyboard.press('o')
    await drag(page, [600, 240], [800, 320])
    await drag(page, [700, 216], [764, 280])
    await page.keyboard.press('Enter')
    const label = '<A> & "B"'
    await page.locator('#id-text').fill(label)
    await page.keyboard.press('Escape')

    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    const button = name => dialog.getByRole('button', {name, exact: true})
    await button('2×').click()
    await button('SVG').click()
    assert.equal(await button('Selection').getAttribute('aria-pressed'), 'true')
    assert.equal(await dialog.getByRole('group', {name: 'Scale'}).count(), 0)
    assert.equal(await dialog.getByRole('status').textContent(), '120 × 240 px')
    await button('Transparent').click()
    const svg = await saveSVG(page, dialog, 'Whiteboard.svg')
    const result = await page.evaluate(async source => {
        const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
        const image = new Image()
        image.src = 'data:image/svg+xml,' + encodeURIComponent(source)
        await image.decode()
        const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')
        ctx.drawImage(image, 0, 0)
        return {
            label: doc.querySelector('text')?.textContent,
            geometry: Array.from(doc.querySelectorAll('ellipse, path, rect, image'), node => node.localName),
            viewBox: [doc.documentElement.viewBox.baseVal.width, doc.documentElement.viewBox.baseVal.height],
            size: [image.width, image.height],
            pixels: [[0, 0], [20, 20], [60, 21], [21, 120]].map(([x, y]) => ctx.getImageData(x, y, 1, 1).data[3]),
        }
    }, svg)

    assert.deepEqual(result, {label, geometry: ['ellipse'], viewBox: [120, 240], size: [120, 240], pixels: [0, 0, 255, 255]})
})

test('paper SVG renders the complete Release flow, including pen, connectors and labels, like the PNG', async t => {
    const page = await editor(t)
    await page.goto('https://editor.test/?demo=release')
    await page.locator('.canvas-objects button[aria-pressed=true]').waitFor()
    await page.getByRole('button', {name: 'Main menu'}).click()
    await page.getByRole('button', {name: 'Background', exact: true}).click()
    const code = page.getByRole('textbox', {name: 'Hex color'})
    await code.fill('#abcdee')
    await code.press('Enter')
    await page.keyboard.press('Escape')

    const file = await saveCanvasPng(page)
    const png = await readFile(await file.path())
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
    await dialog.getByRole('button', {name: 'Canvas', exact: true}).click()
    const svg = await saveSVG(page, dialog, 'Release flow.svg')
    const result = await page.evaluate(async ({svg, png}) => {
        const doc = new DOMParser().parseFromString(svg, 'image/svg+xml')
        async function rasterize(src) {
            const image = new Image()
            image.src = src
            await image.decode()
            const ctx = new OffscreenCanvas(image.width, image.height).getContext('2d')
            ctx.drawImage(image, 0, 0)
            return ctx.getImageData(0, 0, image.width, image.height)
        }

        const actual = await rasterize('data:image/svg+xml,' + encodeURIComponent(svg))
        const expected = await rasterize('data:image/png;base64,' + png)
        const error = actual.data.reduce((sum, value, i) => sum + Math.abs(value - expected.data[i]), 0)
        return {
            labels: Array.from(doc.querySelectorAll('text'), node => node.textContent),
            images: doc.querySelectorAll('image').length,
            size: [actual.width, actual.height],
            paper: [...actual.data.slice(0, 4)],
            meanError: error / actual.data.length,
        }
    }, {svg, png: png.toString('base64')})

    assert.deepEqual(result.size, [png.readUInt32BE(16), png.readUInt32BE(20)])
    assert.deepEqual(result.paper, [171, 205, 238, 255])
    assert.equal(result.images, 0)
    assert.deepEqual(result.labels, ['Prototype', 'Ready?', 'Publish', 'Yes', 'No, revise', 'Release flow'])
    assert.ok(result.meanError < 0.1, 'Mean channel difference ' + result.meanError)
})

for (const {alignment, line} of cartesian({
    alignment: [
        {position: 'left', anchor: 'start'},
        {position: 'center', anchor: 'middle'},
        {position: 'right', anchor: 'end'},
    ],
    line: [
        {kind: 'invalid XML controls', input: '第\u000b行\u0001', expected: '第 行\ufffd'},
        {kind: 'literal XML entities', input: '第&lt;行&gt;', expected: '第&lt;行&gt;'},
    ],
})) {
    test(`multiline SVG preserves ${alignment.position} alignment and Unicode with ${line.kind}`, async t => {
        const page = await editor(t)
        await page.mouse.dblclick(380, 200)
        const input = page.locator('#id-text')
        await input.fill('说明  <A> & 📌\n' + line.input)
        await page.getByRole('button', {name: 'Align text ' + alignment.position}).click()
        await input.press('Escape')
        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
        const svg = await saveSVG(page, dialog, 'Whiteboard.svg')
        const result = await page.evaluate(source => {
            const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
            const text = doc.querySelector('text')
            const lines = [...text.children]
            return {
                anchor: text.getAttribute('text-anchor'),
                lines: lines.map(line => line.textContent),
                baselines: lines.map(line => Number(line.getAttribute('y'))),
            }
        }, svg)

        assert.equal(result.anchor, alignment.anchor)
        assert.deepEqual(result.lines, ['说明  <A> & 📌', line.expected])
        assert.ok(result.baselines[1] > result.baselines[0])
    })
}

test('SVG keeps the trailing glyph at its canvas position after control characters', async t => {
    const page = await editor(t)
    const lines = ['A\vI', 'A\fI', 'A\tI', 'A\u0001I', 'A\bI', 'A\uffffI']
    await page.mouse.dblclick(380, 200)
    await page.locator('#id-text').fill(lines.join('\n'))
    await page.keyboard.press('Escape')
    await page.locator('#font-size').fill('96')
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
    const svg = await saveSVG(page, dialog, 'Whiteboard.svg')
    const errors = await page.evaluate(({svg, lines}) => {
        const root = new DOMParser().parseFromString(svg, 'image/svg+xml').documentElement
        document.body.append(root)
        const text = root.querySelector('text')
        const context = new OffscreenCanvas(1, 1).getContext('2d')
        context.font = text.style.font
        return Array.from(text.children, (span, i) => {
            const advance = span.getStartPositionOfChar(2).x - span.getStartPositionOfChar(0).x
            return Math.abs(advance - context.measureText(lines[i].slice(0, 2)).width)
        })
    }, {svg, lines})

    assert.equal(errors.length, lines.length)
    assert.ok(errors.every(error => error < 1), 'Glyph position errors ' + errors)
})

test('PNG and SVG frame imported pen ink outside its nominal box', async t => {
    const page = await editor(t)
    const pen = {
        type: 'pen',
        x: 0,
        y: 0,
        w: 100,
        h: 100,
        vertices: [[50, 0], [51, 1]],
        color: '#245dd1',
        border: 10,
        groupIds: [],
    }

    const header = Buffer.from(JSON.stringify({
        format: 'inktack',
        version: 5,
        name: 'Stroke',
        layers: [pen],
        paper: {color: '#ffffff', grid: false},
    }))

    const size = Buffer.alloc(4)
    size.writeUInt32BE(header.length)
    await page.locator('#board-upload').setInputFiles({
        name: 'stroke.board',
        mimeType: 'application/octet-stream',
        buffer: Buffer.concat([size, header]),
    })

    await page.locator('.canvas-objects button').waitFor()
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.getByRole('button', {name: 'Transparent'}).click()
    const pixel = await dialog.locator('canvas').evaluate(canvas =>
        [...canvas.getContext('2d').getImageData(75, 75, 1, 1).data])

    await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
    const svg = await saveSVG(page, dialog, 'Stroke.svg')
    assert.deepEqual(pixel, [36, 93, 209, 255])
    assert.match(svg, /viewBox="4975 -25 150 150"/)
})

test('round edges export as a rounded rectangle and four curved diamond tips', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [330, 240], [450, 320])
    await page.getByRole('button', {name: 'Round', exact: true}).click()
    await page.keyboard.press('d')
    await drag(page, [520, 240], [660, 320])
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
    await dialog.getByRole('button', {name: 'Transparent'}).click()
    const svg = await saveSVG(page, dialog, 'Whiteboard.svg')
    const result = await page.evaluate(source => {
        const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
        return [doc.querySelector('rect').getAttribute('rx'), doc.querySelector('path').getAttribute('d').match(/C/g).length]
    }, svg)

    assert.deepEqual(result, ['20', 4])
})
