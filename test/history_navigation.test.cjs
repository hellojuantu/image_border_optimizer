const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, drag} = require('../test-support/editor.cjs')

test('continuous zoom shares draft writes and pending views yield to undo and pagehide', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [350, 180], [460, 260])
    await page.clock.install({time: new Date('2026-01-01T00:00:00Z')})
    await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'))
    await page.evaluate(() => {
        const put = IDBObjectStore.prototype.put
        window.writes = []
        IDBObjectStore.prototype.put = function (data, key) {
            const panel = data.panels[data.index]
            window.writes.push([panel.view.zoom, panel.layers.length])
            return put.call(this, data, key)
        }
    })

    const zoom = () => page.evaluate(() => document.querySelector('[data-zoom="in"]').click())
    const writes = () => page.evaluate(() => window.writes)
    await zoom()
    await zoom()
    await page.clock.runFor(250)
    assert.deepEqual(await writes(), [[156, 1]])
    await zoom()
    await page.evaluate(() => document.querySelector('[data-history="undo"]').click())
    assert.deepEqual(await writes(), [[156, 1], [195, 0]])
    await zoom()
    await page.evaluate(() => window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted: true})))
    assert.deepEqual(await writes(), [[156, 1], [195, 0], [244, 0]])
    await page.clock.runFor(250)
    assert.equal((await writes()).length, 3)
})
