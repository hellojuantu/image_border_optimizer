const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, boardPanel} = require('../test-support/editor.cjs')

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

for (const {platform, direction, toEdge, focus} of cartesian({
    platform: ['MacIntel', 'Win32'],
    direction: ['front', 'back'],
    toEdge: [true, false],
    focus: ['canvas', 'menu'],
})) {
    test(`layer keyboard actions move toward the ${direction} [${platform}, toEdge=${toEdge}, ${focus}]`, async t => {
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
        const menu = page.getByRole('menu', {name: 'Layer actions'})
        if (focus === 'menu') {
            await page.keyboard.press('Shift+F10')
            await menu.waitFor()
        }

        const front = direction === 'front'
        const mac = platform === 'MacIntel'
        const keys = [mac ? 'Meta' : 'Control']
        if (toEdge) {
            keys.push(mac ? 'Alt' : 'Shift')
        }

        keys.push(front ? 'BracketRight' : 'BracketLeft')
        await page.keyboard.press(keys.join('+'))
        assert.equal(await menu.count(), 0)
        const expected = original.slice()
        const [diamond] = expected.splice(2, 1)
        const distance = toEdge ? 2 : 1
        expected.splice(front ? 2 - distance : 2 + distance, 0, diamond)
        assert.deepEqual(await order(), expected)
        await page.keyboard.press('Control+z')
        assert.deepEqual(await order(), original)
    })
}

for (const {direction, toEdge, entry} of cartesian({
    entry: ['button', 'menuitem'],
    direction: [
        {step: 'Bring forward', edge: 'Bring to front', once: [2, 3, 1, 6, 4, 5, 7], all: [2, 3, 6, 1, 4, 5, 7]},
        {step: 'Send backward', edge: 'Send to back', once: [1, 4, 5, 2, 3, 7, 6], all: [1, 4, 5, 7, 2, 3, 6]},
    ],
    toEdge: [true, false],
})) {
    const action = toEdge ? direction.edge : direction.step
    test(`${action} moves disjoint siblings inside their parent and preserves subgroup order [${entry}]`, async t => {
        const page = await editor(t)
        const rows = page.locator('.canvas-objects button')
        for (let i = 8; i >= 0; i--) {
            const x = 260 + 80 * i
            await page.keyboard.press('r')
            await drag(page, [x, 180], [x + 50, 240])
        }

        for (const index of [2, 4]) {
            await rows.nth(index).press('Space')
            await rows.nth(index + 1).press('Shift+Space')
            await page.keyboard.press('Control+g')
        }

        await drag(page, [330, 150], [890, 280])
        await page.keyboard.press('Control+g')
        await page.mouse.dblclick(420, 210)
        await rows.nth(6).press('Shift+Space')
        assert.equal(await page.locator('.canvas-objects button[aria-pressed=true]').count(), 3)
        const before = (await boardPanel(page)).layers
        assert.deepEqual(before.map(layer => layer.groupIds.length), [0, 1, 2, 2, 2, 2, 1, 1, 0])
        if (entry === 'menuitem') {
            await page.mouse.click(420, 210, {button: 'right'})
        }

        await page.getByRole(entry, {name: action, exact: true}).click()
        const order = toEdge ? direction.all : direction.once
        const after = [0, ...order, 8].map(index => before[index])
        assert.deepEqual((await boardPanel(page)).layers, after)
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, before)
        await page.keyboard.press('Control+Shift+z')
        assert.deepEqual((await boardPanel(page)).layers, after)
    })
}

for (const {demo, action} of cartesian({
    demo: [
        {slug: 'carbon-12', text: 'Net charge'},
        {slug: 'morning-trains', text: '11 am'},
    ],
    action: ['Bring forward', 'Send backward'],
})) {
    test(`${action} on ${demo.text} preserves interleaved groups in ${demo.slug}`, async t => {
        const page = await editor(t)
        await page.goto('https://editor.test/?demo=' + demo.slug)
        await page.locator('.canvas-objects button').filter({hasText: demo.text}).press('Space')
        const before = (await boardPanel(page)).layers
        const index = before.findIndex(layer => layer.text === demo.text)
        const target = index + (action === 'Bring forward' ? -1 : 1)
        assert.deepEqual(before[target].groupIds, [])
        await page.getByRole('button', {name: action, exact: true}).click()
        const expected = before.slice()
        expected.splice(target, 0, ...expected.splice(index, 1))
        assert.deepEqual((await boardPanel(page)).layers, expected)
        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, before)
    })
}

for (const {direction, paint, tool, entry} of cartesian({
    tool: ['r', 'o', 'd'],
    entry: ['button', 'menuitem', 'shortcut'],
    direction: ['Bring to front', 'Bring forward'],
    paint: ['Rose', 'Clear'],
})) {
    test(`a selected arrow crosses the ${paint} target without moving its bindings on ${direction} [${tool}, ${entry}]`, async t => {
        const page = await editor(t, null, {platform: 'Win32'})
        await page.keyboard.press('r')
        await drag(page, [260, 160], [500, 320])
        await page.keyboard.press(tool)
        await page.getByRole('button', {name: 'Fill ' + paint, exact: true}).click()
        await drag(page, [630, 160], [850, 320])
        await page.keyboard.press('a')
        await drag(page, [840, 240], [505, 240])
        async function reorder(name) {
            if (entry === 'shortcut') {
                const keys = {
                    'Send to back': 'Control+Shift+BracketLeft',
                    'Bring forward': 'Control+BracketRight',
                    'Bring to front': 'Control+Shift+BracketRight',
                }

                await page.keyboard.press(keys[name])
                return
            }

            if (entry === 'menuitem') {
                await page.mouse.click(560, 240, {button: 'right'})
            }

            await page.getByRole(entry, {name, exact: true}).click()
        }

        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        const [arrow, target, left] = (await boardPanel(page)).layers
        assert.equal(arrow.fromBinding.nodeId, target.nodeId)
        assert.equal(arrow.toBinding.nodeId, left.nodeId)
        const visible = [30, 30, 30, 255]
        const behind = paint === 'Rose' ? [255, 201, 201, 255] : visible
        const check = async (order, pixel) => {
            assert.deepEqual((await boardPanel(page)).layers, order)
            const colors = await page.locator('#id-canvas').evaluate(async canvas => {
                await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
                const context = canvas.getContext('2d')
                return [560, 760].map(x => [...context.getImageData(x, 240, 1, 1).data])
            })

            assert.deepEqual(colors, [visible, pixel])
        }

        await reorder('Send to back')
        await check([target, left, arrow], behind)
        await reorder('Bring forward')
        assert.deepEqual(await selected.allInnerTexts(), ['Arrow'])
        await check([target, arrow, left], behind)
        await reorder(direction)
        assert.deepEqual(await selected.allInnerTexts(), ['Arrow'])
        await check([arrow, target, left], visible)
        await page.keyboard.press('Control+z')
        await check([target, arrow, left], behind)
        await page.keyboard.press('Control+Shift+z')
        await check([arrow, target, left], visible)
    })
}
