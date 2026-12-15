const {test} = require('node:test')
const assert = require('node:assert/strict')
const {waitForPreviews} = require('./gallery.cjs')
const {readFile} = require('node:fs/promises')
const {cartesian} = require('../../../test-support/cartesian.cjs')
const {editor, boardPanel, command} = require('../../../test-support/editor.cjs')

function bindingRadius(type, binding) {
    const x = Math.abs(2 * binding.x - 1)
    const y = Math.abs(2 * binding.y - 1)
    if (type === 'circle') {
        return Math.hypot(x, y)
    }

    if (type === 'diamond') {
        return x + y
    }

    return Math.max(x, y)
}

for (const {save, open} of cartesian({
    save: ['Control+s', 'menu'],
    open: ['welcome', 'Control+o'],
})) {
    test(`every gallery link opens a drawing that survives Save board and Open board [save=${save}, open=${open}]`, async t => {
        const page = await editor(t)
        const gallery = page.getByRole('dialog', {name: 'Examples'})
        const links = gallery.getByRole('link')
        await page.getByRole('link', {name: 'Browse examples'}).click()
        await gallery.waitFor()
        const titles = await links.allTextContents()
        assert.ok(titles.length)
        for (const title of titles) {
            await t.test(title, async child => {
                if (!await gallery.isVisible()) {
                    await page.goto('https://editor.test/?examples')
                }

                await gallery.getByRole('link', {name: title, exact: true}).click()
                const name = title + '.png'
                await page.locator('.canvas-objects button').first().waitFor()
                assert.equal(await page.title(), title + ' · InkTack')
                const fromMenu = save === 'menu'
                const [file] = await Promise.all([
                    page.waitForEvent('download'),
                    fromMenu ? command(page, 'Save board') : page.keyboard.press(save),
                ])

                const bytes = await readFile(await file.path())
                const board = JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32BE(0)))
                assert.equal(board.name, name)
                const {layers} = board
                assert.ok(layers.length)
                for (const {fromBinding, toBinding} of layers) {
                    for (const binding of [fromBinding, toBinding].filter(Boolean)) {
                        const node = layers.find(layer => layer.nodeId === binding.nodeId)
                        assert.equal(binding.mode, 'orbit')
                        const radius = bindingRadius(node.type, binding)
                        assert.ok(Math.abs(radius - 1) < 1e-8, 'Expected a connection on the outline of ' + node.nodeId)
                    }
                }

                const target = await editor(child)
                const fromWelcome = open === 'welcome'
                const button = target.getByRole('button', {name: 'Open board'})
                const [chooser] = await Promise.all([
                    target.waitForEvent('filechooser'),
                    fromWelcome ? button.click() : target.locator('#id-canvas').press(open),
                ])

                await chooser.setFiles({name: file.suggestedFilename(), mimeType: 'application/octet-stream', buffer: bytes})
                await target.locator('.canvas-objects button').first().waitFor()
                assert.deepEqual(await boardPanel(target), board)
            })
        }
    })
}

for (const {observer, dismiss} of cartesian({
    observer: ['missing', 'observe throws'],
    dismiss: ['Escape', 'Close'],
})) {
    test(`reopening Examples restores drawn cards after observer=${observer} and dismiss=${dismiss}`, async t => {
        const page = await editor(t)
        const open = page.getByRole('link', {name: 'Browse examples'})
        const gallery = page.getByRole('dialog', {name: 'Examples'})
        await page.evaluate(failure => {
            window.restoreObserver = window.IntersectionObserver
            if (failure === 'missing') {
                window.IntersectionObserver = undefined
            } else {
                window.IntersectionObserver = class extends IntersectionObserver {
                    observe() {
                        throw new Error('Preview observation unavailable')
                    }
                }
            }
        }, observer)

        await open.click()
        const release = gallery.getByRole('link', {name: 'Release flow'})
        await release.waitFor()
        assert.equal(await gallery.locator('canvas').count(), 0)
        if (dismiss === 'Escape') {
            await page.keyboard.press('Escape')
        } else {
            await gallery.getByRole('button', {name: 'Close'}).click()
        }

        await gallery.waitFor({state: 'hidden'})
        await page.evaluate(() => window.IntersectionObserver = window.restoreObserver)
        await open.click()
        const preview = release.locator('canvas')
        await preview.scrollIntoViewIfNeeded()
        await waitForPreviews(page)
        await release.click()
        await page.locator('.canvas-objects button').nth(7).waitFor()
        assert.equal((await boardPanel(page)).name, 'Release flow.png')
    })
}
