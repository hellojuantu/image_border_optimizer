const {test} = require('node:test')
const assert = require('node:assert/strict')
const {boardPanel, drag, editor, setWidth} = require('../../../test-support/editor.cjs')
const {cartesian} = require('../../../test-support/cartesian.cjs')

for (const {width, opacity} of cartesian({
    width: [{image: 4, line: 4}, {image: 0, line: 2}],
    opacity: [{image: 0, line: 100}, {image: 50, line: 50}],
})) {
    test(`image style at ${width.image} px and ${opacity.image}% keeps the line visible in one undoable edit`, async t => {
        const page = await editor(t)
        await page.keyboard.press('l')
        await drag(page, [350, 180], [550, 190])
        await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
        const layers = page.getByRole('group', {name: 'Canvas objects'})
        await layers.getByRole('button', {name: 'tile.png', exact: true}).waitFor()
        await page.getByRole('button', {name: 'Blue', exact: true}).click()
        if (width.image) {
            await setWidth(page, width.image)
        }

        await page.getByLabel('Opacity').fill(String(opacity.image))
        await page.locator('#id-canvas').focus()
        await page.keyboard.press('Control+Alt+c')
        await layers.getByRole('button', {name: 'Line', exact: true}).press('Space')

        const original = (await boardPanel(page)).layers
        const [image, line] = original
        assert.equal(image.opacity, opacity.image)
        assert.equal(image.border, width.image)
        assert.equal(line.opacity, 100)
        assert.equal(line.border, 2)
        assert.notEqual(image.color, line.color)

        await page.keyboard.press('Control+Alt+v')
        assert.deepEqual((await boardPanel(page)).layers, [image, {...line, color: image.color, border: width.line, opacity: opacity.line}])
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, original)
    })
}
