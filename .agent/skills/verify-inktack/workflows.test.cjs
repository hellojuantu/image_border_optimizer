const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {editor, boardPanel, drag, saveCanvasPng, setGrid} = require('../../../test-support/editor.cjs')
const {cartesian} = require('../../../test-support/cartesian.cjs')

const button = (page, name) => page.getByRole('button', {name, exact: true})

async function draw(page, key, x = 360) {
    await page.keyboard.press(key)
    await drag(page, [x, 180], [x + 100, 260])
}

async function download(page, name) {
    const [file] = await Promise.all([page.waitForEvent('download'), button(page, name).click()])
    await page.getByRole('dialog').waitFor({state: 'hidden'})
    return {name: file.suggestedFilename(), bytes: await readFile(await file.path())}
}

for (const {match, focus} of cartesian({
    match: ['Review one', 'Review two'],
    focus: ['Previous match', 'Next match'],
})) {
    test(`export with Find focus on ${focus} saves only ${match}`, async t => {
        const page = await editor(t)
        for (const [x, label] of [[350, 'Review one'], [620, 'Review two']]) {
            await page.mouse.dblclick(x, 230)
            await page.locator('#id-text').fill(label)
            await page.keyboard.press('Escape')
        }

        await page.keyboard.press('Control+f')
        const input = page.getByRole('searchbox')
        await input.fill('review')
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        assert.equal(await selected.innerText(), 'Review two')
        if (match === 'Review one') {
            await input.press('Enter')
            assert.equal(await selected.innerText(), match)
        }

        await input.press('Tab')
        if (focus === 'Next match') {
            await page.keyboard.press('Tab')
        }

        await button(page, focus).and(page.locator(':focus')).waitFor()
        await page.keyboard.press('Control+Shift+e')
        await button(page, 'SVG').click()
        const {bytes} = await download(page, 'Save SVG')
        const labels = await page.evaluate(source => {
            const svg = new DOMParser().parseFromString(source, 'image/svg+xml')
            return [...svg.querySelectorAll('text')].map(text => text.textContent)
        }, bytes.toString())

        assert.deepEqual(labels, [match])
        await page.locator('#id-canvas:focus').waitFor()
    })
}

for (const {color, tool} of cartesian({
    color: ['#123456', '#ffeecc'],
    tool: ['r', 'o'],
})) {
    test(`grid changes leave exported paper untouched [${color}, ${tool}]`, async t => {
        const page = await editor(t)
        await draw(page, tool)
        await button(page, 'Main menu').click()
        await button(page, 'Background').click()
        await page.getByLabel('Hex color').fill(color)
        await page.keyboard.press('Enter')
        await page.keyboard.press('Escape')
        const png = async () => readFile(await (await saveCanvasPng(page)).path())
        const before = await png()
        await setGrid(page, 'Dots')
        assert.deepEqual(await png(), before)
        const paper = async () => (await boardPanel(page)).paper
        const blank = {grid: false, color: '#ffffff'}
        assert.deepEqual(await paper(), {grid: true, color})
        await page.keyboard.press('Control+z')
        assert.deepEqual(await paper(), {grid: false, color})
        await page.keyboard.press('Control+z')
        assert.deepEqual(await paper(), blank)
    })
}

for (const {delay, layer} of cartesian({
    delay: ['read', 'getType'],
    layer: [
        {key: 'd', name: 'Diamond'},
        {key: 'o', name: 'Ellipse'},
    ],
})) {
    test(`a clipboard read finishing after pointer release inserts once and undoes independently [${delay}, ${layer.name}]`, async t => {
        const page = await editor(t)
        await page.evaluate(stage => {
            const pending = new Promise(resolve => {
                window.finishPaste = resolve
            })

            const getType = async () => {
                if (stage === 'getType') {
                    await pending
                }

                return new Blob(['Late'])
            }

            navigator.clipboard.read = async () => {
                if (stage === 'read') {
                    await pending
                }

                return [{types: ['text/plain'], getType}]
            }
        }, delay)

        await draw(page, 'r')
        await page.mouse.click(350, 430, {button: 'right'})
        await page.getByRole('menuitem', {name: 'Paste', exact: true}).click()
        await draw(page, layer.key, 550)
        await page.evaluate(() => window.finishPaste())
        await button(page, 'Late').waitFor()
        const labels = page.locator('.canvas-objects button')
        assert.deepEqual(await labels.allInnerTexts(), ['Late', layer.name, 'Rectangle'])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await labels.allInnerTexts(), [layer.name, 'Rectangle'])
        await page.keyboard.press('Control+z')
        assert.deepEqual(await labels.allInnerTexts(), ['Rectangle'])
    })
}
