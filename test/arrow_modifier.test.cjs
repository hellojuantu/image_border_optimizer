const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag} = require('../test-support/editor.cjs')

async function diagram(t) {
    const page = await editor(t)
    for (const x of [300, 700]) {
        await page.keyboard.press('r')
        await drag(page, [x, 160], [x + 100, 240])
    }

    await page.keyboard.press('a')
    return page
}

async function ink(page, ...xs) {
    return page.locator('#id-canvas').evaluate(async (canvas, xs) => {
        await new Promise(requestAnimationFrame)
        const context = canvas.getContext('2d')
        return xs.map(x => context.getImageData(x, 200, 1, 1).data[3] > 0)
    }, xs)
}

for (const key of ['Control', 'Meta']) {
    test(key + ' hides the hover outline and draws an unbound arrow through both boxes', async t => {
        const page = await diagram(t)
        await page.mouse.move(350, 200)
        assert.deepEqual(await ink(page, 296), [true])
        await page.keyboard.down(key)
        assert.deepEqual(await ink(page, 296), [false])
        await page.keyboard.up(key)
        assert.deepEqual(await ink(page, 296), [true])
        await page.keyboard.down(key)
        await drag(page, [350, 200], [750, 200])
        await page.keyboard.up(key)
        await drag(page, [350, 220], [350, 340])
        await drag(page, [750, 220], [750, 340])
        assert.deepEqual(await ink(page, 375, 550, 725), [true, true, true])
    })
}

test('changing the modifier before release only detaches the end being placed', async t => {
    const page = await diagram(t)
    await page.mouse.move(350, 200)
    await page.mouse.down()
    await page.mouse.move(750, 200)
    await page.keyboard.down('Control')
    assert.deepEqual(await ink(page, 375, 725), [false, true])
    await page.mouse.up()
    await page.keyboard.up('Control')
    await drag(page, [350, 220], [400, 220])
    assert.deepEqual(await ink(page, 430, 725), [false, true])
})

test('endpoint edits respond to modifier changes without another pointer move and undo restores the binding', async t => {
    const page = await diagram(t)
    await drag(page, [350, 200], [750, 200])
    await page.keyboard.down('Meta')
    await page.mouse.move(694, 200)
    await page.mouse.down()
    await page.mouse.move(750, 200)
    assert.deepEqual(await ink(page, 375, 725), [false, true])
    await page.keyboard.up('Meta')
    assert.deepEqual(await ink(page, 725), [false])
    await page.keyboard.down('Meta')
    await page.mouse.up()
    await page.keyboard.up('Meta')
    assert.deepEqual(await ink(page, 725), [true])
    await page.keyboard.press('Control+z')
    await drag(page, [750, 220], [850, 220])
    assert.deepEqual(await ink(page, 770), [true])
})
