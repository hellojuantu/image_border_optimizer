const {test} = require('node:test')
const assert = require('node:assert/strict')
const {setZoom, zoomPercent, openTransform, editor, drag} = require('../test-support/editor.cjs')

const menu = page => page.locator('[data-zoom-menu]')
const options = page => page.locator('#zoom-options')

test('zoom menu shows only commands and returns focus without adding a history entry', async t => {
    const page = await editor(t)
    assert.equal(await menu(page).innerText(), '100%')
    await menu(page).press('ArrowDown')
    assert.ok(await page.getByRole('button', {name: 'Zoom to selection'}).isDisabled())
    await page.getByTitle('Zoom in').click()
    assert.ok(await options(page).isHidden())
    assert.equal(await menu(page).innerText(), '125%')
    assert.equal(await options(page).locator('input').count(), 0)
    assert.deepEqual(await options(page).locator('button').evaluateAll(buttons => buttons.map(button => button.title)),
        ['Zoom in', 'Zoom out', 'Zoom to fit', 'Zoom to selection', 'Reset zoom'])

    await menu(page).press('ArrowDown')
    await page.keyboard.press('End')
    assert.equal(await page.locator(':focus').getAttribute('aria-keyshortcuts'), 'Shift+0')
    await page.keyboard.press('Escape')
    assert.equal(await menu(page).getAttribute('aria-expanded'), 'false')
    assert.ok(await page.locator('[data-zoom-menu]:focus').isVisible())
    await page.keyboard.press('Shift+0')
    assert.equal(await menu(page).innerText(), '100%')
    assert.ok(await page.getByTitle('Undo').isDisabled())
})

test('zoom to selection centers the selection, respects input focus and leaves edits intact', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [330, 210], [490, 300])
    await menu(page).press('ArrowUp')
    await page.getByRole('button', {name: 'Zoom to selection'}).click()
    const enlarged = await zoomPercent(page)
    assert.ok(Number(enlarged) > 100)
    const center = await page.locator('.center').boundingBox()
    await page.keyboard.press('Escape')
    await page.mouse.click(center.x + center.width / 2, center.y + center.height / 2)
    assert.equal(await page.getByLabel('Shape width').inputValue(), '160')
    await page.keyboard.press('Shift+1')
    assert.equal(await zoomPercent(page), '100')
    await page.keyboard.press('Shift+2')
    assert.equal(await zoomPercent(page), enlarged)
    await openTransform(page)
    await page.getByLabel('Shape width').dispatchEvent('keydown', {key: ')', code: 'Digit0', shiftKey: true, bubbles: true})
    assert.equal(await zoomPercent(page), enlarged)
    await page.getByTitle('Undo').click()
    assert.equal(await page.locator('.layer-label').count(), 0)
})

test('the zoom menu closes on outside clicks and switches to inline controls on phones', async t => {
    const page = await editor(t)
    await menu(page).click()
    await page.mouse.click(420, 160)
    assert.ok(await options(page).isHidden())
    await menu(page).click()
    await page.setViewportSize({width: 390, height: 844})
    await page.getByTitle('Zoom in').waitFor()
    assert.ok(await menu(page).isHidden())
    await page.getByTitle('Zoom in').click()
    await page.setViewportSize({width: 701, height: 600})
    await menu(page).waitFor()
    assert.equal(await menu(page).innerText(), '125%')
    await options(page).waitFor({state: 'hidden'})
})

test('buttons and wheel can zoom back out of the minimum scale', async t => {
    const page = await editor(t)
    await setZoom(page, 1)
    for (const [name, expected] of [['Zoom in', '2%'], ['Zoom out', '1%'], ['Zoom out', '1%']]) {
        await menu(page).click()
        await page.getByTitle(name).click()
        assert.equal(await menu(page).innerText(), expected)
    }

    const canvas = page.locator('#id-canvas')
    await canvas.dispatchEvent('wheel', {ctrlKey: true, deltaY: -100, clientX: 540, clientY: 310})
    assert.equal(await menu(page).innerText(), '2%')
    await canvas.dispatchEvent('wheel', {ctrlKey: true, deltaY: 10, clientX: 540, clientY: 310})
    assert.equal(await menu(page).innerText(), '1%')
})

for (const [platform, modifier, key] of [['MacIntel', 'Cmd', 'Meta'], ['Win32', 'Ctrl', 'Control']]) {
    test(platform + ' zoom hints match the keyboard commands on the board and inside the menu', async t => {
        const page = await editor(t, platform === 'MacIntel' ? () => Object.defineProperty(navigator, 'platform', {value: 'MacIntel'})
            : () => Object.defineProperty(navigator, 'platform', {value: 'Win32'}))

        await menu(page).click()
        assert.deepEqual(await options(page).locator('kbd').allTextContents(),
            [modifier + '++', modifier + '+-', 'Shift+1', 'Shift+2', 'Shift+0'])

        await page.keyboard.press(key + '+=')
        assert.ok(await options(page).isHidden())
        assert.equal(await menu(page).innerText(), '125%')
        await page.keyboard.press(key + '+-')
        assert.equal(await menu(page).innerText(), '100%')
        await page.keyboard.press(key + '+Shift+=')
        assert.equal(await menu(page).innerText(), '125%')
        await page.keyboard.press('Shift+0')
        assert.equal(await menu(page).innerText(), '100%')
        await page.keyboard.press('?')
        await page.locator('dialog.shortcuts').waitFor()
        await page.keyboard.press(key + '+=')
        assert.equal(await menu(page).innerText(), '100%')
    })
}
