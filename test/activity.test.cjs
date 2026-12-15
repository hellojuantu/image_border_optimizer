const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor} = require('../test-support/editor.cjs')

for (const {first, outcome} of cartesian({
    first: ['newer', 'older'],
    outcome: ['success', 'failure'],
})) {
    test(`the editor stays busy after the ${first} overlapping import finishes with ${outcome}`, async t => {
        const page = await editor(t, () => {
            const decode = Image.prototype.decode
            window.pending = []
            Image.prototype.decode = function() {
                return new Promise(resolve => window.pending.push(() => resolve(decode.call(this))))
            }
        })

        const input = page.locator('#layer-upload')
        const tile = 'test/fixtures/tile.png'
        const failed = outcome === 'failure'
        const firstFile = failed ? {name: 'broken.png', mimeType: 'image/png', buffer: Buffer.from('bad')} : tile
        const olderFirst = first === 'older'
        await input.setInputFiles(olderFirst ? firstFile : tile)
        await input.setInputFiles(olderFirst ? tile : firstFile)
        await page.waitForFunction(() => window.pending.length === 2)
        const progress = page.getByRole('progressbar', {name: 'Importing images'})
        await progress.waitFor()
        await page.evaluate(index => window.pending.splice(index, 1)[0](), olderFirst ? 0 : 1)
        const rows = page.locator('.canvas-objects button')
        if (failed) {
            await page.getByText('Could not open broken.png.').waitFor()
            assert.equal(await rows.count(), 0)
        } else {
            await rows.waitFor()
        }

        assert.equal(await page.locator('#app').getAttribute('aria-busy'), 'true')
        assert.ok(await progress.isVisible())
        await page.evaluate(() => window.pending.pop()())
        await rows.nth(failed ? 0 : 1).waitFor()
        await page.locator('#app[aria-busy=false]').waitFor()
        assert.equal(await rows.count(), failed ? 1 : 2)
        assert.equal(await progress.count(), 0)
    })
}

for (const {failure, reload} of cartesian({
    failure: [
        {method: 'getContext', message: 'Canvas unavailable'},
        {method: 'setTransform', message: 'Canvas transform unavailable'},
    ],
    reload: ['click', 'Enter'],
})) {
    test(`a startup failure replaces the pending state and offers a working reload [${failure.method}, ${reload}]`, async t => {
        const page = await editor(t)
        await page.addInitScript(({method, message}) => {
            if (sessionStorage.failOnce) {
                sessionStorage.removeItem('failOnce')
                window.reportError = error => window.failure = error.message
                const target = method === 'getContext' ? HTMLCanvasElement : CanvasRenderingContext2D
                target.prototype[method] = () => {
                    throw new Error(message)
                }
            }
        }, failure)

        await page.evaluate(() => sessionStorage.setItem('failOnce', 'yes'))
        await page.reload()
        await page.getByRole('alert').waitFor()
        assert.equal(await page.evaluate(() => window.failure), failure.message)
        assert.equal(await page.getByRole('progressbar').count(), 0)
        const button = page.getByRole('button', {name: 'Reload'})
        if (reload === 'click') {
            await button.click()
        } else {
            await button.press(reload)
        }

        await page.locator('#app[aria-busy=false] .welcome').waitFor()
    })
}
