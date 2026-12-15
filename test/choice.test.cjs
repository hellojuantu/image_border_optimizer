const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, command} = require('../test-support/editor.cjs')

const choice = (page, name) => page.getByRole('combobox', {name, exact: true})

for (const {openKey, reopen} of cartesian({
    openKey: ['Space', 'Enter'],
    reopen: [
        {key: 'ArrowDown', preview: '1× resolution'},
        {key: 'ArrowUp', preview: 'Display resolution'},
    ],
})) {
    test(`a settings listbox previews with arrows and commits only on Enter [${openKey}, ${reopen.key}]`, async t => {
        const page = await editor(t)
        await command(page, 'Settings')
        const dialog = page.getByRole('dialog', {name: 'Settings'})
        const mode = choice(page, 'Resolution')
        assert.equal(await dialog.locator('select').count(), 0)
        await mode.press(openKey)
        const options = dialog.getByRole('listbox')
        assert.ok(await options.isVisible())
        assert.equal(await options.getByRole('option', {selected: true}).innerText(), 'Display resolution')
        await page.keyboard.press('End')
        assert.equal(await mode.getAttribute('aria-activedescendant'), await options.getByText('1× resolution').getAttribute('id'))
        await page.keyboard.press('Escape')
        assert.equal(await mode.getAttribute('aria-expanded'), 'false')
        assert.equal(await mode.getAttribute('value'), 'true')
        assert.ok(await dialog.isVisible())
        await mode.press(reopen.key)
        assert.equal(await mode.getAttribute('aria-activedescendant'), await options.getByText(reopen.preview).getAttribute('id'))
        await page.keyboard.press('Home')
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('Enter')
        assert.equal(await mode.getAttribute('value'), 'false')
        assert.equal(await page.evaluate(() => localStorage.getItem('HIDPI_CANVAS_ENABLED')), null)
        await mode.click()
        assert.equal(await options.getByRole('option', {selected: true}).innerText(), '1× resolution')
        await page.keyboard.press('Tab')
        assert.equal(await mode.getAttribute('aria-expanded'), 'false')
        assert.ok(await dialog.getByRole('button', {name: 'Cancel'}).evaluate(button => button === document.activeElement))
        await page.keyboard.press('Escape')
        await dialog.waitFor({state: 'detached'})
    })
}

for (const {height, option} of cartesian({
    height: [280, 720],
    option: [
        {name: '1× resolution', value: 'false'},
        {name: 'Display resolution', value: 'true'},
    ],
})) {
    test(`the settings listbox stays visible and accepts ${option.name} at viewport height ${height}`, async t => {
        const page = await editor(t)
        await command(page, 'Settings')
        await page.setViewportSize({width: 760, height})
        const resolution = choice(page, 'Resolution')
        await resolution.click()
        const list = page.getByRole('listbox')
        const bounds = await list.boundingBox()
        assert.ok(bounds.x >= 0 && bounds.y >= 0 && bounds.x + bounds.width <= 760 && bounds.y + bounds.height <= height)
        await list.getByRole('option', {name: option.name}).click()
        assert.ok(await list.isHidden())
        await resolution.click()
        assert.equal(await list.getByRole('option', {selected: true}).innerText(), option.name)
        await page.getByRole('heading', {name: 'Settings'}).click()
        assert.ok(await list.isHidden())
        assert.equal(await resolution.getAttribute('value'), option.value)
    })
}

for (const {shortcut, toggle} of cartesian({
    shortcut: ['r', 'd'],
    toggle: ['Enter', 'Space'],
})) {
    test(`the grid switch updates the board without triggering canvas keyboard commands [${shortcut}, ${toggle}]`, async t => {
        const page = await editor(t)
        await page.getByRole('button', {name: 'Main menu'}).click()
        const grid = page.getByRole('switch', {name: 'Grid'})
        assert.equal(await page.locator('select').count(), 0)
        await grid.focus()
        await page.keyboard.press(shortcut)
        assert.equal(await page.locator('[data-icon=select]').getAttribute('aria-pressed'), 'true')
        await page.keyboard.press(toggle)
        await page.locator('#id-canvas-wrapper.grid').waitFor()
        assert.equal(await grid.getAttribute('aria-checked'), 'true')
        await page.locator('[data-zoom-menu]').focus()
        assert.ok(await page.locator('#file-menu').isHidden())
        await page.getByRole('button', {name: 'Main menu'}).click()
        assert.equal(await grid.getAttribute('aria-checked'), 'true')
        await grid.click()
        await page.locator('#id-canvas-wrapper.grid').waitFor({state: 'detached'})
    })
}
