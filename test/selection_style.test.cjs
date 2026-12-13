const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {editor, drag} = require('../test-support/editor.cjs')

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
    await width.fill('6')
    await button(page, 'Dashed').click()
    await opacity.fill('50')
    await page.locator('.layer-label').last().click({modifiers: ['Shift']})
    const original = await layers(page)
    const color = button(page, 'Stroke color')
    assert.equal(await color.innerText(), 'Mixed')
    assert.equal(await button(page, 'Fill').innerText(), 'Mixed')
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
    assert.equal(await color.innerText(), '#365172')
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
    await page.getByLabel('Stroke width').fill('4')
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
