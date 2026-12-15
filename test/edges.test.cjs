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

for (const {left, right} of cartesian({
    left: [1030, 1180],
    right: [1420, 1360],
})) {
    test(`a rectangle crossing the inspector edge renders and can be selected below it [${left}, ${right}]`, async t => {
        const page = await editor(t)
        await page.setViewportSize({width: 1470, height: 830})
        await page.getByTitle('Rectangle', {exact: true}).click()
        await page.mouse.move(left, 480)
        await page.mouse.down()
        await page.mouse.move(right, 727, {steps: 5})
        await page.mouse.up()
        await page.getByTitle('Select', {exact: true}).click()

        const pixels = await page.locator('#id-canvas').evaluate(async (canvas, {left, right}) => {
            await new Promise(requestAnimationFrame)
            const context = canvas.getContext('2d')
            return [left, 1202, 1300, right - 1].map(x => Array.from(context.getImageData(x, 480, 1, 1).data))
        }, {left, right})

        for (const pixel of pixels) {
            assert.deepEqual(pixel, [30, 30, 30, 255])
        }

        await page.mouse.click(right - 1, 650)
        assert.deepEqual(await page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts(), ['Rectangle'])
    })
}

for (const {width, heights} of cartesian({
    width: [701, 1024, 1470],
    heights: [[450, 499, 500], [500, 499, 450]],
})) {
    test(`zoom and history share the left gutter opposite the inspector [${width} × ${heights.join('→')}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        const steps = [[1470, 830], ...heights.map(height => [width, height]), [1024, 660]]
        for (const [stepWidth, height] of steps) {
            await page.setViewportSize({width: stepWidth, height})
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
}

const breakpoints = [701, 720, 721, 760, 761, 880, 881, 930, 931, 1040, 1041, 1440]
for (const {tool, widths} of cartesian({
    tool: ['select', 'eraser'],
    widths: [breakpoints, [...breakpoints].reverse()],
})) {
    test(`header actions and drawing tools share a center line on both sides of breakpoints [${tool}, ${widths[0]}→${widths.at(-1)}]`, async t => {
        const page = await editor(t)
        for (const width of widths) {
            await page.setViewportSize({width, height: 760})
            const [menu, tools, commands, button] = await Promise.all(
                ['.menu-trigger', '.tools', '.commands', `.tools [data-icon=${tool}]`].map(selector => page.locator(selector).boundingBox())
            )

            const middle = box => box.y + box.height / 2
            assert.equal(menu.height, button.height)
            assert.equal(commands.height, button.height)
            assert.ok(menu.x + menu.width < tools.x)
            assert.equal(middle(button), middle(tools), tool)
            assert.equal(middle(menu), middle(tools), String(width))
            assert.equal(middle(commands), middle(tools), String(width))
            assert.ok(Math.abs(tools.x + tools.width / 2 - width / 2) < 1, String(width))
            assert.ok(tools.x + tools.width + 10 <= commands.x, String(width))
        }
    })
}
