const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {setZoom, zoomPercent, editor, drag} = require('../test-support/editor.cjs')

const menu = page => page.locator('[data-zoom-menu]')
const options = page => page.locator('#zoom-options')

const zoomSteps = [['Zoom in', '125%'], ['Zoom out', '80%']]

for (const {opening: [key, first], step: [command, expected]} of cartesian({
    opening: [['ArrowDown', 'Zoom in'], ['ArrowUp', 'Reset zoom']],
    step: zoomSteps,
})) {
    test(`zoom menu shows only commands and returns focus without adding a history entry [${key}, ${command}]`, async t => {
        const page = await editor(t)
        assert.equal(await menu(page).innerText(), '100%')
        await menu(page).press(key)
        assert.equal(await options(page).locator(':focus').getAttribute('title'), first)
        assert.ok(await page.getByRole('button', {name: 'Zoom to selection'}).isDisabled())
        await page.getByTitle(command).click()
        assert.ok(await options(page).isHidden())
        assert.equal(await menu(page).innerText(), expected)
        assert.equal(await options(page).locator('input').count(), 0)
        assert.deepEqual(await options(page).locator('button').evaluateAll(buttons => buttons.map(button => button.title)),
            ['Zoom in', 'Zoom out', 'Zoom to fit', 'Zoom to selection', 'Reset zoom'])

        await menu(page).press(key)
        await page.keyboard.press('End')
        assert.equal(await page.locator(':focus').getAttribute('aria-keyshortcuts'), 'Shift+0')
        await page.keyboard.press('Escape')
        assert.equal(await menu(page).getAttribute('aria-expanded'), 'false')
        assert.ok(await page.locator('[data-zoom-menu]:focus').isVisible())
        await page.keyboard.press('Shift+0')
        assert.equal(await menu(page).innerText(), '100%')
        assert.ok(await page.getByTitle('Undo').isDisabled())
    })
}

for (const {width, height} of cartesian({
    width: [160, 420],
    height: [90, 270],
})) {
    test(`zoom to selection centers the selection, respects input focus and leaves edits intact [${width}×${height}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await drag(page, [330, 210], [330 + width, 210 + height])
        await menu(page).press('ArrowUp')
        await page.getByRole('button', {name: 'Zoom to selection'}).click()
        const enlarged = await zoomPercent(page)
        assert.ok(Number(enlarged) > 100)
        const center = await page.locator('.center').boundingBox()
        await page.keyboard.press('Escape')
        await page.mouse.click(center.x + center.width / 2, center.y + center.height / 2)
        assert.equal(await page.locator('.canvas-objects button').getAttribute('aria-pressed'), 'true')
        await page.keyboard.press('Shift+1')
        assert.equal(await zoomPercent(page), '100')
        await page.keyboard.press('Shift+2')
        assert.equal(await zoomPercent(page), enlarged)
        await page.getByLabel('Stroke color').click()
        await page.getByLabel('Hex color').press('Shift+0')
        await page.keyboard.press('Escape')
        assert.equal(await zoomPercent(page), enlarged)
        await page.getByTitle('Undo').click()
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
    })
}

for (const {width, step: [command, expected]} of cartesian({
    width: [390, 700],
    step: zoomSteps,
})) {
    test(`the zoom menu closes on outside clicks and switches to inline controls on phones [${width}px, ${command}]`, async t => {
        const page = await editor(t)
        await menu(page).click()
        await page.mouse.click(420, 160)
        assert.ok(await options(page).isHidden())
        await menu(page).click()
        await page.setViewportSize({width, height: 844})
        await page.getByTitle(command).waitFor()
        assert.ok(await menu(page).isHidden())
        await page.getByTitle(command).click()
        await page.setViewportSize({width: 701, height: 600})
        await menu(page).waitFor()
        assert.equal(await menu(page).innerText(), expected)
        await options(page).waitFor({state: 'hidden'})
    })
}

for (const {modifier, deltaY} of cartesian({
    modifier: ['ctrlKey', 'metaKey'],
    deltaY: [-100, -1],
})) {
    test(`buttons and wheel can zoom back out of the minimum scale [${modifier}, deltaY=${deltaY}]`, async t => {
        const page = await editor(t)
        await setZoom(page, 1)
        for (const [name, expected] of [['Zoom in', '2%'], ['Zoom out', '1%'], ['Zoom out', '1%']]) {
            await menu(page).click()
            await page.getByTitle(name).click()
            assert.equal(await menu(page).innerText(), expected)
        }

        const canvas = page.locator('#id-canvas')
        await canvas.dispatchEvent('wheel', {[modifier]: true, deltaY, clientX: 540, clientY: 310})
        assert.equal(await menu(page).innerText(), '2%')
        await canvas.dispatchEvent('wheel', {[modifier]: true, deltaY: 10, clientX: 540, clientY: 310})
        assert.equal(await menu(page).innerText(), '1%')
    })
}

for (const {system, zoom} of cartesian({
    system: [
        {platform: 'MacIntel', modifier: 'Cmd', key: 'Meta'},
        {platform: 'Win32', modifier: 'Ctrl', key: 'Control'},
    ],
    zoom: [
        {command: '=', reverse: '-', expected: '125%'},
        {command: '-', reverse: '=', expected: '80%'},
    ],
})) {
    const {platform, modifier, key} = system
    test(`${platform} zoom hints match ${key}+${zoom.command} in the menu and its reverse on the board`, async t => {
        const page = await editor(t, null, {platform})
        await menu(page).click()
        assert.deepEqual(await options(page).locator('kbd').allTextContents(),
            [modifier + '++', modifier + '+-', 'Shift+1', 'Shift+2', 'Shift+0'])

        await page.keyboard.press(key + '+' + zoom.command)
        assert.ok(await options(page).isHidden())
        assert.equal(await menu(page).innerText(), zoom.expected)
        await page.keyboard.press(key + '+' + zoom.reverse)
        assert.equal(await menu(page).innerText(), '100%')
        await page.keyboard.press(key + '+Shift+=')
        assert.equal(await menu(page).innerText(), '125%')
        await page.keyboard.press('Shift+0')
        assert.equal(await menu(page).innerText(), '100%')
        await page.keyboard.press('?')
        await page.locator('dialog.shortcuts').waitFor()
        await page.keyboard.press(key + '+' + zoom.command)
        assert.equal(await menu(page).innerText(), '100%')
    })
}
