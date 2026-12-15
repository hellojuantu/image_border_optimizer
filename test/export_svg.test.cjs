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

for (const {width, label} of cartesian({
    width: [200, 160],
    label: ['<A> & "B"', '&lt;A&gt;'],
})) {
    test(`transparent SVG fits only the rotated selection and preserves XML characters in its label [${width}px, ${label}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [330, 240], [450, 320])
        await page.keyboard.press('o')
        await drag(page, [700 - width / 2, 240], [700 + width / 2, 320])
        await drag(page, [700, 216], [764, 280])
        await page.keyboard.press('Enter')
        await page.locator('#id-text').fill(label)
        await page.keyboard.press('Escape')

        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        const button = name => dialog.getByRole('button', {name, exact: true})
        await button('2×').click()
        await button('SVG').click()
        assert.equal(await button('Selection').getAttribute('aria-pressed'), 'true')
        assert.equal(await dialog.getByRole('group', {name: 'Scale'}).count(), 0)
        const size = [120, width + 40]
        assert.equal(await dialog.getByRole('status').textContent(), size.join(' × ') + ' px')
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
                pixels: [[0, 0], [20, 20], [60, 21], [21, image.height / 2]].map(([x, y]) => ctx.getImageData(x, y, 1, 1).data[3]),
            }
        }, svg)

        assert.deepEqual(result, {label, geometry: ['ellipse'], viewBox: size, size, pixels: [0, 0, 255, 255]})
    })
}

for (const {paper, prototype} of cartesian({
    paper: [
        {hex: '#abcdee', pixel: [171, 205, 238, 255]},
        {hex: '#f9fafb', pixel: [249, 250, 251, 255]},
    ],
    prototype: [
        {name: 'original', stroke: '#245dd1'},
        {name: 'Red', stroke: '#e03131'},
    ],
})) {
    test(`paper SVG renders the complete Release flow, including pen, connectors and labels, like the PNG [${paper.hex}, ${prototype.name}]`, async t => {
        const page = await editor(t)
        await page.goto('https://editor.test/?demo=release')
        await page.locator('.canvas-objects button[aria-pressed=true]').waitFor()
        if (prototype.name !== 'original') {
            await page.getByRole('button', {name: prototype.name, exact: true}).click()
        }

        await page.getByRole('button', {name: 'Main menu'}).click()
        await page.getByRole('button', {name: 'Background', exact: true}).click()
        const code = page.getByRole('textbox', {name: 'Hex color'})
        await code.fill(paper.hex)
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
                stroke: doc.querySelector('rect[stroke]').getAttribute('stroke'),
                size: [actual.width, actual.height],
                paper: [...actual.data.slice(0, 4)],
                meanError: error / actual.data.length,
            }
        }, {svg, png: png.toString('base64')})

        assert.deepEqual(result.size, [png.readUInt32BE(16), png.readUInt32BE(20)])
        assert.deepEqual(result.paper, paper.pixel)
        assert.equal(result.stroke, prototype.stroke)
        assert.equal(result.images, 0)
        assert.deepEqual(result.labels, ['Prototype', 'Ready?', 'Publish', 'Yes', 'No, revise', 'Release flow'])
        assert.ok(result.meanError < 0.1, 'Mean channel difference ' + result.meanError)
    })
}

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

for (const {prefix, fontSize} of cartesian({
    prefix: ['A', 'W'],
    fontSize: [96, 48],
})) {
    test(`SVG keeps the trailing glyph at its canvas position after control characters [${prefix}, ${fontSize}px]`, async t => {
        const page = await editor(t)
        const controls = ['\v', '\f', '\t', '\u0001', '\b', '\uffff']
        const lines = controls.map(control => prefix + control + 'I')
        await page.mouse.dblclick(380, 200)
        await page.locator('#id-text').fill(lines.join('\n'))
        await page.keyboard.press('Escape')
        await page.locator('#font-size').fill(String(fontSize))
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
}

for (const {origin, route} of cartesian({
    origin: [999999800, -1000000000],
    route: ['Straight', 'Elbow'],
})) {
    test(`SVG at the board limits keeps the frame and labelled ${route} arrow aligned with PNG [${origin}]`, async t => {
        const page = await editor(t)
        const style = {color: '#1e1e1e', border: 2, opacity: 100, pattern: 'Solid', groupIds: []}
        const layers = [
            {...style, type: 'rect', nodeId: 'box', x: origin, y: origin, w: 180, h: 140, fill: 'none'},
            {
                ...style,
                type: 'arrow',
                route,
                fromX: origin + 10,
                fromY: origin + 10,
                toX: origin + 170,
                toY: origin + 130,
                label: {text: 'go', font: '24px Arial', color: '#111111'},
            },
        ]

        const paper = {color: '#ffffff', grid: false}
        const header = Buffer.from(JSON.stringify({format: 'inktack', version: 5, name: 'Box', layers, paper}))
        const size = Buffer.alloc(4)
        size.writeUInt32BE(header.length)
        await page.locator('#board-upload').setInputFiles({
            name: 'box.board',
            mimeType: 'application/octet-stream',
            buffer: Buffer.concat([size, header]),
        })

        await page.locator('.canvas-objects button').nth(1).waitFor()
        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.getByRole('button', {name: 'Transparent'}).click()
        const png = await dialog.locator('canvas').evaluateHandle(canvas =>
            canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height))

        await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
        const svg = await saveSVG(page, dialog, 'Box.svg')
        const difference = await page.evaluate(async ({svg, png}) => {
            const image = new Image()
            image.src = 'data:image/svg+xml,' + encodeURIComponent(svg)
            await image.decode()
            const context = new OffscreenCanvas(png.width, png.height).getContext('2d')
            context.drawImage(image, 0, 0)
            const data = context.getImageData(0, 0, png.width, png.height).data
            let error = 0
            for (let i = 3; i < data.length; i += 4) {
                error += Math.abs(data[i] - png.data[i])
            }

            return error / 255
        }, {svg, png})

        assert.ok(difference < 2, 'Equivalent opaque pixels changed: ' + difference)
    })
}

for (const {offset, stroke} of cartesian({
    offset: [50, -2],
    stroke: [
        {border: 10, padding: 25, size: 150},
        {border: 4, padding: 22, size: 144},
    ],
})) {
    test(`PNG and SVG frame imported pen ink outside its nominal box [offset=${offset}, border=${stroke.border}]`, async t => {
        const page = await editor(t)
        const pen = {
            type: 'pen',
            x: 0,
            y: 0,
            w: 100,
            h: 100,
            vertices: [[offset, 0], [offset + 1, 1]],
            color: '#245dd1',
            border: stroke.border,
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
        const pixel = await dialog.locator('canvas').evaluate((canvas, center) =>
            [...canvas.getContext('2d').getImageData(center, center, 1, 1).data], stroke.size / 2)

        await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
        const svg = await saveSVG(page, dialog, 'Stroke.svg')
        assert.deepEqual(pixel, [36, 93, 209, 255])
        const {padding, size: side} = stroke
        const viewBox = svg.match(/viewBox="([^"]+)"/)?.[1]
        assert.equal(viewBox, `${offset * pen.w - padding} -${padding} ${side} ${side}`)
    })
}

for (const {rect, diamond} of cartesian({
    rect: [
        {width: 120, height: 80, radius: 19.5},
        {width: 160, height: 160, radius: 32},
    ],
    diamond: [
        {width: 140, height: 80},
        {width: 80, height: 140},
    ],
})) {
    test(`round edges export as a rounded rectangle and four curved diamond tips [rect=${rect.width}×${rect.height}, diamond=${diamond.width}×${diamond.height}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [330, 240], [330 + rect.width, 240 + rect.height])
        await page.getByRole('button', {name: 'Round', exact: true}).click()
        await page.keyboard.press('d')
        await drag(page, [520, 240], [520 + diamond.width, 240 + diamond.height])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+Shift+e')
        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
        await dialog.getByRole('button', {name: 'Transparent'}).click()
        const svg = await saveSVG(page, dialog, 'Whiteboard.svg')
        const result = await page.evaluate(source => {
            const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
            const paths = Array.from(doc.querySelectorAll('path'), path => path.getAttribute('d'))
            const rectangle = paths.find(path => path.includes('Q'))
            const diamond = paths.find(path => path.includes('C'))
            const [startX, , endX, , right] = rectangle.match(/-?[\d.]+/g).map(Number)
            return [rectangle.match(/Q/g).length, right - endX, startX, diamond.match(/C/g).length]
        }, svg)

        assert.deepEqual(result, [4, rect.radius, 330 + 1 + rect.radius, 4])
    })
}
