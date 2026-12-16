#!/usr/bin/env node
const {test} = require('node:test')
const assert = require('node:assert/strict')
const {mkdir, writeFile} = require('node:fs/promises')
const path = require('node:path')
const {cartesian} = require('../../../test-support/cartesian.cjs')
const {editor, drag} = require('../../../test-support/editor.cjs')

for (const {direction, shortcut} of cartesian({
    direction: ['up', 'down'],
    shortcut: ['Shift+F10', 'ContextMenu'],
})) {
    test(`focus follows the moved layer and its order survives reload [${direction}, ${shortcut}]`, async t => {
        const moveUp = direction === 'up'
        const baseline = moveUp && shortcut === 'Shift+F10'
        const output = path.join(process.argv[2], baseline ? '' : `${direction}-${shortcut}`)
        await mkdir(output, {recursive: true})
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
            const firstDrawn = await rectangle.elementHandle()
            await page.keyboard.press('o')
            await drag(page, [600, 190], [720, 320])
            assert.deepEqual(await labels.allInnerTexts(), ['Ellipse', 'Rectangle'])
            const original = moveUp ? firstDrawn : await labels.first().elementHandle()
            await capture('before')
            await page.locator('#id-canvas').press('Tab')
            if (moveUp) {
                await page.keyboard.press('ArrowDown')
            }

            await page.keyboard.press(shortcut)
            await page.getByRole('menuitem', {name: moveUp ? 'Bring forward' : 'Send backward'}).press('Enter')
            assert.deepEqual(await labels.allInnerTexts(), ['Rectangle', 'Ellipse'])
            const moved = moveUp ? labels.first() : labels.last()
            const checkFocus = async () => {
                const focused = await moved.evaluate((node, target) => node === target && node === document.activeElement, original)
                assert.ok(focused, 'Focus must stay on the original layer button')
            }

            await checkFocus()
            await page.keyboard.press(shortcut)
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
}
