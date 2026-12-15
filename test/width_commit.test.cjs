const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, confirmOpenBoard, drag, setWidth, boardPanel} = require('../test-support/editor.cjs')

async function rectangle(t) {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [340, 140], [540, 240])
    return page
}

async function ellipse(page) {
    await page.getByTitle('Ellipse', {exact: true}).click()
    await drag(page, [600, 140], [740, 240])
}

test('opacity and width presets have separate undo steps for mixed selections', async t => {
    const page = await rectangle(t)
    await ellipse(page)
    await page.getByRole('button', {name: '4 px', exact: true}).click()
    await page.keyboard.press('Control+a')
    await setWidth(page, 1)
    await page.getByLabel('Opacity').click()
    const styles = async () => (await boardPanel(page)).layers.map(({border, opacity}) => [border, opacity])
    assert.deepEqual(await styles(), [[1, 50], [1, 50]])
    await page.getByTitle('Undo').click()
    assert.deepEqual(await styles(), [[1, 100], [1, 100]])
    await page.getByTitle('Undo').click()
    assert.deepEqual(await styles(), [[4, 100], [2, 100]])
})

test('undo after a drag restores the position before undoing the width', async t => {
    const page = await rectangle(t)
    await setWidth(page, 4)
    await drag(page, [440, 140], [480, 180])
    const geometry = async () => (await boardPanel(page)).layers.map(({x, y, border}) => [x, y, border])
    assert.deepEqual(await geometry(), [[380, 180, 4]])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await geometry(), [[340, 140, 4]])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await geometry(), [[340, 140, 2]])
})

test('undoing open board retains the width entered before the file picker', async t => {
    const page = await rectangle(t)
    const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    await setWidth(page, 4)
    await page.keyboard.press('Control+o')
    const chooser = await confirmOpenBoard(page)
    await chooser.setFiles(await file.path())
    await page.locator('.canvas-objects button[aria-pressed=false]').waitFor()
    assert.equal((await boardPanel(page)).layers[0].border, 2)
    await page.keyboard.press('Control+z')
    assert.equal((await boardPanel(page)).layers[0].border, 4)
})

test('an immediate reload keeps the selected preset', async t => {
    const page = await rectangle(t)
    await setWidth(page, 4)
    await page.reload()
    await page.locator('.canvas-objects button').press('Space')
    assert.equal((await boardPanel(page)).layers[0].border, 4)
})

for (const {preset, matchingLayer} of cartesian({
    preset: [['Home', 0], ['End', 100], ['click', 50]],
    matchingLayer: ['first', 'last'],
})) {
    const [action, value] = preset
    test(`${action} resolves mixed opacity when the ${matchingLayer} layer already has the requested value`, async t => {
        const page = await rectangle(t)
        const opacity = page.getByLabel('Opacity')
        const firstMatches = matchingLayer === 'first'
        const original = firstMatches ? [value, 45] : [45, value]
        await opacity.fill(String(original[1]))
        await ellipse(page)
        await opacity.fill(String(original[0]))
        await page.locator('.canvas-objects button').last().press('Shift+Space')
        assert.equal(await opacity.getAttribute('aria-valuetext'), 'Mixed')
        if (action === 'click') {
            await opacity.click()
        } else {
            await opacity.press(action)
        }

        assert.equal(await opacity.getAttribute('aria-valuetext'), value + '%')
        const values = async () => (await boardPanel(page)).layers.map(layer => layer.opacity)
        assert.deepEqual(await values(), [value, value])
        await page.getByTitle('Undo').click()
        assert.deepEqual(await values(), original)
    })
}

test('nudging from a focused width preset preserves the width', async t => {
    const page = await rectangle(t)
    await setWidth(page, 1)
    await page.keyboard.press('ArrowRight')
    const {x, border} = (await boardPanel(page)).layers[0]
    assert.deepEqual([x, border], [341, 1])
    await page.keyboard.press('Control+z')
    assert.equal((await boardPanel(page)).layers[0].border, 1)
})

test('duplicating from a width preset copies the selected width as a separate undo step', async t => {
    const page = await rectangle(t)
    await setWidth(page, 1)
    assert.ok(await page.getByRole('button', {name: '1 px', exact: true}).evaluate(button => button === document.activeElement))
    await page.keyboard.press('Control+d')

    const rectangles = async () => (await boardPanel(page)).layers.map(({x, border}) => [x, border])
    assert.deepEqual(await rectangles(), [[356, 1], [340, 1]])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await rectangles(), [[340, 1]])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await rectangles(), [[340, 2]])
})
