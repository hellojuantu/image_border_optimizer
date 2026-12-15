const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag} = require('../test-support/editor.cjs')

for (const {edit, finish} of cartesian({
    edit: [{key: 'Delete', layers: ['Rectangle']}, {key: 'Control+d', layers: ['Arrow', 'Rectangle', 'Arrow']}],
    finish: ['reload', 'undo'],
})) {
    test(`reordering and ${edit.key} during a middle-button pan survive ${finish} independently`, async t => {
        const page = await editor(t, null, {platform: 'Win32'})
        const rows = page.locator('.canvas-objects button')
        await page.keyboard.press('r')
        await drag(page, [330, 210], [490, 365])
        await page.keyboard.press('a')
        await drag(page, [235, 265], [625, 320])
        await page.mouse.move(600, 420)
        await page.mouse.down({button: 'middle'})
        await page.mouse.move(660, 445)
        await page.keyboard.press('Control+BracketLeft')
        assert.deepEqual(await rows.allInnerTexts(), ['Rectangle', 'Arrow'])
        await page.keyboard.press(edit.key)
        assert.deepEqual(await rows.allInnerTexts(), edit.layers)
        assert.equal(await page.locator('.panning').count(), 1)
        if (finish === 'reload') {
            await page.reload()
            await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
            assert.deepEqual(await rows.allInnerTexts(), edit.layers)
        } else {
            await page.mouse.up({button: 'middle'})
            await page.keyboard.press('Control+z')
            assert.deepEqual(await rows.allInnerTexts(), ['Rectangle', 'Arrow'])
            await page.keyboard.press('Control+z')
            assert.deepEqual(await rows.allInnerTexts(), ['Arrow', 'Rectangle'])
        }
    })
}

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

for (const {zoom, tool} of cartesian({zoom: [false, true], tool: ['r', 'o']})) {
    test(`wheel frames reuse the previous layers and keep the next edit [zoom=${zoom}, tool=${tool}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(tool)
        await drag(page, [300, 220], [420, 310])
        const captures = await page.evaluate(async zoom => {
            const frame = () => new Promise(resolve => requestAnimationFrame(resolve))
            const canvas = document.getElementById('id-canvas')
            await frame()
            await frame()
            let count = 0
            const stringify = JSON.stringify
            JSON.stringify = function (value, ...args) {
                if (Array.isArray(value?.layers)) {
                    count++
                }

                return stringify(value, ...args)
            }

            try {
                for (const deltaY of [100, -50, 100]) {
                    canvas.dispatchEvent(new WheelEvent('wheel', {bubbles: true, ctrlKey: zoom, deltaY, clientX: 440, clientY: 300}))
                    await frame()
                }
            } finally {
                JSON.stringify = stringify
            }

            return count
        }, zoom)

        assert.equal(captures, 0)
        await page.keyboard.press('Control+d')
        const rows = page.locator('.canvas-objects button')
        await rows.nth(1).waitFor({state: 'attached'})
        await page.keyboard.press('Control+z')
        assert.equal(await rows.count(), 1)
        await page.reload()
        await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
        assert.equal(await rows.count(), 1)
    })
}
