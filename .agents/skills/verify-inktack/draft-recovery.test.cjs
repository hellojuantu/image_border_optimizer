const {test} = require('node:test')
const assert = require('node:assert/strict')
const {readFile} = require('node:fs/promises')
const path = require('node:path')
const {cartesian} = require('../../../test-support/cartesian.cjs')
const {editor, getBrowser, drag, boardPanel} = require('../../../test-support/editor.cjs')

for (const {remote, local} of cartesian({
    remote: [{key: 'Shift+ArrowRight', x: 360, y: 180}, {key: 'Shift+ArrowDown', x: 350, y: 190}],
    local: [{key: 'Shift+ArrowLeft', x: 340, y: 180}, {key: 'Shift+ArrowUp', x: 350, y: 170}],
})) {
    test(`Save board rescues a live label after conflicting rectangle moves (remote ${remote.key}, local ${local.key})`, async t => {
        const context = await getBrowser().newContext()
        const errors = []
        context.on('weberror', error => errors.push(error.error().message))
        t.after(async () => {
            await context.close()
            assert.deepEqual(errors, [])
        })

        context.setDefaultTimeout(5000)
        await context.route('**/*', route => {
            const url = new URL(route.request().url())
            if (url.origin !== 'https://editor.test') {
                return route.abort()
            }

            return route.fulfill({path: path.join('dist', url.pathname === '/' ? 'index.html' : url.pathname)})
        })

        const first = await context.newPage()
        await first.goto('https://editor.test/')
        await first.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
        await first.keyboard.press('r')
        await drag(first, [350, 180], [460, 260])
        const other = await context.newPage()
        await other.goto(first.url())
        await other.locator('.canvas-objects button').press('Space')
        await first.keyboard.press(remote.key)
        await other.keyboard.press(local.key)
        const alert = other.getByRole('alert').filter({hasText: 'Another tab changed this draft'})
        await alert.waitFor()
        await other.keyboard.press('Enter')
        await other.locator('#id-text').fill('Local revision')
        const [file] = await Promise.all([
            other.waitForEvent('download'),
            alert.getByRole('button', {name: 'Save board'}).click(),
        ])

        const buffer = await readFile(await file.path())
        assert.match(file.suggestedFilename(), /\.board$/)
        const {layers} = JSON.parse(buffer.subarray(4, 4 + buffer.readUInt32BE(0)))
        assert.deepEqual(layers.map(layer => [layer.type, layer.x, layer.y, layer.label?.text]),
            [['rect', local.x, local.y, 'Local revision']])

        const fresh = await editor(t)
        const [chooser] = await Promise.all([
            fresh.waitForEvent('filechooser'),
            fresh.getByRole('button', {name: 'Open board'}).click(),
        ])

        await chooser.setFiles({name: file.suggestedFilename(), mimeType: 'application/octet-stream', buffer})
        await fresh.getByRole('button', {name: 'Local revision', exact: true}).press('Space')
        await fresh.keyboard.press('ArrowRight')
        await fresh.reload()
        await fresh.getByRole('button', {name: 'Local revision', exact: true}).waitFor()
        assert.deepEqual((await boardPanel(fresh)).layers, [{...layers[0], x: local.x + 1}])

        await other.reload()
        await other.locator('.canvas-objects button').waitFor()
        assert.deepEqual((await boardPanel(other)).layers.map(layer => [layer.type, layer.x, layer.y, layer.label]),
            [['rect', remote.x, remote.y, undefined]])
    })
}
