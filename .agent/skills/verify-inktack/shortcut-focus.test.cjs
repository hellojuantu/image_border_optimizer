const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag, boardPanel} = require('../../../test-support/editor.cjs')
const {cartesian} = require('../../../test-support/cartesian.cjs')

const help = page => page.getByRole('dialog', {name: 'Keyboard shortcuts'})

for (const {layer, focus} of cartesian({
    layer: [
        {key: 'r', name: 'Rectangle'},
        {key: 'd', name: 'Diamond'},
    ],
    focus: ['initial', 'End'],
})) {
    test(`the ContextMenu key opens canvas and layer actions and Escape returns focus to each trigger [${layer.name}, ${focus}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        await canvas.press('ContextMenu')
        const blank = page.getByRole('menu', {name: 'Canvas actions'})
        assert.ok(await blank.getByRole('menuitem', {name: 'Select all'}).isDisabled())
        if (focus === 'End') {
            await page.keyboard.press('End')
            await blank.getByRole('menuitem', {name: 'Show grid'}).and(page.locator(':focus')).waitFor()
        }

        await page.keyboard.press('Escape')
        await blank.waitFor({state: 'hidden'})
        await canvas.and(page.locator(':focus')).waitFor()

        await page.keyboard.press(layer.key)
        await drag(page, [340, 180], [480, 260])
        await page.keyboard.press('Escape')
        const row = page.getByRole('group', {name: 'Canvas objects'}).getByRole('button', {name: layer.name, exact: true})
        await row.press('ContextMenu')
        const menu = page.getByRole('menu', {name: 'Layer actions'})
        await menu.getByRole('menuitem', {name: 'Duplicate'}).and(page.locator(':focus')).waitFor()
        if (focus === 'End') {
            await page.keyboard.press('End')
            await menu.getByRole('menuitem', {name: 'Delete'}).and(page.locator(':focus')).waitFor()
        }

        await page.keyboard.press('Escape')
        await menu.waitFor({state: 'hidden'})
        await row.and(page.locator(':focus')).waitFor()
        assert.equal(await row.getAttribute('aria-pressed'), 'true')
    })
}

for (const {entry, prefix} of cartesian({
    entry: ['Enter', 'double-click'],
    prefix: ['Ready', ''],
})) {
    test(`a question mark typed into a rectangle label is saved without opening help [${entry}, "${prefix}"]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [340, 180], [480, 260])
        if (entry === 'Enter') {
            await page.keyboard.press('Enter')
        } else {
            await page.mouse.dblclick(410, 220)
        }

        await page.keyboard.type(prefix)
        await page.keyboard.press('Shift+Slash')
        assert.ok(await help(page).isHidden())
        assert.equal(await page.locator('#id-text').innerText(), prefix + '?')
        await page.keyboard.press('Escape')
        const {layers} = await boardPanel(page)
        assert.equal(layers.length, 1)
        assert.equal(layers[0].label.text, prefix + '?')
    })
}

for (const {gesture, shortcut} of cartesian({
    gesture: ['pen stroke', 'Space drag'],
    shortcut: [
        {key: 'Shift+Slash', target: help},
        {key: 'Control+f', target: page => page.getByRole('searchbox')},
    ],
})) {
    test(`${shortcut.key} opens its panel only after releasing a ${gesture}`, async t => {
        const page = await editor(t)
        const panel = shortcut.target(page)
        const pan = gesture === 'Space drag'
        const {x, y} = await page.locator('#id-canvas').boundingBox()
        if (pan) {
            await page.keyboard.down('Space')
        } else {
            await page.keyboard.press('p')
        }

        await page.mouse.move(x + 340, y + 180)
        await page.mouse.down()
        await page.mouse.move(x + 400, y + 220, {steps: 4})
        await page.keyboard.press(shortcut.key)
        assert.ok(await panel.isHidden())
        await page.mouse.move(x + 460, y + 260, {steps: 4})
        await page.mouse.up()
        if (pan) {
            await page.keyboard.up('Space')
        }

        await page.keyboard.press(shortcut.key)
        await panel.waitFor()
        await page.keyboard.press('Escape')
        if (pan) {
            await page.keyboard.press('r')
            await drag(page, [460, 260], [560, 340])
        }

        const {layers} = await boardPanel(page)
        assert.equal(layers.length, 1)
        const layer = layers[0]
        assert.deepEqual([layer.type, layer.x, layer.y], [pan ? 'rect' : 'pen', 340, 180])
        if (!pan) {
            assert.deepEqual([layer.w, layer.h], [120, 80])
        }
    })
}
