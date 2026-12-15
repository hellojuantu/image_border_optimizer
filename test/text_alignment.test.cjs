const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {readFile} = require('node:fs/promises')
const {editor, drag, setZoom} = require('../test-support/editor.cjs')
const {inkBounds} = require('../test-support/ink_bounds.cjs')

const align = (page, position) => page.getByRole('button', {name: 'Align text ' + position, exact: true})

async function saved(page) {
    const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    const bytes = await readFile(await file.path())
    return {file, layers: JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32BE(0))).layers}
}

for (const {horizontal, initial} of cartesian({
    horizontal: ['right', 'center'],
    initial: ['M', 'i'],
})) {
    test(`free text aligns short lines, keeps its caret and survives a board round trip [${horizontal}, ${initial}]`, async t => {
        const page = await editor(t)
        await page.mouse.dblclick(380, 200)
        const input = page.locator('#id-text')
        await input.fill(`Longer line\n${initial}`)
        await input.press('End')
        assert.ok(await align(page, 'bottom').isHidden())
        await align(page, horizontal).click()
        assert.ok(await input.evaluate(el => document.activeElement === el))
        await page.keyboard.type('M')
        const box = await input.boundingBox()
        const clip = {x: 373, y: Math.round(box.y + box.height / 2), width: 153, height: Math.ceil(box.height / 2)}
        const editing = await inkBounds(page, clip)
        assert.ok(editing[2] > editing[0], String(editing))
        if (horizontal === 'right') {
            assert.ok(editing[0] > 54, String(editing))
        } else {
            const center = clip.x + (editing[0] + editing[2]) / 2
            assert.ok(Math.abs(center - (box.x + box.width / 2)) <= 3, String(editing))
        }

        await page.mouse.click(690, 390)
        const drawn = await inkBounds(page, clip)
        assert.ok(drawn.every((value, i) => Math.abs(value - editing[i]) <= 2))
        const {file, layers} = await saved(page)
        assert.equal(layers[0].textAlign, horizontal)
        assert.equal(layers[0].text, `Longer line\n${initial}M`)
        const restored = await editor(t)
        await restored.locator('#board-upload').setInputFiles(await file.path())
        await restored.locator('.canvas-objects button').press('Space')
        assert.equal(await align(restored, horizontal).getAttribute('aria-pressed'), 'true')
    })
}

for (const {horizontal, vertical} of cartesian({
    horizontal: ['right', 'left'],
    vertical: ['bottom', 'top'],
})) {
    test(`bound text uses its interior edges and rotates about the container while editing [${horizontal}, ${vertical}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [380, 200], [600, 360])
        await page.keyboard.press('Enter')
        const input = page.locator('#id-text')
        await input.fill('End')
        await align(page, horizontal).click()
        await align(page, vertical).click()
        const bounds = await inkBounds(page, {x: 385, y: 205, width: 210, height: 150})
        const right = horizontal === 'right'
        const bottom = vertical === 'bottom'
        assert.ok(right ? bounds[0] > 150 : bounds[0] < 30, String(bounds))
        assert.ok(bottom ? bounds[1] > 115 : bounds[1] < 30, String(bounds))
        await input.press('Escape')
        await drag(page, [490, 176], [594, 280])
        await page.keyboard.press('Enter')
        await input.press('End')
        const clip = {x: 415, y: 175, width: 150, height: 210}
        const editing = await inkBounds(page, clip)
        assert.ok(bottom ? editing[0] < 30 : editing[0] > 115, String(editing))
        assert.ok(right ? editing[1] > 145 : editing[1] < 30, String(editing))
        assert.ok(editing[2] > editing[0], String(editing))
        await page.mouse.click(720, 390)
        const drawn = await inkBounds(page, clip)
        assert.ok(drawn.every((value, i) => Math.abs(value - editing[i]) <= 2), JSON.stringify({editing, drawn}))
        await page.reload()
        await page.locator('.canvas-objects button').press('Space')
        assert.equal(await align(page, vertical).getAttribute('aria-pressed'), 'true')
        assert.equal(await align(page, horizontal).getAttribute('aria-pressed'), 'true')
    })
}

for (const {horizontal, vertical} of cartesian({
    horizontal: ['right', 'left'],
    vertical: ['top', 'bottom'],
})) {
    test(`mixed selection aligns ${horizontal} and ${vertical} without moving shapes or aligning free text vertically`, async t => {
        const page = await editor(t)
        await setZoom(page, 125)
        await page.mouse.dblclick(380, 200)
        const input = page.locator('#id-text')
        await input.fill('Text')
        await input.press('Escape')
        await page.keyboard.press('o')
        await drag(page, [430, 310], [620, 450])
        await page.keyboard.press('Enter')
        await input.fill('Label')
        await input.press('Escape')
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        assert.equal(await align(page, 'left').getAttribute('aria-pressed'), 'false')
        assert.equal(await align(page, 'center').getAttribute('aria-pressed'), 'false')
        await align(page, horizontal).click()
        await align(page, vertical).click()
        const {layers} = await saved(page)
        assert.equal(layers[0].label.textAlign, horizontal)
        assert.equal(layers[0].label.verticalAlign, vertical)
        assert.equal(layers[1].textAlign, horizontal)
        assert.equal(layers[1].verticalAlign, undefined)
        await page.keyboard.press('Control+z')
        const restored = (await saved(page)).layers
        assert.notEqual(restored[0].label.verticalAlign, vertical)
        assert.equal(restored[1].textAlign, horizontal)
        assert.deepEqual(restored.map(({x, y}) => [x, y]), layers.map(({x, y}) => [x, y]))
    })
}

for (const {color, finish} of cartesian({
    color: ['Red', 'Green'],
    finish: ['Escape', 'Control+Enter'],
})) {
    test(`opening and closing an unchanged example label preserves undo and redo [${color}, ${finish}]`, async t => {
        const page = await editor(t)
        await page.goto('https://editor.test/?demo=release')
        await page.getByRole('button', {name: color, exact: true}).click()
        await page.locator('#id-canvas').focus()
        await page.keyboard.press('Enter')
        await page.locator('#id-text').press(finish)
        await page.keyboard.press('Control+z')
        const {layers} = await saved(page)
        assert.equal(layers.find(shape => shape.nodeId === 'prototype').color, '#245dd1')
        assert.ok(await page.getByRole('button', {name: 'Redo'}).isEnabled())
    })
}
