const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag} = require('../test-support/editor.cjs')

for (const {originalTool, insertedTool} of cartesian({
    originalTool: ['r', 'o'],
    insertedTool: ['o', 'r'],
})) {
    test(`layer ${originalTool} keeps its keyboard and move targets through ${insertedTool} insertion, reorder, relabel and removal`, async t => {
        const page = await editor(t)
        const rows = page.locator('.canvas-objects button')
        await page.keyboard.press(originalTool)
        await drag(page, [340, 160], [460, 270])
        const first = await rows.first().elementHandle()
        await page.keyboard.press(insertedTool)
        await drag(page, [600, 190], [720, 320])
        const checkRow = async index => {
            assert.equal(await rows.nth(index).evaluate((row, original) => row === original, first), true)
        }

        await checkRow(1)
        await page.locator('#id-canvas').press('Tab')
        assert.ok(await rows.first().evaluate(button => button === document.activeElement))
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('Space')
        await page.getByRole('button', {name: 'Bring forward'}).click()
        await checkRow(0)
        await page.locator('#id-canvas').press('Enter')
        await page.locator('#id-text').fill('Build')
        await page.keyboard.press('Escape')
        await checkRow(0)
        assert.equal(await rows.first().innerText(), 'Build')
        await page.getByRole('button', {name: 'Send backward'}).click()
        await checkRow(1)
        await rows.first().press('Space')
        await page.keyboard.press('Delete')
        await rows.nth(1).waitFor({state: 'detached'})
        await checkRow(0)
        assert.equal(await rows.first().innerText(), 'Build')
    })
}
