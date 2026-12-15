const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, setWidth, setZoom} = require('../test-support/editor.cjs')

const firstMissByWidth = [
    {zoom: 50, miss: {1: 7, 2: 7, 4: 7}},
    {zoom: 100, miss: {1: 7, 2: 7, 4: 7}},
    {zoom: 200, miss: {1: 7, 2: 7, 4: 7}},
    {zoom: 400, miss: {1: 7, 2: 7, 4: 9}},
    {zoom: 800, miss: {1: 7, 2: 9, 4: 17}},
]

for (const {view, width, pattern} of cartesian({
    view: firstMissByWidth,
    width: [1, 2, 4],
    pattern: ['Solid', 'Dashed', 'Dotted'],
})) {
    test(`${pattern} line start on paper and over a fill [${view.zoom}%, ${width}px]`, async t => {
        const page = await editor(t)
        const selected = page.locator('.canvas-objects button[aria-pressed=true]')
        await setZoom(page, view.zoom)
        await page.keyboard.press('r')
        await page.getByRole('button', {name: 'Fill Sky'}).click()
        await drag(page, [360, 330], [700, 470])
        const cutoff = view.miss[width]
        for (const {y, miss, underneath} of [
            {y: 240, miss: cutoff, underneath: []},
            {y: 400, miss: Math.ceil(cutoff / 2), underneath: ['Rectangle']},
        ]) {
            await page.keyboard.press('l')
            await setWidth(page, width)
            await page.getByRole('button', {name: pattern, exact: true}).click()
            await drag(page, [460, y], [780, y])
            await page.keyboard.press('Escape')
            await page.mouse.click(460 - miss, y)
            assert.deepEqual(await selected.allInnerTexts(), underneath)
            await page.keyboard.press('Escape')
            await page.mouse.click(460 - (miss - 1), y)
            assert.deepEqual(await selected.allInnerTexts(), ['Line'])
        }
    })
}
