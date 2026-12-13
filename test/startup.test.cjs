const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor} = require('../test-support/editor.cjs')

test('slow startup keeps the loading line visible while the editor restores images', async t => {
    const page = await editor(t)
    await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
    await page.locator('.layer-label').waitFor()

    await page.addInitScript(() => {
        const decode = Image.prototype.decode
        const hold = new Promise(resolve => window.resumeImages = resolve)
        Image.prototype.decode = async function() {
            await hold
            return decode.call(this)
        }
    })

    const scripts = Promise.withResolvers()
    await page.route('**/*.js', async route => {
        await scripts.promise
        await route.fallback()
    })

    await page.reload({waitUntil: 'commit'})
    function lineVisible() {
        const workspace = document.getElementById('workspace')
        if (!workspace) {
            return false
        }

        const line = getComputedStyle(workspace, '::before')
        return line.content !== 'none' && line.opacity === '1' && parseFloat(line.height) > 0
    }

    try {
        await page.waitForFunction(lineVisible)
    } finally {
        scripts.resolve()
    }

    const progress = page.getByRole('progressbar', {name: 'Opening InkTack'})
    await progress.waitFor({state: 'attached'})
    assert.ok(await page.evaluate(lineVisible))
    assert.equal(await page.getByRole('button', {name: 'Main menu'}).count(), 0)
    await page.evaluate(() => window.resumeImages())
    await page.getByRole('button', {name: 'Main menu'}).waitFor()
    assert.equal(await page.evaluate(lineVisible), false)
    assert.equal(await progress.count(), 0)
})
