const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag, setZoom} = require('../test-support/editor.cjs')

test('committing a custom or preset HEX keeps keyboard focus on the same stroke button', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [310, 150], [490, 240])
    const trigger = page.getByLabel('Stroke color')
    const original = await trigger.elementHandle()
    const hex = page.getByLabel('Hex color')
    await trigger.press('Enter')
    for (const color of ['#123456', '#1971c2']) {
        await hex.fill(color)
        await hex.press('Enter')
        assert.equal(await trigger.getAttribute('value'), color)
        assert.ok(await original.evaluate(button => button === document.activeElement))
        await page.keyboard.press('Enter')
        assert.ok(await hex.isVisible())
        assert.ok(await page.locator('#id-text').isHidden())
    }
})

test('Escape after committing a custom text color returns to the saved caret', async t => {
    const page = await editor(t)
    await page.keyboard.press('t')
    await page.mouse.click(520, 250)
    await page.keyboard.type('AB')
    await page.keyboard.press('ArrowLeft')
    const color = page.getByLabel('Text color')
    await color.click()
    const hex = page.getByLabel('Hex color')
    await hex.fill('#abcdef')
    await hex.press('Enter')
    assert.ok(await color.evaluate(button => button === document.activeElement))
    await page.keyboard.press('Escape')
    assert.ok(await page.locator('#id-text:focus').isVisible())
    await page.keyboard.type('!')
    await page.keyboard.press('Escape')
    assert.equal(await page.locator('.canvas-objects button').textContent(), 'A!B')
    assert.equal(await color.getAttribute('value'), '#abcdef')
})

test('multiline text can grow into and shrink out of the editing hint at 150% zoom', async t => {
    const page = await editor(t)
    await page.setViewportSize({width: 1280, height: 400})
    await setZoom(page, 150)
    await page.keyboard.press('t')
    await page.mouse.click(530, 86)
    const input = page.locator('#id-text')
    const hint = page.locator('#text-edit-hint')
    assert.ok(await hint.isVisible())
    await input.fill(Array(8).fill('Editing this line').join('\n'))
    await input.press('End')
    assert.ok(await hint.isHidden())
    await input.fill('Editing this line')
    assert.ok(await hint.isVisible())
})

test('forced colors distinguish the selected swatch and export area without hover or focus', async t => {
    const page = await editor(t)
    await page.emulateMedia({forcedColors: 'active'})
    await page.keyboard.press('r')
    await drag(page, [340, 150], [460, 230])
    const snapshot = async (group, name) => {
        const button = group.getByRole('button', {name, exact: true})
        await button.click()
        await button.blur()
        await page.mouse.move(0, 0)
        assert.equal(await button.getAttribute('aria-pressed'), 'true')
        return group.screenshot()
    }

    const inks = page.locator('.ink-palette').first()
    const red = await snapshot(inks, 'Red')
    assert.ok(!red.equals(await snapshot(inks, 'Blue')))
    await page.getByRole('button', {name: 'Export', exact: true}).click()
    const area = page.getByRole('group', {name: 'Area'})
    const canvas = await snapshot(area, 'Canvas')
    assert.ok(!canvas.equals(await snapshot(area, 'Selection')))
})

test('keyboard focus moves visibly between mixed stroke styles', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [340, 150], [460, 230])
    await page.keyboard.press('o')
    await drag(page, [550, 150], [670, 230])
    await page.getByTitle('Dashed').click()
    await page.locator('.canvas-objects button').last().press('Shift+Space')
    await page.mouse.move(0, 0)
    const styles = page.getByRole('group', {name: 'Stroke style'})
    for (const colorScheme of ['light', 'dark']) {
        await page.emulateMedia({colorScheme})
        await page.locator('html[data-theme=' + colorScheme + ']').waitFor({state: 'attached'})
        await page.getByTitle('Solid').press('Tab')
        const focused = styles.locator('[aria-pressed=mixed]:focus-visible')
        assert.equal(await focused.getAttribute('title'), 'Dashed')
        const dashed = await styles.screenshot()
        await page.keyboard.press('Shift+Tab')
        assert.equal(await focused.getAttribute('title'), 'Solid')
        assert.ok(!dashed.equals(await styles.screenshot()), colorScheme)
    }
})

test('palette keys, shades and pinned top picks keep stroke and fill independent', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [350, 180], [490, 260])
    const stroke = page.getByLabel('Stroke color')
    await stroke.click()
    const picker = page.getByRole('dialog', {name: 'Custom color'})
    assert.equal(await picker.getByRole('group', {name: 'Colors'}).getByRole('button').count(), 15)
    await page.keyboard.press('c')
    assert.equal(await stroke.getAttribute('value'), '#f08c00')
    await page.keyboard.press('Shift+3')
    assert.equal(await stroke.getAttribute('value'), '#ffd43b')
    const shade = picker.getByRole('button', {name: 'Shade 3'})
    assert.equal(await shade.getAttribute('aria-pressed'), 'true')
    assert.equal(await shade.evaluate(node => getComputedStyle(node).backgroundColor), 'rgb(255, 212, 59)')
    const first = page.locator('.ink-palette button').first()
    await shade.dragTo(first)
    await page.keyboard.press('Escape')
    assert.equal(await first.getAttribute('value'), '#ffd43b')
    await page.reload()
    await page.locator('.canvas-objects button').press('Space')
    assert.equal(await first.getAttribute('value'), '#ffd43b')
    const fill = page.getByRole('button', {name: 'Fill', exact: true})
    await fill.click()
    await page.keyboard.press('s')
    await page.keyboard.press('Shift+2')
    assert.equal(await fill.getAttribute('value'), '#a5d8ff')
    await page.keyboard.press('q')
    assert.equal(await fill.getAttribute('value'), 'none')
    assert.equal(await stroke.getAttribute('value'), '#ffd43b')
})

test('the eyedropper is centered in its own cell and applies a sampled color', async t => {
    const page = await editor(t, () => {
        window.EyeDropper = class {
            async open() {
                return {sRGBHex: '#365172'}
            }
        }
    })

    await page.keyboard.press('r')
    const stroke = page.getByLabel('Stroke color')
    await stroke.click()
    const dropper = page.getByRole('button', {name: 'Pick color from screen'})
    for (const width of [1280, 780]) {
        await page.setViewportSize({width, height: 680})
        const spacing = await dropper.evaluate(async node => {
            await new Promise(requestAnimationFrame)
            const button = node.getBoundingClientRect()
            const icon = node.querySelector('svg').getBoundingClientRect()
            const input = node.closest('.hex-input').querySelector('input').getBoundingClientRect()
            return {
                overlap: input.right > button.left,
                horizontal: [icon.left - button.left, button.right - icon.right],
                vertical: [icon.top - button.top, button.bottom - icon.bottom],
            }
        })

        assert.deepEqual(spacing, {overlap: false, horizontal: [12, 12], vertical: [7, 7]})
        assert.equal(await page.locator('.color-picker > small').count(), 0)
    }

    await dropper.click()
    assert.equal(await stroke.getAttribute('value'), '#365172')
})

test('arrow navigation keeps the active shade and transparent stroke preserves the fill', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await page.getByRole('button', {name: 'Fill Sky'}).click()
    await drag(page, [340, 150], [520, 310])
    const trigger = page.getByLabel('Stroke color')
    await trigger.click()
    await page.keyboard.press('c')
    await page.keyboard.press('Shift+2')
    await page.keyboard.press('ArrowRight')
    assert.equal(await trigger.getAttribute('value'), '#ffd43b')
    await page.keyboard.press('w')
    await page.keyboard.press('v')
    assert.equal(await trigger.getAttribute('value'), '#ffa94d')
    await page.keyboard.press('ArrowRight')
    assert.equal(await trigger.getAttribute('value'), '#ff8787')
    await page.keyboard.press('q')
    await page.keyboard.press('Escape')
    await page.reload()
    await page.locator('.canvas-objects button').press('Space')
    assert.equal(await trigger.getAttribute('value'), 'transparent')
    assert.equal(await page.getByRole('button', {name: 'Fill', exact: true}).getAttribute('value'), '#a5d8ff')
})
