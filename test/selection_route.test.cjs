const {test} = require('node:test')
const assert = require('node:assert/strict')
const {editor, choose, drag, boardPanel} = require('../test-support/editor.cjs')
const {cartesian} = require('../test-support/cartesian.cjs')

for (const {route, grouped, mixed} of cartesian({
    route: ['Straight', 'Elbow', 'Loopback'],
    grouped: [true, false],
    mixed: [true, false],
})) {
    test(`route changes apply only to selected arrows [${route}, grouped=${grouped}, mixed=${mixed}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [300, 170], [410, 410])
        const initial = route === 'Elbow' ? 'Loopback' : 'Elbow'
        for (const y of [210, 350]) {
            await page.keyboard.press('a')
            const useTarget = mixed && y === 350
            await choose(page, 'Route', useTarget ? route : initial)
            await drag(page, [410, y], [660, y + 40])
        }

        await page.keyboard.press('Control+a')
        if (grouped) {
            await page.keyboard.press('Control+g')
        }

        const before = (await boardPanel(page)).layers
        const field = page.getByRole('combobox', {name: 'Route', exact: true})
        assert.equal(await field.count(), 1)
        assert.equal(await field.innerText(), mixed ? 'Mixed' : initial)
        await choose(page, 'Route', route)
        const after = (await boardPanel(page)).layers
        assert.deepEqual(after[2], before[2])
        for (const index of [0, 1]) {
            assert.equal(after[index].route, route)
            assert.ok(before[index].fromBinding)
            assert.deepEqual(after[index].fromBinding, before[index].fromBinding)
        }

        await page.keyboard.press('Control+z')
        assert.deepEqual((await boardPanel(page)).layers, before)
        await page.keyboard.press('Control+Shift+z')
        assert.deepEqual((await boardPanel(page)).layers, after)
    })
}
