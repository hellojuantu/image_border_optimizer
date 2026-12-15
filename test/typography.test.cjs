const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, command, choose} = require('../test-support/editor.cjs')

const size = page => page.getByRole('spinbutton', {name: 'Font size', exact: true})
const family = page => page.getByRole('combobox', {name: 'Font family'})
const button = (page, name) => page.getByRole('button', {name, exact: true})

async function write(page, text) {
    await page.keyboard.press('t')
    await page.mouse.click(350, 170)
    await page.locator('#id-text').fill(text)
}

async function save(page) {
    const [file] = await Promise.all([page.waitForEvent('download'), command(page, 'Save board')])
    const bytes = await readFile(await file.path())
    return JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32BE(0)))
}

async function open(page, data) {
    const [picker] = await Promise.all([page.waitForEvent('filechooser'), command(page, 'Open board')])
    const json = Buffer.from(JSON.stringify(data))
    const header = Buffer.alloc(4)
    header.writeUInt32BE(json.length)
    await picker.setFiles({name: 'text.board', mimeType: 'application/octet-stream', buffer: Buffer.concat([header, json])})
    await page.locator('.canvas-objects button').first().waitFor()
}

for (const {font, pixels} of cartesian({
    font: ['Arial', 'Georgia'],
    pixels: [34, 18.5],
})) {
    test(`font controls preserve the caret, typed sizes and active selection during inline editing [${font}, ${pixels}px]`, async t => {
        const page = await editor(t)
        await write(page, 'AB')
        const input = page.locator('#id-text')
        await input.press('End')
        await input.press('ArrowLeft')
        await button(page, 'L').click()
        assert.equal(await size(page).inputValue(), '28')
        assert.equal(await button(page, 'L').getAttribute('aria-pressed'), 'true')
        await page.keyboard.type('C')
        assert.equal(await input.innerText(), 'ACB')
        await input.press('ControlOrMeta+a')
        await choose(page, 'Font family', font)
        assert.equal(await page.evaluate(() => window.getSelection().toString()), 'ACB')
        await button(page, 'Red').click()
        assert.ok(await input.evaluate(element => element === document.activeElement))
        await page.keyboard.type('Review')
        assert.equal(await input.innerText(), 'Review')
        await size(page).fill(String(pixels))
        assert.equal(await input.getAttribute('data-font'), `${pixels}px ${font}`)
        assert.equal(await page.locator('.font-presets [aria-pressed=true]').count(), 0)
        await size(page).fill('0')
        await size(page).press('Escape')
        assert.equal(await size(page).inputValue(), String(pixels))
        assert.ok(await input.evaluate(element => element === document.activeElement))
        await button(page, 'Increase font size').click()
        assert.equal(await input.getAttribute('data-font'), `${pixels + 1}px ${font}`)
        await button(page, 'Decrease font size').click()
        await page.keyboard.press('Escape')
        await page.reload()
        await page.locator('.canvas-objects button').press('Space')
        assert.equal(await size(page).inputValue(), String(pixels))
        assert.equal(await family(page).innerText(), font)
    })
}

for (const {weight, stack} of cartesian({
    weight: [700, 600],
    stack: [
        {css: '"Open Sans", sans-serif', title: 'Open Sans, sans-serif'},
        {css: '"Noto Serif", serif', title: 'Noto Serif, serif'},
    ],
})) {
    test(`saved fonts retain style, weight and multi-word families across board import and size changes [${weight}, ${stack.title}]`, async t => {
        const page = await editor(t)
        await page.goto('https://editor.test/?demo=release')
        await page.locator('.canvas-objects button').filter({hasText: 'Release flow'}).press('Space')
        assert.equal(await size(page).inputValue(), '34')
        assert.equal(await family(page).innerText(), 'System')
        const board = await save(page)
        const title = data => data.layers.find(layer => layer.text === 'Release flow')
        assert.equal(title(board).font, '34px system-ui')
        title(board).font = `italic ${weight} 27.5px ${stack.css}`
        const restored = await editor(t)
        await open(restored, board)
        await restored.locator('.canvas-objects button').filter({hasText: 'Release flow'}).press('Space')
        assert.equal(await family(restored).innerText(), stack.title)
        assert.equal(await size(restored).inputValue(), '27.5')
        await button(restored, 'XL').click()
        assert.equal(title(await save(restored)).font, `italic ${weight} 36px ${stack.css}`)
        await family(restored).click()
        await restored.getByRole('option', {name: 'Times New Roman'}).click()
        assert.equal(title(await save(restored)).font, `italic ${weight} 36px "Times New Roman"`)
        await restored.setViewportSize({width: 701, height: 760})
        assert.ok(await restored.locator('.gen-attribute').evaluate(form => form.scrollWidth <= form.clientWidth))
    })
}

for (const {free, label} of cartesian({
    free: [34, 22.5],
    label: [{preset: 'S', pixels: 16}, {preset: 'L', pixels: 28}],
})) {
    test(`group typography changes only the chosen property on free and attached text [${free}px, ${label.preset}]`, async t => {
        const page = await editor(t)
        await write(page, 'Title')
        await size(page).fill(String(free))
        await page.locator('#id-text').press('Escape')
        await page.keyboard.press('r')
        await drag(page, [380, 280], [680, 410])
        await page.keyboard.press('Enter')
        await page.locator('#id-text').fill('Node')
        await choose(page, 'Font family', 'Georgia')
        await button(page, label.preset).click()
        await page.keyboard.press('Escape')
        await page.keyboard.press('d')
        await drag(page, [710, 270], [830, 400])
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        assert.equal(await family(page).innerText(), 'Mixed')
        assert.equal(await size(page).inputValue(), '')
        await button(page, 'Increase font size').click()
        const fonts = async () => (await save(page)).layers.map(shape => shape.font || shape.label?.font)
        const freeFont = `${free + 1}px system-ui`
        const labelSize = label.pixels + 1
        assert.deepEqual(await fonts(), [undefined, `${labelSize}px Georgia`, freeFont])
        await family(page).press('Space')
        assert.equal(await page.getByRole('option', {selected: true}).count(), 0)
        await page.keyboard.press('Enter')
        const unified = [undefined, `${labelSize}px system-ui`, freeFont]
        assert.deepEqual(await fonts(), unified)
        await button(page, 'M').click()
        assert.deepEqual(await fonts(), [undefined, '20px system-ui', '20px system-ui'])
        await button(page, 'Undo').click()
        assert.deepEqual(await fonts(), unified)
        await page.locator('.canvas-objects button').first().press('Space')
        await button(page, 'Lock').click()
        assert.ok(await family(page).isHidden())
    })
}

for (const {target, value} of cartesian({
    target: ['free text', 'rectangle label'],
    value: ['12.05', '12.005'],
})) {
    test(`typing ${value}px for ${target} keeps trailing zeros until the next digit`, async t => {
        const page = await editor(t)
        if (target === 'free text') {
            await write(page, 'Sample')
        } else {
            await page.keyboard.press('r')
            await drag(page, [380, 280], [680, 410])
            await page.keyboard.press('Enter')
            await page.locator('#id-text').fill('Sample')
        }

        const field = size(page)
        await field.fill('')
        await field.pressSequentially(value)
        assert.equal(await field.inputValue(), value)
        assert.equal(await page.locator('#id-text').getAttribute('data-font'), `${value}px system-ui`)
    })
}
