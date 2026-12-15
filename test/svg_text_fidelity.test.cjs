const test = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, choose, drag, setZoom} = require('../test-support/editor.cjs')

async function comparePreviews(t, layers) {
    const page = await editor(t)
    const header = Buffer.from(JSON.stringify({
        format: 'inktack',
        version: 5,
        name: 'Drawing',
        layers,
        paper: {color: '#ffffff', grid: false},
    }))

    const size = Buffer.alloc(4)
    size.writeUInt32BE(header.length)
    await page.locator('#board-upload').setInputFiles({
        name: 'drawing.board',
        mimeType: 'application/octet-stream',
        buffer: Buffer.concat([size, header]),
    })

    await page.locator('.canvas-objects button').first().waitFor()
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.getByRole('button', {name: 'Transparent'}).click()
    const png = await dialog.locator('canvas').evaluateHandle(canvas =>
        canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height))

    await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
    return dialog.getByAltText('SVG preview').evaluate(async (image, expected) => {
        await image.decode()
        const {naturalWidth: width, naturalHeight: height} = image
        if (width !== expected.width || height !== expected.height) {
            throw new Error('SVG and PNG export sizes differ')
        }

        const context = new OffscreenCanvas(width, height).getContext('2d')
        context.drawImage(image, 0, 0)
        const actual = context.getImageData(0, 0, width, height)
        let ink = 0, difference = 0
        for (let i = 3; i < expected.data.length; i += 4) {
            ink += expected.data[i]
            difference += Math.abs(actual.data[i] - expected.data[i])
        }

        const source = await (await fetch(image.src)).text()
        const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
        return {ink, difference, fonts: [...doc.querySelectorAll('text')].map(node => node.style.fontSize)}
    }, png)
}

function textLayer(text, font, textAlign = 'left') {
    return {type: 'text', x: 0, y: 0, color: '#000000', groupIds: [], text, font, textAlign}
}

for (const {text, align} of cartesian({
    text: ['א\tווווו', 'א\u0001\u0001ב', 'س\vلام\rא', 'א!\t12ב\nA\t12ב', 'א!\t12\nא!\t!12A\nא!\tA12'],
    align: ['left', 'right', 'center'],
})) {
    test(`SVG preserves RTL glyph order and advances for ${JSON.stringify(text)} aligned ${align}`, async t => {
        const {ink, difference} = await comparePreviews(t, [textLayer(text, '96px system-ui', align)])
        assert.ok(ink > 0 && difference < ink * 0.05, 'Relative ink difference ' + difference / ink)
    })
}

for (const {relative, invalid} of cartesian({
    relative: ['6vw', '10vh'],
    invalid: [0xffff, 0xfffe],
})) {
    test(`SVG resolves relative fonts in pixels and serializes non-XML font names [${relative}, U+${invalid.toString(16)}]`, async t => {
        const layers = [
            textLayer('Hello', `${relative} Arial`),
            {...textLayer('World', `64px "Foo${String.fromCharCode(invalid)}", Arial`), y: 120},
            {...textLayer('Relative', '3em Arial'), y: 220},
        ]

        const {ink, difference, fonts} = await comparePreviews(t, layers)
        assert.equal(fonts.length, layers.length)
        assert.ok(fonts.every(size => size.endsWith('px')))
        assert.ok(ink > 0 && difference < ink * 0.05, 'Relative ink difference ' + difference / ink)
    })
}

for (const {border, repeats} of cartesian({
    border: [12, 8],
    repeats: [3, 8],
})) {
    test(`SVG paints a single pen point but leaves coincident multi-point strokes empty [${border}px, ${repeats} coincident points]`, async t => {
        const pen = {type: 'pen', x: 0, y: 0, w: 1, h: 1, border, color: '#245dd1', groupIds: []}
        const point = [0.5, 0.5]
        const {ink, difference} = await comparePreviews(t, [
            {...pen, vertices: [point]},
            {...pen, x: 40, vertices: [point, point]},
            {...pen, x: 80, vertices: Array(repeats).fill(point)},
            {...pen, x: 120, w: 40, vertices: [point, [1, 0.5], point]},
        ])

        assert.ok(ink > 0)
        assert.ok(difference < 255, 'Equivalent opaque pixels changed ' + difference / 255)
    })
}

for (const {family, size, bound} of cartesian({
    family: ['Georgia', 'Arial'],
    size: [320, 512],
    bound: [false, true],
})) {
    test(`export bounds include overhanging glyphs at large sizes [${family}, ${size}px, bound=${bound}]`, async t => {
        const page = await editor(t)
        if (bound) {
            await setZoom(page, 50)
            await page.keyboard.press('r')
            await drag(page, [520, 160], [650, 500])
            await page.keyboard.press('Enter')
            await page.getByRole('button', {name: 'Align text left', exact: true}).click()
        } else {
            await page.mouse.dblclick(400, 300)
        }

        await page.locator('#id-text').fill('j')
        await page.keyboard.press('Escape')
        await page.locator('#font-size').fill(String(size))
        await choose(page, 'Font family', family)
        await page.keyboard.press('Control+Shift+e')
        await page.getByRole('button', {name: 'SVG', exact: true}).click()
        const margin = await page.getByAltText('SVG preview').evaluate(async image => {
            const source = await (await fetch(image.src)).text()
            const root = new DOMParser().parseFromString(source, 'image/svg+xml').documentElement
            const context = new OffscreenCanvas(1, 1).getContext('2d')
            context.font = root.querySelector('text').style.font
            const x = Number(root.querySelector('tspan').getAttribute('x'))
            return x - root.viewBox.baseVal.x - context.measureText('j').actualBoundingBoxLeft
        })

        assert.ok(margin >= 0, 'Clipped left edge by ' + -margin + ' px')
    })
}
