const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag, setZoom} = require('../test-support/editor.cjs')

const touch = {isMobile: true, hasTouch: true}
const tap = (page, name) => page.getByRole('button', {name, exact: true}).tap()

for (const {width, colorScheme} of cartesian({
    width: [550, 700, 844, 960],
    colorScheme: ['light', 'dark'],
})) {
    test(`compact tools stay full sized and zoom shares the control background [${width}, ${colorScheme}]`, async t => {
        const page = await editor(t, null, {...touch, viewport: {width, height: 390}, colorScheme})
        const tools = page.getByRole('group', {name: 'Drawing tools'}).getByRole('button')
        assert.deepEqual(await tools.evaluateAll(nodes => nodes.map(node => node.clientWidth)), Array(12).fill(40))
        const background = node => getComputedStyle(node).backgroundColor
        assert.equal(await page.locator('#zoom-options').evaluate(background), 'rgba(0, 0, 0, 0)')
        assert.equal(await page.locator('#app').evaluate(background), await page.locator('.board').evaluate(background))
    })
}

for (const {screen: [width, height], name} of cartesian({
    screen: [[390, 844], [844, 390]],
    name: ['Hex color', 'URL'],
})) {
    test(`compact ${name} input uses 16px text [${width}×${height}]`, async t => {
        const page = await editor(t, null, {...touch, viewport: {width, height}})
        if (name === 'URL') {
            await page.locator('#layer-upload').setInputFiles('test/fixtures/tile.png')
            await tap(page, 'Properties')
            await tap(page, 'Add link')
        } else {
            await tap(page, 'Rectangle')
            await tap(page, 'Properties')
            await tap(page, 'Stroke color')
        }

        const input = page.getByRole('textbox', {name})
        await input.tap()
        assert.equal(await input.evaluate(node => getComputedStyle(node).fontSize), '16px')
    })
}

for (const {width, height} of cartesian({width: [701, 930], height: [600, 1024]})) {
    test(`tablet layer and alignment controls fit four touch targets per row [${width}×${height}]`, async t => {
        const page = await editor(t, null, {...touch, viewport: {width, height}})
        for (const x of [90, 180, 260]) {
            await page.keyboard.press('r')
            await drag(page, [x, 180], [x + 60, 240])
        }

        await page.keyboard.press('Control+a')
        for (const name of ['Layers', 'Horizontal arrangement', 'Vertical arrangement', 'Actions']) {
            const buttons = page.getByRole('group', {name, exact: true}).getByRole('button')
            const boxes = await buttons.evaluateAll(nodes => nodes.map(node => node.getBoundingClientRect()))
            assert.equal(boxes.length, 4, name)
            assert.ok(boxes.every(box => box.y === boxes[0].y && box.width === 40 && box.height === 40), name)
        }
    })
}

for (const {zoom, width} of cartesian({zoom: [100, 150], width: [930, 1280]})) {
    test(`long desktop text pans to either end without scrolling the canvas [${width}, ${zoom}%]`, async t => {
        const page = await editor(t, null, {viewport: {width, height: 720}})
        await setZoom(page, zoom)
        await page.mouse.dblclick(450, 250)
        const text = 'M'.repeat(150)
        await page.keyboard.insertText(text)
        for (const key of ['Home', 'End']) {
            await page.keyboard.press(key)
            await page.evaluate(() => new Promise(requestAnimationFrame))
            const canvas = await page.locator('#id-canvas').boundingBox()
            assert.deepEqual([canvas.x, canvas.y], [0, 0])
            assert.ok(await page.locator('#id-text').evaluate(input => {
                const caret = getSelection().getRangeAt(0).getBoundingClientRect()
                const area = document.querySelector('.center').getBoundingClientRect()
                return input === document.activeElement && caret.left >= area.left && caret.right <= area.right
            }))
        }

        await page.keyboard.press('Escape')
        const row = page.locator('.canvas-objects button')
        assert.equal(await row.innerText(), text)
        await page.keyboard.press('Control+z')
        assert.equal(await row.count(), 0)
    })
}
