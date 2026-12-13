const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag, openWidth, boardPanel} = require('../test-support/editor.cjs')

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

async function enterWidth(page, value) {
    await (await openWidth(page)).pressSequentially(value)
}

test('clicking opacity commits the pending mixed width before changing the slider', async t => {
    const page = await rectangle(t)
    await ellipse(page)
    await page.getByRole('button', {name: '4 px', exact: true}).click()
    await page.keyboard.press('Control+a')
    await enterWidth(page, '12')
    await page.getByLabel('Opacity').click()
    const styles = async () => (await boardPanel(page)).layers.map(({border, opacity}) => [border, opacity])
    assert.deepEqual(await styles(), [[12, 50], [12, 50]])
    await page.getByTitle('Undo').click()
    assert.deepEqual(await styles(), [[12, 100], [12, 100]])
    await page.getByTitle('Undo').click()
    assert.deepEqual(await styles(), [[4, 100], [2, 100]])
})

test('undo after a drag restores the position before undoing the width', async t => {
    const page = await rectangle(t)
    await enterWidth(page, '8')
    await drag(page, [440, 140], [480, 180])
    const geometry = async () => (await boardPanel(page)).layers.map(({x, y, border}) => [x, y, border])
    assert.deepEqual(await geometry(), [[380, 180, 8]])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await geometry(), [[340, 140, 8]])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await geometry(), [[340, 140, 2]])
})

test('undoing open board retains the width entered before the file picker', async t => {
    const page = await rectangle(t)
    const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    await enterWidth(page, '17')
    const [chooser] = await Promise.all([page.waitForEvent('filechooser'), page.keyboard.press('Control+o')])
    await chooser.setFiles(await file.path())
    await page.locator('.image-block').nth(1).waitFor()
    await page.keyboard.press('Control+z')
    assert.equal(await page.locator('.image-block').count(), 1)
    assert.equal((await boardPanel(page)).layers[0].border, 17)
})

test('an immediate reload keeps a valid width and ignores an invalid edit', async t => {
    const page = await rectangle(t)
    for (const value of ['17', '25']) {
        await enterWidth(page, value)
        await page.reload()
        await page.locator('.layer-label').click()
        assert.equal((await boardPanel(page)).layers[0].border, 17)
    }
})

for (const [action, value] of [['Home', 0], ['End', 100], ['click', 50]]) {
    test(action + ' resolves mixed opacity when the first layer already has the requested value', async t => {
        const page = await rectangle(t)
        const opacity = page.getByLabel('Opacity')
        await opacity.fill('45')
        await ellipse(page)
        await opacity.fill(String(value))
        await page.locator('.layer-label').last().click({modifiers: ['Shift']})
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
        assert.deepEqual(await values(), [value, 45])
    })
}

test('nudging from a width preset commits the outstanding number first', async t => {
    const page = await rectangle(t)
    await enterWidth(page, '12')
    await page.keyboard.press('Shift+Tab')
    await page.keyboard.press('ArrowRight')
    const {x, border} = (await boardPanel(page)).layers[0]
    assert.deepEqual([x, border], [341, 12])
    await page.keyboard.press('Control+z')
    assert.equal((await boardPanel(page)).layers[0].border, 12)
})

test('duplicating from a width preset copies the pending width as a separate undo step', async t => {
    const page = await rectangle(t)
    await enterWidth(page, '12')
    await page.keyboard.press('Shift+Tab')
    assert.ok(await page.getByRole('button', {name: '4 px', exact: true}).evaluate(button => button === document.activeElement))
    await page.keyboard.press('Control+d')

    const rectangles = async () => (await boardPanel(page)).layers.map(({x, border}) => [x, border])
    assert.deepEqual(await rectangles(), [[356, 12], [340, 12]])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await rectangles(), [[340, 12]])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await rectangles(), [[340, 2]])
})
