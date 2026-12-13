const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {openWidth, setWidth, editor, drag} = require('../test-support/editor.cjs')

const button = (page, name) => page.getByRole('button', {name, exact: true})

async function layers(page) {
    const [download] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
    const file = await readFile(await download.path())
    return JSON.parse(file.subarray(4, 4 + file.readUInt32BE(0))).panels[0].layers
}

async function pair(page) {
    await page.keyboard.press('r')
    await drag(page, [340, 150], [460, 230])
    await page.keyboard.press('o')
    await drag(page, [550, 150], [670, 230])
}

test('mixed selection styles show differences and apply each change in one undo step', async t => {
    const page = await editor(t)
    await pair(page)
    const width = page.getByLabel('Stroke width')
    const opacity = page.getByLabel('Opacity')
    await button(page, 'Red').click()
    await button(page, 'Fill Mint').click()
    await setWidth(page, 6)
    await button(page, 'Dashed').click()
    await opacity.fill('50')
    await page.locator('.layer-label').last().click({modifiers: ['Shift']})
    const original = await layers(page)
    const color = button(page, 'Stroke color')
    assert.equal(await color.getAttribute('aria-description'), 'Mixed')
    assert.equal(await button(page, 'Fill').getAttribute('aria-description'), 'Mixed')
    assert.equal(await width.inputValue(), '')
    assert.equal(await width.getAttribute('placeholder'), 'Mixed')
    assert.equal(await opacity.getAttribute('aria-valuetext'), 'Mixed')
    assert.equal(await button(page, 'Solid').getAttribute('aria-pressed'), 'mixed')
    assert.equal(await button(page, 'Dashed').getAttribute('aria-pressed'), 'mixed')
    await color.click()
    const hex = page.getByLabel('Hex color')
    await hex.fill('#365172')
    await hex.press('Escape')
    assert.deepEqual(await layers(page), original)
    await color.click()
    await hex.fill('#365172')
    await hex.press('Enter')
    assert.equal(await color.getAttribute('aria-description'), '#365172')
    assert.deepEqual((await layers(page)).map(layer => layer.color), ['#365172', '#365172'])
    await button(page, 'Undo').click()
    assert.deepEqual(await layers(page), original)
    await button(page, 'Redo').click()
    assert.deepEqual((await layers(page)).map(layer => layer.color), ['#365172', '#365172'])
})

test('group styles preserve free text and affect only supported shape and line fields', async t => {
    const page = await editor(t)
    await pair(page)
    await page.keyboard.press('l')
    await drag(page, [350, 300], [660, 310])
    await page.keyboard.press('t')
    await page.mouse.click(360, 370)
    await page.locator('#id-text').fill('Note')
    await page.keyboard.press('Escape')
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Control+g')
    const original = await layers(page)
    await button(page, 'Blue').click()
    await button(page, 'Fill Sky').click()
    await setWidth(page, 4)
    await button(page, 'Dotted').click()
    await page.getByLabel('Opacity').fill('61')
    const changed = await layers(page)
    const color = '#245dd1'
    assert.deepEqual(changed, original.map(layer => {
        if (layer.type === 'text') {
            return {...layer, color}
        }

        const style = {...layer, color, border: 4, pattern: 'Dotted', opacity: 61}
        return layer.type === 'line' ? style : {...style, fill: '#dceaff'}
    }))

    await page.reload()
    await page.locator('.layer-label').first().click()
    assert.equal(await button(page, 'Fill Sky').getAttribute('aria-pressed'), 'true')
    assert.equal(await page.getByLabel('Stroke width').inputValue(), '4')
    assert.equal(await page.getByLabel('Opacity').getAttribute('aria-valuetext'), '61%')
    await button(page, 'Lock').click()
    assert.equal(await page.locator('.gen-attribute .property-row').count(), 0)
    await button(page, 'Unlock').click()
    assert.deepEqual(await layers(page), changed)
})

test('stroke presets follow exact widths, mixed selections and undo', async t => {
    const page = await editor(t)
    await pair(page)
    const width = page.getByLabel('Stroke width')
    const thick = button(page, '4 px')
    const medium = button(page, '2 px')
    assert.equal(await medium.getAttribute('aria-pressed'), 'true')
    await thick.click()
    assert.equal(await width.inputValue(), '4')
    assert.equal(await thick.getAttribute('aria-pressed'), 'true')
    await page.keyboard.press('Control+a')
    assert.equal(await thick.getAttribute('aria-pressed'), 'mixed')
    assert.equal(await medium.getAttribute('aria-pressed'), 'mixed')
    const original = await layers(page)
    await medium.click()
    assert.deepEqual((await layers(page)).map(layer => layer.border), [2, 2])
    await button(page, 'Undo').click()
    assert.deepEqual(await layers(page), original)
    await page.keyboard.press('Control+a')
    await setWidth(page, 1.5)
    assert.equal(await width.inputValue(), '1.5')
    assert.equal(await medium.getAttribute('aria-pressed'), 'false')
    await setWidth(page, 2)
    assert.equal(await medium.getAttribute('aria-pressed'), 'true')
})

for (const method of ['click', 'keyboard', 'tap']) {
    test(method + ' on a stroke preset replaces a pending custom width in one undo step', async t => {
        const page = await editor(t, null, {hasTouch: method === 'tap'})
        await pair(page)
        const thick = button(page, '4 px')
        await thick.click()
        await page.keyboard.press('Control+a')
        assert.equal(await thick.getAttribute('aria-pressed'), 'mixed')
        await (await openWidth(page)).pressSequentially('8')
        if (method === 'keyboard') {
            await page.keyboard.press('Shift+Tab')
            await page.keyboard.press('Enter')
        } else {
            await thick[method]()
        }

        assert.equal(await page.locator('.layer-label[aria-pressed=true]').count(), 2)
        assert.deepEqual((await layers(page)).map(layer => layer.border), [4, 4])
        assert.equal(await thick.getAttribute('aria-pressed'), 'true')
        assert.equal(await button(page, 'Custom width').getAttribute('title'), 'Custom width · 4 px')
        await button(page, 'Undo').click()
        assert.deepEqual((await layers(page)).map(layer => layer.border), [4, 2])
    })
}

test('custom width commits the entire number and discards cancelled or invalid input', async t => {
    const page = await editor(t)
    await pair(page)
    await button(page, '4 px').click()
    for (const [value, key] of [['25', 'Enter'], ['12', 'Escape']]) {
        const input = await openWidth(page)
        await input.pressSequentially(value)
        await input.press(key)
        assert.equal(await button(page, '4 px').getAttribute('aria-pressed'), 'true', value)
    }

    const width = await openWidth(page)
    await width.pressSequentially('1.005')
    await width.press('Enter')
    assert.equal(await (await openWidth(page)).inputValue(), '1.005')
    await width.press('Escape')
    await button(page, 'Undo').click()
    assert.deepEqual((await layers(page)).map(layer => layer.border), [4, 2])
})
