const {test} = require('node:test')
const assert = require('node:assert/strict')
const {waitForPreviews} = require('./gallery.cjs')
const {readFile} = require('node:fs/promises')
const {editor, boardPanel} = require('../../../test-support/editor.cjs')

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

test('every gallery link opens a drawing that survives Save board and Open board', async t => {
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
            await page.getByRole('button', {name, exact: true}).waitFor()
            assert.equal(await page.title(), title + ' · InkTack')
            const [file] = await Promise.all([page.waitForEvent('download'), page.keyboard.press('Control+s')])
            const bytes = await readFile(await file.path())
            const {panels} = JSON.parse(bytes.subarray(4, 4 + bytes.readUInt32BE(0)))
            assert.equal(panels.length, 1)
            assert.equal(panels[0].name, name)
            assert.ok(panels[0].layers.length)
            const {layers} = panels[0]
            for (const {fromBinding, toBinding} of layers) {
                for (const binding of [fromBinding, toBinding].filter(Boolean)) {
                    const node = layers.find(layer => layer.nodeId === binding.nodeId)
                    assert.equal(binding.mode, 'orbit')
                    const radius = bindingRadius(node.type, binding)
                    assert.ok(Math.abs(radius - 1) < 1e-8, 'Expected a connection on the outline of ' + node.nodeId)
                }
            }

            const target = await editor(child)
            const [chooser] = await Promise.all([
                target.waitForEvent('filechooser'),
                target.getByRole('button', {name: 'Open board'}).click(),
            ])

            await chooser.setFiles({name: file.suggestedFilename(), mimeType: 'application/octet-stream', buffer: bytes})
            await target.getByRole('button', {name, exact: true}).waitFor()
            assert.deepEqual(await boardPanel(target), panels[0])
        })
    }
})

test('reopening Examples after observation recovers replaces fallback links with drawn cards', async t => {
    const page = await editor(t)
    const open = page.getByRole('link', {name: 'Browse examples'})
    const gallery = page.getByRole('dialog', {name: 'Examples'})
    await page.evaluate(() => {
        window.restoreObserver = window.IntersectionObserver
        window.IntersectionObserver = undefined
    })

    await open.click()
    const release = gallery.getByRole('link', {name: 'Release flow'})
    await release.waitFor()
    assert.equal(await gallery.locator('canvas').count(), 0)
    await page.keyboard.press('Escape')
    await gallery.waitFor({state: 'hidden'})
    await page.evaluate(() => window.IntersectionObserver = window.restoreObserver)
    await open.click()
    const preview = release.locator('canvas')
    await preview.scrollIntoViewIfNeeded()
    await waitForPreviews(page)
    await release.click()
    await page.locator('.layer-label').nth(7).waitFor()
    assert.equal(await page.locator('.image-active .image-name').innerText(), 'Release flow.png')
})
