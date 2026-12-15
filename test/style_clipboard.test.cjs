const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {readFile} = require('node:fs/promises')
const {setWidth, editor, drag} = require('../test-support/editor.cjs')

const button = (page, name) => page.getByRole('button', {name, exact: true})

async function layers(page) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    const bytes = await readFile(await download.path())
    return JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32BE(0))).layers
}

for (const {width, stroke} of cartesian({
    width: [4, 1],
    stroke: ['Dashed', 'Dotted'],
})) {
    test(`paste a style snapshot onto a mixed group as one edit, respecting locks and input focus [${width} px, ${stroke}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('o')
        await drag(page, [330, 150], [460, 250])
        await page.keyboard.press('l')
        await drag(page, [350, 310], [670, 320])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press('r')
        await drag(page, [550, 150], [710, 260])
        await button(page, 'Red').click()
        await button(page, 'Fill Mint').click()
        await setWidth(page, width)
        await page.getByLabel('Opacity').fill('50')
        await button(page, stroke).click()
        const [{color, fill, border, pattern, opacity}] = await layers(page)
        await page.keyboard.press('Control+Alt+c')
        await button(page, 'Blue').click()
        await page.locator('.canvas-objects button').last().press('Space')
        await page.keyboard.press('Control+Shift+l')
        const locked = await layers(page)
        await page.keyboard.press('Control+Alt+v')
        assert.deepEqual(await layers(page), locked)
        await page.keyboard.press('Control+Shift+l')
        const original = await layers(page)
        await button(page, 'Stroke color').click()
        await page.getByLabel('Hex color').press('Control+Alt+v')
        await page.keyboard.press('Escape')
        await page.locator('#id-canvas').focus()
        assert.deepEqual(await layers(page), original)
        await page.keyboard.press('Control+Alt+v')
        const style = {color, border, pattern, opacity}
        const [source, line, ellipse] = original
        const pasted = [source, {...line, ...style}, {...ellipse, ...style, fill}]
        assert.deepEqual(await layers(page), pasted)
        assert.equal(await button(page, width + ' px').getAttribute('aria-pressed'), 'true')
        await page.keyboard.press('Control+z')
        assert.deepEqual(await layers(page), original)
        await page.keyboard.press('Control+Shift+z')
        assert.deepEqual(await layers(page), pasted)
    })
}

for (const {textAlign, verticalAlign} of cartesian({
    textAlign: ['right', 'left'],
    verticalAlign: ['bottom', 'top'],
})) {
    test(`copy the first selected label style to existing text without changing content or positions [${textAlign}, ${verticalAlign}]`, async t => {
        const page = await editor(t)
        const input = page.locator('#id-text')
        await page.keyboard.press('t')
        await page.mouse.click(335, 160)
        await input.fill('Heading')
        await page.keyboard.press('Escape')
        await page.keyboard.press('a')
        await drag(page, [330, 250], [650, 250])
        await page.keyboard.press('Enter')
        await input.fill('Arrow')
        await page.keyboard.press('Escape')
        await page.keyboard.press('o')
        await drag(page, [330, 330], [480, 430])
        await page.keyboard.press('Enter')
        await input.fill('Target')
        await page.keyboard.press('Escape')
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press('r')
        await drag(page, [560, 330], [730, 430])
        await page.keyboard.press('Enter')
        await input.fill('Source')
        await button(page, 'Red').click()
        await button(page, 'L').click()
        await button(page, 'Align text ' + textAlign).click()
        await button(page, 'Align text ' + verticalAlign).click()
        await page.keyboard.press('Escape')
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Meta+Alt+c')
        await page.locator('.canvas-objects button').last().press('Space')
        const [source, ellipse, arrow, heading] = await layers(page)
        await page.keyboard.press('Meta+Alt+v')
        const style = {color: source.label.color, font: source.label.font, textAlign}
        assert.deepEqual(await layers(page), [
            source,
            {...ellipse, label: {...ellipse.label, ...style, verticalAlign}},
            {...arrow, label: {...arrow.label, ...style}},
            {...heading, ...style},
        ])
    })
}

for (const {shape, opacity} of cartesian({
    shape: ['line', 'rectangle'],
    opacity: [100, 0, 50],
})) {
    test(`a borderless image at ${opacity}% opacity supplies color without hiding a ${shape} stroke`, async t => {
        const page = await editor(t)
        const line = shape === 'line'
        await page.keyboard.press(line ? 'l' : 'r')
        await drag(page, [350, 180], [550, 190])
        const [picker] = await Promise.all([
            page.waitForEvent('filechooser'),
            button(page, 'Insert image').click(),
        ])

        await picker.setFiles('test/fixtures/tile.png')
        await page.locator('.canvas-objects button').first().getByText('tile.png').waitFor()
        await button(page, 'Blue').click()
        if (opacity !== 100) {
            await page.getByLabel('Opacity').fill(String(opacity))
            await page.locator('#id-canvas').focus()
        }

        await page.keyboard.press('Control+Alt+c')
        await page.locator('.canvas-objects button').last().press('Space')
        const [image, target] = await layers(page)
        assert.equal(target.type, line ? 'line' : 'rect')
        assert.ok(target.border > 0)
        assert.equal(target.opacity, 100)
        assert.equal(image.opacity, opacity)
        assert.equal(image.border, 0)
        assert.notEqual(image.color, target.color)
        await page.keyboard.press('Control+Alt+v')
        assert.deepEqual(await layers(page), [image, {...target, color: image.color, opacity: opacity || target.opacity}])
    })
}

for (const {opacity, shape} of cartesian({
    opacity: [100, 0],
    shape: ['r', 'l'],
})) {
    test(`a clear borderless image preserves ink on mixed text and ${shape} [${opacity}%]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(shape)
        await drag(page, [350, 180], [550, 240])
        await page.keyboard.press('t')
        await page.mouse.click(350, 400)
        await page.locator('#id-text').fill('Note')
        await page.keyboard.press('Escape')
        await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        await page.locator('.canvas-objects button').first().getByText('tile.png').waitFor()
        await button(page, 'Stroke color').click()
        await page.keyboard.press('q')
        await page.keyboard.press('Escape')
        await page.getByLabel('Opacity').fill(String(opacity))
        await page.locator('#id-canvas').focus()
        await page.keyboard.press('Control+Alt+c')
        await page.keyboard.press('Control+a')
        const original = await layers(page)
        assert.equal(original[0].color, 'transparent')
        assert.equal(original[0].border, 0)
        await page.keyboard.press('Control+Alt+v')
        assert.deepEqual(await layers(page), original)
    })
}
