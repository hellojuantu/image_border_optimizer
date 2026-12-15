const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, command} = require('../test-support/editor.cjs')

for (const {tool, reopen} of cartesian({
    tool: [{key: 'r', name: 'Rectangle'}, {key: 'p', name: 'Pen'}],
    reopen: ['Enter', 'ArrowDown'],
})) {
    test(`the file popup supports arrows, Tab and Escape without changing the tool [${tool.name}, ${reopen}]`, async t => {
        const page = await editor(t)
        const trigger = page.getByRole('button', {name: 'Main menu'})
        const menu = page.locator('#file-menu')
        const focused = () => page.evaluate(() => document.activeElement.getAttribute('aria-label'))
        await page.keyboard.press(tool.key)
        assert.ok(await menu.isHidden())
        await trigger.press('ArrowUp')
        assert.equal(await trigger.getAttribute('aria-expanded'), 'true')
        assert.equal(await focused(), 'GitHub')
        await page.keyboard.press('ArrowDown')
        assert.equal(await focused(), 'Paste image')
        await page.keyboard.press('Tab')
        assert.ok(await menu.locator('[data-open-board]').evaluate(button => button === document.activeElement))
        await page.keyboard.press('End')
        assert.equal(await focused(), 'GitHub')
        await page.keyboard.press('ArrowUp')
        assert.ok(await menu.getByTitle('Clear').isHidden())
        assert.equal(await focused(), 'Settings')
        await page.keyboard.press('Escape')
        assert.equal(await focused(), 'Main menu')
        assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
        assert.equal(await page.getByTitle(tool.name, {exact: true}).getAttribute('aria-pressed'), 'true')
        await page.keyboard.press(reopen)
        assert.equal(await focused(), 'Paste image')
        await page.keyboard.press('End')
        await page.keyboard.press('Tab')
        assert.ok(await menu.isHidden())
    })
}

for (const {settings, openBoard} of cartesian({
    settings: ['click', 'Enter'],
    openBoard: ['click', 'Enter'],
})) {
    test(`menu actions hand focus to Settings and preserve the native file chooser [${settings}, ${openBoard}]`, async t => {
        const page = await editor(t)
        const menu = page.locator('#file-menu')
        const activate = async (name, action) => {
            if (action === 'click') {
                return command(page, name)
            }

            await page.getByRole('button', {name: 'Main menu'}).press('ArrowDown')
            await menu.getByRole('button', {name, exact: true}).press(action)
        }

        await activate('Settings', settings)
        assert.ok(await menu.isHidden())
        assert.ok(await page.locator('dialog :focus').isVisible())
        await page.keyboard.press('Escape')
        await page.getByRole('dialog').waitFor({state: 'hidden'})
        assert.ok(await page.locator('.menu-trigger:focus').isVisible())
        const [chooser] = await Promise.all([page.waitForEvent('filechooser'), activate('Open board', openBoard)])
        assert.ok(await menu.isHidden())
        assert.equal(await chooser.element().getAttribute('accept'), '.board')
        await chooser.setFiles([])
        assert.ok(await page.locator('.welcome').isVisible())
    })
}

for (const {widths, height} of cartesian({
    widths: [[1280, 701, 700, 320], [320, 700, 701, 1280]],
    height: [720, 320],
})) {
    test(`the main menu lines up with its trigger across the mobile breakpoint [${widths.join('→')}, h=${height}]`, async t => {
        const page = await editor(t)
        const trigger = page.getByRole('button', {name: 'Main menu'})
        for (const width of widths) {
            await page.setViewportSize({width, height})
            await trigger.click()
            const button = await trigger.boundingBox()
            const menu = await page.locator('#file-menu').boundingBox()
            assert.equal(menu.x, button.x)
            assert.equal(menu.y, button.y + button.height + 8)
            assert.ok(menu.x + menu.width <= width)
            assert.ok(menu.y + menu.height <= height)
            await page.keyboard.press('Escape')
        }
    })
}

for (const {width, height} of cartesian({
    width: [740, 700],
    height: [320, 568],
})) {
    test(`file actions remain readable on narrow screens and outside clicks dismiss them [${width}×${height}]`, async t => {
        const page = await editor(t)
        await page.setViewportSize({width, height})
        const trigger = page.getByRole('button', {name: 'Main menu'})
        const menu = page.locator('#file-menu')
        await trigger.click()
        const labels = menu.locator('.command span:visible')
        assert.deepEqual(await labels.allInnerTexts(), ['Paste image', 'Open board', 'Save board', 'Settings'])
        const link = menu.getByRole('link', {name: 'GitHub', exact: true})
        assert.equal(await link.innerText(), 'GitHub')
        assert.equal(await link.getAttribute('href'), 'https://github.com/hellojuantu/InkTack')
        assert.equal(await page.locator('.github-badge, img[src*="shields.io"]').count(), 0)
        await link.scrollIntoViewIfNeeded()
        const bounds = await link.boundingBox()
        assert.ok(bounds.y >= 0 && bounds.y + bounds.height <= height)
        await page.getByTitle('Pen', {exact: true}).click()
        assert.ok(await menu.isHidden())
        await trigger.click()
        await trigger.click()
        assert.ok(await menu.isHidden())
    })
}

for (const {draft, width} of cartesian({
    draft: ['', 'Ready'],
    width: [320, 390],
})) {
    test(`shortcut help follows the toolbar, leaves text input alone and fits a phone [${draft || 'empty'}, ${width}]`, async t => {
        const page = await editor(t)
        const help = page.getByRole('dialog', {name: 'Keyboard shortcuts'})
        await page.keyboard.press('Shift+Slash')
        await help.waitFor()
        const tools = await page.locator('.tools [aria-keyshortcuts]').evaluateAll(nodes =>
            nodes.map(node => [node.getAttribute('aria-label'), node.getAttribute('aria-keyshortcuts')]))

        for (const [name, keys] of tools) {
            const row = help.getByText(name, {exact: true}).locator('..')
            assert.deepEqual(await row.locator('kbd').allTextContents(), keys.split(' '))
        }

        await page.keyboard.press('Escape')
        await help.waitFor({state: 'hidden'})
        assert.ok(await page.locator('.welcome').isVisible())
        await page.keyboard.press('t')
        await page.mouse.click(440, 180)
        await page.keyboard.type(draft)
        await page.keyboard.press('Shift+Slash')
        assert.equal(await page.locator('#id-text').innerText(), draft + '?')
        await page.keyboard.press('Escape')
        await page.setViewportSize({width, height: 480})
        await command(page, 'Keyboard shortcuts')
        await help.getByText('Paste style').scrollIntoViewIfNeeded()
        assert.ok(await help.evaluate(dialog => [...dialog.querySelectorAll('*')].every(el => el.scrollWidth <= el.clientWidth + 1)))
        await help.getByRole('button', {name: 'Close'}).click()
        assert.ok(await page.locator('.menu-trigger:focus').isVisible())
    })
}

for (const {mac, widths} of cartesian({
    mac: [false, true],
    widths: [[320, 390, 551, 701, 1440], [1440, 701, 551, 390, 320]],
})) {
    test(`shortcut help shows key combinations and gestures on ${mac ? 'Mac' : 'Windows'} [${widths.join('→')}]`, async t => {
        const page = await editor(t, null, {platform: mac ? 'MacIntel' : 'Win32'})
        const cmd = mac ? '⌘' : 'Ctrl'
        const alt = mac ? '⌥' : 'Alt'
        await page.keyboard.press('Shift+Slash')
        const help = page.getByRole('dialog', {name: 'Keyboard shortcuts'})
        await help.waitFor()
        const keys = name => help.getByText(name, {exact: true}).locator('..').locator('kbd').allTextContents()
        assert.deepEqual(await keys('Duplicate'), [cmd, 'D', alt, 'Drag'])
        assert.deepEqual(await keys('Finish editing'), ['Esc', cmd, 'Enter'])
        assert.deepEqual(await keys('New line'), ['Enter'])
        assert.deepEqual(await keys('Copy style'), mac ? ['⌥', '⌘', 'C'] : ['Ctrl', 'Alt', 'C'])
        assert.deepEqual(await keys('Select all'), [cmd, 'A'])
        assert.deepEqual(await keys('Open board'), [cmd, 'O'])
        assert.deepEqual(await keys('Save board'), [cmd, 'S'])
        assert.deepEqual(await keys('Export image'), mac ? ['⇧', cmd, 'E'] : [cmd, 'Shift', 'E'])
        assert.deepEqual(await keys('Find on canvas'), [cmd, 'F'])
        assert.deepEqual(await keys('Undo'), [cmd, 'Z'])
        for (const width of widths) {
            await page.setViewportSize({width, height: 568})
            assert.ok(await help.evaluate(dialog => [...dialog.querySelectorAll('*')].every(el => el.scrollWidth <= el.clientWidth + 1)))
        }
    })
}

for (const {focus, shortcut} of cartesian({
    focus: ['command', 'theme radio'],
    shortcut: ['Control+f', 'Meta+f'],
})) {
    test(`${shortcut} from a menu ${focus} finds the pending canvas text`, async t => {
        const page = await editor(t)
        await page.keyboard.press('t')
        await page.mouse.click(400, 300)
        await page.locator('#id-text').fill('Alpha')
        const menu = page.getByRole('button', {name: 'Main menu'})
        await menu.click()
        if (focus === 'theme radio') {
            await page.getByRole('radio', {name: 'Dark', exact: true}).focus()
        }

        await page.keyboard.press(shortcut)
        assert.equal(await menu.getAttribute('aria-expanded'), 'false')
        const input = page.getByRole('searchbox')
        await input.waitFor({timeout: 1500})
        assert.ok(await input.evaluate(node => node === document.activeElement))
        await input.fill('Alpha')
        assert.equal(await page.getByRole('search').getByRole('status').innerText(), '1 of 1')
    })
}
