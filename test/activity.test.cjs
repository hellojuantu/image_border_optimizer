const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor} = require('../test-support/editor.cjs')

test('the editor stays busy until the last overlapping image operation finishes', async t => {
    const page = await editor(t, () => {
        const decode = Image.prototype.decode
        window.pending = []
        Image.prototype.decode = function() {
            return new Promise(resolve => window.pending.push(() => resolve(decode.call(this))))
        }
    })

    const input = page.locator('#layer-upload')
    await input.setInputFiles('test/fixtures/tile.png')
    await input.setInputFiles('test/fixtures/tile.png')
    await page.waitForFunction(() => window.pending.length === 2)
    const progress = page.getByRole('progressbar', {name: 'Importing images'})
    await progress.waitFor()
    await page.evaluate(() => window.pending.pop()())
    await page.locator('.canvas-objects button').waitFor()
    assert.equal(await page.locator('#app').getAttribute('aria-busy'), 'true')
    assert.ok(await progress.isVisible())
    await page.evaluate(() => window.pending.pop()())
    await page.locator('.canvas-objects button').nth(1).waitFor()
    await page.locator('#app[aria-busy=false]').waitFor()
    assert.equal(await progress.count(), 0)
})

test('a startup failure replaces the pending state and offers a working reload', async t => {
    const page = await editor(t)
    await page.addInitScript(() => {
        if (sessionStorage.failOnce) {
            sessionStorage.removeItem('failOnce')
            window.reportError = error => window.failure = error.message
            HTMLCanvasElement.prototype.getContext = () => {
                throw new Error('Canvas unavailable')
            }
        }
    })

    await page.evaluate(() => sessionStorage.setItem('failOnce', 'yes'))
    await page.reload()
    await page.getByRole('alert').waitFor()
    assert.equal(await page.evaluate(() => window.failure), 'Canvas unavailable')
    assert.equal(await page.getByRole('progressbar').count(), 0)
    await page.getByRole('button', {name: 'Reload'}).click()
    await page.locator('#app[aria-busy=false] .welcome').waitFor()
})
