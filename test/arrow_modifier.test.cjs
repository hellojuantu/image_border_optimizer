const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, boardPanel} = require('../test-support/editor.cjs')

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

for (const {key, direction} of cartesian({
    key: ['Control', 'Meta'],
    direction: ['right', 'left'],
})) {
    test(`${key} hides the hover outline and draws an unbound arrow pointing ${direction} through both boxes`, async t => {
        const page = await diagram(t)
        const rightward = direction === 'right'
        const [from, to] = rightward ? [350, 750] : [750, 350]
        const outline = from - 51
        await page.mouse.move(from, 200)
        assert.deepEqual(await ink(page, outline), [true])
        await page.keyboard.down(key)
        assert.deepEqual(await ink(page, outline), [false])
        await page.keyboard.up(key)
        assert.deepEqual(await ink(page, outline), [true])
        await page.keyboard.down(key)
        await drag(page, [from, 200], [to, 200])
        await page.keyboard.up(key)
        await drag(page, [350, 240], [350, 360])
        await drag(page, [750, 240], [750, 360])
        assert.deepEqual(await ink(page, 375, 550, 725), [true, true, true])
    })
}

test('Shift-click with only a pen pressure change deselects the arrow without detaching it or adding history', async t => {
    const page = await diagram(t)
    await drag(page, [405, 200], [695, 200])
    const {layers} = await boardPanel(page)
    assert.ok(layers[0].fromBinding && layers[0].toBinding)
    const client = await page.context().newCDPSession(page)
    for (const [type, force] of [['mousePressed', 0.1], ['mouseMoved', 0.7], ['mouseReleased', 0]]) {
        await client.send('Input.dispatchMouseEvent', {
            type,
            force,
            pointerType: 'pen',
            x: 550,
            y: 200,
            modifiers: 8, // Shift
            button: 'left',
            buttons: type === 'mouseReleased' ? 0 : 1,
            clickCount: 1,
        })
    }

    assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 0)
    assert.deepEqual((await boardPanel(page)).layers, layers)
    await page.keyboard.press('Control+z')
    assert.deepEqual((await boardPanel(page)).layers, layers.slice(1))
})

test('changing the modifier before release only detaches the end being placed', async t => {
    const page = await diagram(t)
    await page.mouse.move(405, 200)
    await page.mouse.down()
    await page.mouse.move(750, 200)
    await page.keyboard.down('Control')
    assert.deepEqual(await ink(page, 375, 725), [false, true])
    await page.mouse.up()
    await page.keyboard.up('Control')
    await drag(page, [350, 240], [400, 240])
    assert.deepEqual(await ink(page, 430, 725), [false, true])
})

test('endpoint edits respond to modifier changes without another pointer move and undo restores the binding', async t => {
    const page = await diagram(t)
    await drag(page, [405, 200], [695, 200])
    await page.keyboard.down('Meta')
    await page.mouse.move(694, 200)
    await page.mouse.down()
    await page.mouse.move(686, 200)
    assert.deepEqual(await ink(page, 375, 693), [false, false])
    await page.keyboard.up('Meta')
    assert.deepEqual(await ink(page, 693), [true])
    await page.keyboard.down('Meta')
    await page.mouse.up()
    await page.keyboard.up('Meta')
    const [free] = (await boardPanel(page)).layers
    assert.equal(free.toBinding, undefined)
    assert.equal(free.toX, 686)
    await page.keyboard.press('Control+z')
    await drag(page, [750, 240], [850, 240])
    assert.deepEqual(await ink(page, 770), [true])
})
