const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, command, choose, drag} = require('../../../test-support/editor.cjs')

test('retrying a failed second folder write keeps the first SVG and numbers both new drawings', async t => {
    const page = await editor(t, () => {
        let writes = 0
        window.showDirectoryPicker = async () => {
            const dir = await navigator.storage.getDirectory()
            return {
                async getFileHandle(name, options) {
                    const file = await dir.getFileHandle(name, options)
                    if (options?.create && ++writes === 2) {
                        file.createWritable = () => new WritableStream({write() {
                            throw new Error('Disk full')
                        }})
                    }

                    return file
                },
            }
        }
    })

    const files = () => page.evaluate(async () => {
        const dir = await navigator.storage.getDirectory()
        const entries = {}
        for await (const [name, handle] of dir.entries()) {
            entries[name] = await (await handle.getFile()).text()
        }

        return entries
    })

    const downloads = []
    page.on('download', file => downloads.push(file.suggestedFilename()))
    const button = name => page.getByRole('button', {name, exact: true})
    await page.keyboard.press('r')
    await drag(page, [360, 180], [460, 260])
    await command(page, 'New canvas')
    await page.keyboard.press('o')
    await drag(page, [360, 180], [460, 260])
    await command(page, 'Settings')
    await choose(page, 'Export mode', 'separate')
    for (const action of ['Save', 'Export', 'SVG', 'All', 'Save files']) {
        await button(action).click()
    }

    const dialog = page.getByRole('dialog', {name: 'Export image'})
    const complete = page.getByText('Export complete', {exact: true})
    await dialog.getByRole('alert').filter({hasText: 'Disk full'}).waitFor()
    assert.ok(await complete.isHidden())
    assert.equal(await button('All').getAttribute('aria-pressed'), 'true')
    const first = await files()
    assert.match(first['Whiteboard.svg'], /<rect [^>]*stroke=/)
    assert.doesNotMatch(first['Whiteboard.svg'], /<ellipse /)
    assert.equal(first['Canvas 2.svg'], '')

    await button('Save files').click()
    await dialog.waitFor({state: 'hidden'})
    await complete.waitFor()
    const retry = await files()
    const ellipse = retry['Canvas 2 (2).svg']
    assert.match(ellipse, /<ellipse /)
    assert.doesNotMatch(ellipse, /<rect [^>]*stroke=/)
    assert.deepEqual(retry, {...first, 'Whiteboard (2).svg': first['Whiteboard.svg'], 'Canvas 2 (2).svg': ellipse})
    assert.deepEqual(downloads, [])
})
