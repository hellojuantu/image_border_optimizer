const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag} = require('../test-support/editor.cjs')

for (const {zoomCase, persisted} of cartesian({
    zoomCase: [
        {direction: 'in', sampled: 156, undone: 195, hidden: 244},
        {direction: 'out', sampled: 64, undone: 51, hidden: 41},
    ],
    persisted: [true, false],
})) {
    test(`continuous zoom ${zoomCase.direction} shares draft writes and pending views yield to undo and pagehide with persisted=${persisted}`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [350, 180], [460, 260])
        await page.clock.install({time: new Date('2026-01-01T00:00:00Z')})
        await page.clock.pauseAt(new Date('2026-01-01T00:00:01Z'))
        await page.evaluate(() => {
            const put = IDBObjectStore.prototype.put
            window.writes = []
            IDBObjectStore.prototype.put = function (data, key) {
                const panel = data
                window.writes.push([panel.view.zoom, panel.layers.length])
                return put.call(this, data, key)
            }
        })

        const {direction, sampled, undone, hidden} = zoomCase
        const zoom = () => page.evaluate(value => document.querySelector(`[data-zoom="${value}"]`).click(), direction)
        const writes = () => page.evaluate(() => window.writes)
        await zoom()
        await zoom()
        await page.clock.runFor(250)
        assert.deepEqual(await writes(), [[sampled, 1]])
        await zoom()
        await page.evaluate(() => document.querySelector('[data-history="undo"]').click())
        assert.deepEqual(await writes(), [[sampled, 1], [undone, 0]])
        await zoom()
        await page.evaluate(persisted => window.dispatchEvent(new PageTransitionEvent('pagehide', {persisted})), persisted)
        assert.deepEqual(await writes(), [[sampled, 1], [undone, 0], [hidden, 0]])
        await page.clock.runFor(250)
        assert.equal((await writes()).length, 3)
    })
}
