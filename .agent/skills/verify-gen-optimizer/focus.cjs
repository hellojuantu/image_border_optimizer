#!/usr/bin/env node
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {writeFile} = require('node:fs/promises')
const path = require('node:path')
const {editor, drag} = require('../../../test-support/editor.cjs')

test('focus follows the moved layer and its order survives reload', async t => {
    const output = process.argv[2]
    const page = await editor(t)
    const trace = page.context().tracing
    const layers = page.getByRole('group', {name: 'Canvas objects'})
    const labels = layers.getByRole('button')
    const rectangle = layers.getByRole('button', {name: 'Rectangle', exact: true})
    const capture = async name => {
        const prefix = path.join(output, name)
        await page.screenshot({path: prefix + '.png'})
        await writeFile(prefix + '.aria.txt', await page.locator('body').ariaSnapshot())
    }

    await trace.start({screenshots: true, snapshots: true})
    try {
        await page.keyboard.press('r')
        await drag(page, [340, 160], [460, 270])
        const original = await rectangle.elementHandle()
        await page.keyboard.press('o')
        await drag(page, [600, 190], [720, 320])
        assert.deepEqual(await labels.allInnerTexts(), ['Ellipse', 'Rectangle'])
        await capture('before')
        await page.locator('#id-canvas').press('Tab')
        await page.keyboard.press('ArrowDown')
        await page.keyboard.press('Shift+F10')
        await page.getByRole('menuitem', {name: 'Move up'}).press('Enter')
        assert.deepEqual(await labels.allInnerTexts(), ['Rectangle', 'Ellipse'])
        const checkFocus = async () => {
            const focused = await labels.first().evaluate((node, first) => node === first && node === document.activeElement, original)
            assert.ok(focused, 'Focus must stay on the original Rectangle button')
        }

        await checkFocus()
        await page.keyboard.press('Shift+F10')
        await page.getByRole('menu', {name: 'Layer actions'}).waitFor()
        await page.keyboard.press('Escape')
        await checkFocus()
        assert.equal(await original.getAttribute('aria-pressed'), 'true')
        await capture('moved')
        await page.reload()
        await rectangle.waitFor()
        assert.deepEqual(await labels.allInnerTexts(), ['Rectangle', 'Ellipse'])
        await capture('restored')
    } finally {
        await trace.stop({path: path.join(output, 'trace.zip')})
    }
})
