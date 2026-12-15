const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, editor, drag} = require('../test-support/editor.cjs')

const button = (page, name) => page.getByRole('button', {name, exact: true})

async function rectangles(page, boxes) {
    for (const [x, y, w, h] of boxes) {
        await page.keyboard.press('r')
        await drag(page, [x, y], [x + w, y + h])
    }

    await page.keyboard.press('Control+a')
}

async function positions(page) {
    const {layers} = await boardPanel(page)
    return layers.reverse().map(({x, y}) => [x, y])
}

for (const {horizontal, vertical} of cartesian({
    horizontal: [
        {name: 'Align horizontal centers', x: [485, 505, 475]},
        {name: 'Align right', x: [670, 710, 650]},
    ],
    vertical: [
        {name: 'Align bottom', y: [380, 360, 340]},
        {name: 'Align vertical centers', y: [250, 240, 230]},
    ],
})) {
    test(`${horizontal.name} then ${vertical.name} use selection bounds and undo independently`, async t => {
        const page = await editor(t)
        const boxes = [[300, 120, 80, 40], [480, 200, 40, 60], [650, 340, 100, 80]]
        await rectangles(page, boxes)
        await page.setViewportSize({width: 820, height: 640})
        assert.ok(await page.locator('.gen-attribute').evaluate(form => form.scrollWidth <= form.clientWidth))
        await button(page, horizontal.name).press('Enter')
        await button(page, vertical.name).click()
        const aligned = horizontal.x.map((x, i) => [x, vertical.y[i]])
        assert.deepEqual(await positions(page), aligned)
        await page.keyboard.press('Control+z')
        assert.deepEqual(await positions(page), horizontal.x.map((x, i) => [x, boxes[i][1]]))
        await page.keyboard.press('Control+z')
        assert.deepEqual(await positions(page), [[300, 120], [480, 200], [650, 340]])
        await page.keyboard.press('Control+y')
        await page.keyboard.press('Control+y')
        await page.reload()
        await page.locator('.canvas-objects button').last().waitFor()
        assert.deepEqual(await positions(page), aligned)
    })
}

test('align and distribute treat a group as one object without changing member offsets', async t => {
    const page = await editor(t)
    await rectangles(page, [[280, 100, 40, 40], [410, 210, 40, 40], [460, 260, 70, 30], [760, 480, 60, 80]])
    const rows = page.locator('.canvas-objects button')
    await rows.nth(1).press('Space')
    await rows.nth(2).press('Shift+Space')
    assert.ok(await button(page, 'Distribute horizontally').isHidden())
    assert.ok(await button(page, 'Ungroup').isHidden())
    await button(page, 'Group').click()
    assert.ok(await button(page, 'Group').isHidden())
    assert.equal(await button(page, 'Align left').count(), 0)
    await rows.last().press('Shift+Space')
    assert.ok(await button(page, 'Distribute vertically').isHidden())
    await rows.first().press('Shift+Space')
    await button(page, 'Distribute horizontally').click()
    await button(page, 'Distribute vertically').click()
    await button(page, 'Ungroup').click()
    assert.deepEqual(await positions(page), [[280, 100], [480, 270], [530, 320], [760, 480]])
    await page.keyboard.press('Control+z')
    await page.keyboard.press('Control+a')
    await button(page, 'Align right').click()
    await button(page, 'Align vertical centers').click()
    await button(page, 'Ungroup').click()
    assert.deepEqual(await positions(page), [[780, 310], [700, 290], [750, 340], [760, 290]])
})

test('overlapping objects distribute by center when there is no free space', async t => {
    const page = await editor(t)
    await rectangles(page, [[340, 100, 100, 40], [360, 210, 80, 40], [430, 300, 100, 40]])
    await button(page, 'Distribute horizontally').click()
    assert.deepEqual(await positions(page), [[340, 100], [395, 210], [430, 300]])
    await page.keyboard.press('Control+a')
    await button(page, 'Align left').click()
    await button(page, 'Align top').click()
    assert.deepEqual(await positions(page), [[340, 100], [340, 100], [340, 100]])
})
