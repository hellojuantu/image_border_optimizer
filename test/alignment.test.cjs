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

for (const {horizontal, vertical} of cartesian({
    horizontal: [
        {x: 460, distributed: [480, 530], aligned: [700, 750]},
        {x: 350, distributed: [550, 490], aligned: [780, 720]},
    ],
    vertical: [
        {y: 260, distributed: [270, 320], aligned: [290, 340]},
        {y: 160, distributed: [315, 265], aligned: [335, 285]},
    ],
})) {
    test(`align and distribute treat a group as one object without changing member offsets [x=${horizontal.x}, y=${vertical.y}]`, async t => {
        const page = await editor(t)
        await rectangles(page, [[280, 100, 40, 40], [410, 210, 40, 40], [horizontal.x, vertical.y, 70, 30], [760, 480, 60, 80]])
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
        const members = key => horizontal[key].map((x, i) => [x, vertical[key][i]])
        assert.deepEqual(await positions(page), [[280, 100], ...members('distributed'), [760, 480]])
        await page.keyboard.press('Control+z')
        await page.keyboard.press('Control+a')
        await button(page, 'Align right').click()
        await button(page, 'Align vertical centers').click()
        await button(page, 'Ungroup').click()
        assert.deepEqual(await positions(page), [[780, 310], ...members('aligned'), [760, 290]])
    })
}

for (const {width, last} of cartesian({
    width: [80, 40],
    last: [{x: 430, wideX: 395, narrowX: 380}, {x: 479, wideX: 419.5, narrowX: 404.5}],
})) {
    test(`overlapping objects distribute by center when there is no free space [middle width=${width}, last x=${last.x}]`, async t => {
        const page = await editor(t)
        await rectangles(page, [[340, 100, 100, 40], [360, 210, width, 40], [last.x, 300, 100, 40]])
        await button(page, 'Distribute horizontally').click()
        const firstX = width === 80 ? 340 : last.narrowX
        const secondX = width === 80 ? last.wideX : 360
        assert.deepEqual(await positions(page), [[firstX, 100], [secondX, 210], [last.x, 300]])
        await page.keyboard.press('Control+a')
        await button(page, 'Align left').click()
        await button(page, 'Align top').click()
        const left = Math.min(firstX, secondX)
        assert.deepEqual(await positions(page), [[left, 100], [left, 100], [left, 100]])
    })
}

for (const {action, direction} of cartesian({
    action: ['Align left', 'Distribute horizontally'],
    direction: ['right', 'left'],
})) {
    test(`a stationary arrow retains its external bindings after ${action} [${direction}]`, async t => {
        const page = await editor(t)
        await rectangles(page, [[300, 160, 100, 80], [700, 160, 100, 80], [860, 330, 60, 80], [950, 450, 50, 80]])
        await page.keyboard.press('a')
        const [start, end] = direction === 'right' ? [405, 695] : [695, 405]
        await drag(page, [start, 200], [end, 200])
        const rows = page.locator('.canvas-objects button')
        await rows.nth(1).press('Shift+Space')
        await rows.nth(2).press('Shift+Space')
        const [original] = (await boardPanel(page)).layers
        assert.ok(original.fromBinding && original.toBinding)
        await button(page, action).click()
        const [arrow, , middle] = (await boardPanel(page)).layers
        assert.notEqual(middle.x, 860)
        assert.deepEqual(arrow, original)
        await page.reload()
        await rows.nth(4).waitFor()
        await drag(page, [750, 160], [750, 260])
        const [moved] = (await boardPanel(page)).layers
        assert.ok(Math.max(moved.fromY, moved.toY) > 250)
    })
}
