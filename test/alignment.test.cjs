const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag} = require('../test-support/editor.cjs')

const button = (page, name) => page.getByRole('button', {name, exact: true})

async function rectangles(page, boxes) {
    for (const [x, y, w, h] of boxes) {
        await page.keyboard.press('r')
        await drag(page, [x, y], [x + w, y + h])
    }

    await page.keyboard.press('Control+a')
}

async function positions(page) {
    const rows = page.locator('.layer-label')
    const values = []
    for (let i = await rows.count() - 1; i >= 0; i--) {
        await rows.nth(i).click()
        const x = await page.getByLabel('X', {exact: true}).inputValue()
        const y = await page.getByLabel('Y', {exact: true}).inputValue()
        values.push([Number(x), Number(y)])
    }

    return values
}

test('alignment uses selection bounds and each command is one undo step', async t => {
    const page = await editor(t)
    await rectangles(page, [[300, 120, 80, 40], [480, 200, 40, 60], [650, 340, 100, 80]])
    await page.setViewportSize({width: 820, height: 640})
    assert.ok(await page.locator('.gen-attribute').evaluate(form => form.scrollWidth <= form.clientWidth))
    await button(page, 'Align horizontal centers').press('Enter')
    await button(page, 'Align bottom').click()
    assert.deepEqual(await positions(page), [[485, 380], [505, 360], [475, 340]])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await positions(page), [[485, 120], [505, 200], [475, 340]])
    await page.keyboard.press('Control+z')
    assert.deepEqual(await positions(page), [[300, 120], [480, 200], [650, 340]])
    await page.keyboard.press('Control+y')
    await page.keyboard.press('Control+y')
    await page.reload()
    await page.locator('.layer-label').last().waitFor()
    assert.deepEqual(await positions(page), [[485, 380], [505, 360], [475, 340]])
})

test('align and distribute treat a group as one object without changing member offsets', async t => {
    const page = await editor(t)
    await rectangles(page, [[280, 100, 40, 40], [410, 210, 40, 40], [460, 260, 70, 30], [760, 480, 60, 80]])
    const rows = page.locator('.layer-label')
    await rows.nth(1).click()
    await rows.nth(2).click({modifiers: ['Shift']})
    assert.ok(await button(page, 'Distribute horizontally').isHidden())
    assert.ok(await button(page, 'Ungroup').isHidden())
    await button(page, 'Group').click()
    assert.ok(await button(page, 'Group').isHidden())
    assert.equal(await button(page, 'Align left').count(), 0)
    await rows.last().click({modifiers: ['Shift']})
    assert.ok(await button(page, 'Distribute vertically').isHidden())
    await rows.first().click({modifiers: ['Shift']})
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
