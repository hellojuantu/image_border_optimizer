const test = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, setWidth} = require('../test-support/editor.cjs')

for (const {pattern, labelled} of cartesian({pattern: ['Dashed', 'Solid'], labelled: [true, false]})) {
    test(`transparent SVG preserves pen paths, crossing line and solid wings (${pattern} shaft, labelled=${labelled})`, async t => {
        const page = await editor(t)
        await page.keyboard.press('p')
        const canvas = page.locator('#id-canvas')
        await canvas.click({position: {x: 730, y: 290}})
        const {x, y} = await canvas.boundingBox()
        await page.mouse.move(x + 450, y + 290)
        await page.mouse.down()
        await page.mouse.move(x + 500, y + 240)
        await page.mouse.move(x + 550, y + 290)
        await page.mouse.up()
        await page.keyboard.press('l')
        await drag(page, [590, 260], [590, 420])
        await page.keyboard.press('a')
        await drag(page, [400, 350], [800, 350])
        if (labelled) {
            await page.keyboard.press('Enter')
            await page.locator('#id-text').fill('I            I')
            await page.keyboard.press('Escape')
        }

        const stroke = page.getByRole('button', {name: pattern, exact: true})
        await stroke.click()
        assert.equal(await stroke.getAttribute('aria-pressed'), 'true')
        await page.keyboard.press('Control+Shift+e')

        const dialog = page.getByRole('dialog', {name: 'Export image'})
        await dialog.getByRole('button', {name: 'Canvas', exact: true}).click()
        await dialog.getByRole('button', {name: 'Transparent'}).click()
        const png = await dialog.locator('canvas').evaluateHandle(canvas =>
            canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height))

        await dialog.getByRole('button', {name: 'SVG', exact: true}).click()
        const difference = await dialog.getByAltText('SVG preview').evaluate(async (image, expected) => {
            await image.decode()
            const {width, height} = expected
            const ctx = new OffscreenCanvas(width, height).getContext('2d')
            ctx.drawImage(image, 0, 0)
            const actual = ctx.getImageData(0, 0, width, height).data
            let error = 0
            for (let i = 3; i < actual.length; i += 4) {
                error += Math.abs(actual[i] - expected.data[i])
            }

            return error / 255
        }, png)

        assert.ok(difference < 2, 'Equivalent opaque pixels changed: ' + difference)
    })
}

for (const {pattern, scale} of cartesian({pattern: ['Solid', 'Dashed', 'Dotted'], scale: [1, 3]})) {
    test(`PNG and SVG include the round ${pattern} line start inside 20px padding at ${scale}×`, async t => {
        const page = await editor(t)
        await page.keyboard.press('l')
        await setWidth(page, 4)
        await page.getByRole('button', {name: pattern, exact: true}).click()
        await drag(page, [400, 240], [600, 240])
        await page.keyboard.press('Control+Shift+e')

        const dialog = page.getByRole('dialog', {name: 'Export image'})
        const button = name => dialog.getByRole('button', {name, exact: true})
        await button('Transparent').click()
        await button(scale + '×').click()
        const png = await dialog.locator('canvas').evaluate(canvas => canvas.toDataURL())
        await button('SVG').click()
        const svg = await dialog.getByAltText('SVG preview').getAttribute('src')
        for (const [source, ratio] of [[png, scale], [svg, 1]]) {
            const pixels = await page.evaluate(async ({source, ratio}) => {
                const image = new Image()
                image.src = source
                await image.decode()
                const {width, height} = image
                const ctx = new OffscreenCanvas(width, height).getContext('2d')
                ctx.drawImage(image, 0, 0)
                const alpha = x => ctx.getImageData(x * ratio, 22 * ratio, 1, 1).data[3]
                return [width, height, alpha(19), alpha(21)]
            }, {source, ratio})

            assert.deepEqual(pixels, [244 * ratio, 44 * ratio, 0, 255])
        }
    })
}
