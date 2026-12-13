const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const {editor, boardPanel} = require('../../../test-support/editor.cjs')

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
