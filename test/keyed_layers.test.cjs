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

for (const {side, fill} of cartesian({
    side: ['front', 'back'],
    fill: ['Rose', 'Clear'],
})) {
    test(`a ${fill} ellipse at the ${side} keeps four working layer controls without adding undo steps`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [300, 250], [510, 370])
        await page.keyboard.press('o')
        await page.getByRole('button', {name: 'Fill ' + fill, exact: true}).click()
        await drag(page, [600, 135], [760, 295])
        await page.keyboard.press('a')
        await drag(page, [509, 310], [601, 215])
        await page.mouse.click(680, 135)
        const rows = page.locator('.canvas-objects button')
        const order = () => rows.allInnerTexts()
        const initial = ['Arrow', 'Ellipse', 'Rectangle']
        assert.deepEqual(await order(), initial)
        const front = side === 'front'
        const move = front ? 'Bring forward' : 'Send backward'
        const edge = front ? 'Bring to front' : 'Send to back'
        const expected = front ? ['Ellipse', 'Arrow', 'Rectangle'] : ['Arrow', 'Rectangle', 'Ellipse']
        const action = name => page.getByRole('button', {name, exact: true})
        await action(move).click()
        assert.deepEqual(await order(), expected)
        for (const label of [move, edge]) {
            assert.ok(await action(label).isEnabled())
            await action(label).click()
            assert.deepEqual(await order(), expected)
        }

        assert.equal(await rows.filter({hasText: 'Ellipse'}).getAttribute('aria-pressed'), 'true')
        await page.keyboard.press('Control+z')
        assert.deepEqual(await order(), initial)
    })
}

for (const {platform, direction, toEdge} of cartesian({
    platform: ['MacIntel', 'Win32'],
    direction: ['front', 'back'],
    toEdge: [true, false],
})) {
    test(`layer keyboard actions move toward the ${direction} [${platform}, toEdge=${toEdge}]`, async t => {
        const page = await editor(t, null, {platform})
        for (const [index, tool] of ['r', 'o', 'd', 'l', 'a'].entries()) {
            const x = 240 + index * 130
            await page.keyboard.press(tool)
            await drag(page, [x, 180], [x + 80, 260])
        }

        const rows = page.locator('.canvas-objects button')
        const order = () => rows.allInnerTexts()
        const original = await order()
        await rows.nth(2).press('Space')
        const front = direction === 'front'
        const mac = platform === 'MacIntel'
        const keys = [mac ? 'Meta' : 'Control']
        if (toEdge) {
            keys.push(mac ? 'Alt' : 'Shift')
        }

        keys.push(front ? 'BracketRight' : 'BracketLeft')
        await page.keyboard.press(keys.join('+'))
        const expected = original.slice()
        const [diamond] = expected.splice(2, 1)
        const distance = toEdge ? 2 : 1
        expected.splice(front ? 2 - distance : 2 + distance, 0, diamond)
        assert.deepEqual(await order(), expected)
        await page.keyboard.press('Control+z')
        assert.deepEqual(await order(), original)
    })
}
