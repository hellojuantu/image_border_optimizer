const {test} = require('node:test')
const assert = require('node:assert/strict')
const {boardPanel, drag, editor, setWidth} = require('../../../test-support/editor.cjs')

test('a transparent image transfers its color and width to a line without hiding it, in one undoable edit', async t => {
    const page = await editor(t)
    await page.keyboard.press('l')
    await drag(page, [350, 180], [550, 190])
    await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    const layers = page.getByRole('group', {name: 'Canvas objects'})
    await layers.getByRole('button', {name: 'tile.png', exact: true}).waitFor()
    await page.getByRole('button', {name: 'Blue', exact: true}).click()
    await setWidth(page, 4)
    await page.getByLabel('Opacity').fill('0')
    await page.locator('#id-canvas').focus()
    await page.keyboard.press('Control+Alt+c')
    await layers.getByRole('button', {name: 'Line', exact: true}).press('Space')

    const original = (await boardPanel(page)).layers
    const [image, line] = original
    assert.equal(image.opacity, 0)
    assert.equal(image.border, 4)
    assert.equal(line.opacity, 100)
    assert.equal(line.border, 2)
    assert.notEqual(image.color, line.color)

    await page.keyboard.press('Control+Alt+v')
    assert.deepEqual((await boardPanel(page)).layers, [image, {...line, color: image.color, border: image.border}])
    await page.keyboard.press('Control+z')
    assert.deepEqual((await boardPanel(page)).layers, original)
})
