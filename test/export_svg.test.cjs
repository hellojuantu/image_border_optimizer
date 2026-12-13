const test = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {editor, drag} = require('../test-support/editor.cjs')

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
    await page.getByRole('button', {name: 'Transform', exact: true}).waitFor()
    await page.getByRole('button', {name: 'Main menu'}).click()
    await page.getByRole('button', {name: 'Background', exact: true}).click()
    const code = page.getByRole('textbox', {name: 'Hex color'})
    await code.fill('#abcdee')
    await code.press('Enter')
    await page.keyboard.press('Escape')

    const [file] = await Promise.all([page.waitForEvent('download'), page.getByTitle('Export PNG').click()])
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
    // Allow small differences in edge antialiasing between SVG and canvas.
    assert.ok(result.meanError < 0.1, 'Mean channel difference ' + result.meanError)
})

test('multiline SVG text preserves Unicode and alignment even when pasted text contains an invalid XML character', async t => {
    const page = await editor(t)
    await page.mouse.dblclick(380, 200)
    const input = page.locator('#id-text')
    await input.fill('说明  <A> & 📌\n第\u000b行')
    await page.getByRole('button', {name: 'Align text right'}).click()
    await input.press('Escape')
    await page.keyboard.press('Control+Shift+e')
    const dialog = page.getByRole('dialog', {name: 'Export image'})
    await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
    const svg = await saveSVG(page, dialog, 'Whiteboard.svg')
    const result = await page.evaluate(source => {
        const doc = new DOMParser().parseFromString(source, 'image/svg+xml')
        const text = doc.querySelector('text')
        const lines = [...text.querySelectorAll('tspan')]
        return {
            anchor: text.getAttribute('text-anchor'),
            lines: lines.map(line => line.textContent),
            baselines: lines.map(line => Number(line.getAttribute('y'))),
        }
    }, svg)

    assert.equal(result.anchor, 'end')
    assert.deepEqual(result.lines, ['说明  <A> & 📌', '第\ufffd行'])
    assert.ok(result.baselines[1] > result.baselines[0])
})
