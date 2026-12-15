const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor} = require('../test-support/editor.cjs')

for (const {width, height} of cartesian({
    width: [701, 1470],
    height: [450, 830],
})) {
    test(`empty space around floating controls remains drawable at ${width} × ${height}`, async t => {
        const page = await editor(t)
        await page.setViewportSize({width, height})
        await page.waitForFunction(() => {
            const canvas = document.getElementById('id-canvas')
            return canvas.clientWidth === innerWidth && canvas.clientHeight === innerHeight
        })

        const blocked = await page.evaluate(() => {
            const menu = document.querySelector('.menu-trigger').getBoundingClientRect()
            const points = [[menu.right + 6, menu.y + menu.height / 2], [40, innerHeight - 95], [innerWidth - 40, innerHeight - 95], [innerWidth - 240, innerHeight - 15]]
            return points.filter(([x, y]) => document.elementFromPoint(x, y)?.id !== 'id-canvas')
        })

        assert.deepEqual(blocked, [])
    })
}

test('a rectangle crossing the inspector edge renders and can be selected below it', async t => {
    const page = await editor(t)
    await page.setViewportSize({width: 1470, height: 830})
    await page.getByTitle('Rectangle', {exact: true}).click()
    await page.mouse.move(1030, 480)
    await page.mouse.down()
    await page.mouse.move(1420, 727, {steps: 5})
    await page.mouse.up()
    await page.getByTitle('Select', {exact: true}).click()

    const pixels = await page.locator('#id-canvas').evaluate(async canvas => {
        await new Promise(requestAnimationFrame)
        const context = canvas.getContext('2d')
        return [1030, 1202, 1300, 1419].map(x => Array.from(context.getImageData(x, 480, 1, 1).data))
    })

    for (const pixel of pixels) {
        assert.deepEqual(pixel, [30, 30, 30, 255])
    }

    await page.mouse.click(1419, 650)
    assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), ['Rectangle'])
})

test('zoom and history share the left gutter opposite the inspector', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    for (const [width, height] of [[1470, 830], [701, 450], [701, 499], [701, 500], [1024, 660]]) {
        await page.setViewportSize({width, height})
        const [menu, zoom, history, panel, trigger, minimap] = await Promise.all(
            ['.menu-trigger', '.canvas-zoom', '.history', '.attr-container', '[data-zoom-menu]', '[data-minimap]'].map(selector => page.locator(selector).boundingBox())
        )

        assert.equal(zoom.x, menu.x)
        assert.equal(zoom.y, history.y)
        assert.ok(trigger)
        if (height < 500) {
            assert.equal(minimap, null)
        } else {
            assert.equal(trigger.y + trigger.height / 2, minimap.y + minimap.height / 2)
            assert.ok(minimap.x >= trigger.x + trigger.width)
            assert.ok(minimap.x + minimap.width < history.x)
        }

        assert.ok(panel.y + panel.height < zoom.y)
        assert.ok(history.x > zoom.x + zoom.width)
    }
})

test('header actions and drawing tools share a center line on both sides of breakpoints', async t => {
    const page = await editor(t)
    for (const width of [701, 720, 721, 760, 761, 880, 881, 930, 931, 1040, 1041, 1440]) {
        await page.setViewportSize({width, height: 760})
        const [menu, tools, commands, select] = await Promise.all(
            ['.menu-trigger', '.tools', '.commands', '.tools [data-icon=select]'].map(selector => page.locator(selector).boundingBox())
        )

        const middle = box => box.y + box.height / 2
        assert.equal(menu.height, select.height)
        assert.equal(commands.height, select.height)
        assert.ok(menu.x + menu.width < tools.x)
        assert.equal(middle(menu), middle(tools), String(width))
        assert.equal(middle(commands), middle(tools), String(width))
        assert.ok(Math.abs(tools.x + tools.width / 2 - width / 2) < 1, String(width))
        assert.ok(tools.x + tools.width + 10 <= commands.x, String(width))
    }
})
