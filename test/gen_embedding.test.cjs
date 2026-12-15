const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

function openPage(t) {
    return openRuntime(t, '<canvas id="a"></canvas><canvas id="b" tabindex="-1"></canvas><button>Host</button><input><textarea></textarea><output></output>')
}

for (const {key, tabIndex} of cartesian({
    key: ['k', 'K'],
    tabIndex: [-1, 0],
})) {
    test(`embedded shortcuts follow canvas focus and leave host controls alone [${key}, tabindex=${tabIndex}]`, async t => {
        const page = await openPage(t)
        await page.evaluate(async tabIndex => {
            document.querySelector('#b').tabIndex = tabIndex
            const {GenOptimizer} = await import('/index.js')
            for (const canvas of document.querySelectorAll('canvas')) {
                const engine = new GenOptimizer(canvas)
                engine.registerAction('k', phase => document.querySelector('output').append(canvas.id + phase + ' '))
                await engine.runWithScene({update() {}, draw() {}})
                document.querySelector('button').addEventListener('click', () => engine.destroy())
            }
        }, tabIndex)

        const output = page.locator('output')
        await page.keyboard.press(key)
        assert.equal(await output.textContent(), '')
        await page.keyboard.press('Tab')
        await page.keyboard.press(key)
        await page.locator('#b').click()
        await page.keyboard.press(key)
        await page.locator('#a').click()
        await page.keyboard.press(key)
        await page.keyboard.down(key)
        await page.locator('#b').focus()
        await page.keyboard.up(key)
        await page.getByRole('button').focus()
        await page.keyboard.press(key)
        assert.equal(await output.textContent(), 'adown aup bdown bup adown aup adown aup ')
        await page.getByRole('button').click()
        assert.equal(await page.locator('#a').getAttribute('tabindex'), null)
        assert.equal(await page.locator('#b').getAttribute('tabindex'), String(tabIndex))
        await page.locator('#b').click()
        await page.keyboard.press(key)
        assert.equal(await output.textContent(), 'adown aup bdown bup adown aup adown aup ')
    })
}

for (const {plain, wrapped} of cartesian({
    plain: [[50, 100], [150, 300]],
    wrapped: [[20, 30], [101, 51]],
})) {
    test(`resizing only changes the canvas unless a wrapper is supplied [${plain}, ${wrapped}]`, async t => {
        const page = await openPage(t)
        const sizes = await page.evaluate(async ({plain, wrapped}) => {
            const {GenOptimizer} = await import('/index.js')
            const canvas = document.querySelector('canvas')
            const engine = new GenOptimizer(canvas)
            const wrapper = document.createElement('div')
            const other = document.querySelector('#b')
            const wrappedEngine = new GenOptimizer(other, {wrapper})
            const size = node => [node.style.width, node.style.height]
            engine.updateCanvasHW(...plain)
            wrappedEngine.updateCanvasHW(...wrapped)
            return [size(document.body), size(canvas), size(wrapper), size(other)]
        }, {plain, wrapped})

        const css = ([height, width]) => [width + 'px', height + 'px']
        assert.deepEqual(sizes, [['', ''], css(plain), css(wrapped), css(wrapped)])
    })
}

for (const {wrapped, resolution} of cartesian({
    wrapped: [false, true],
    resolution: [{ratio: 1, pixels: [60, 40]}, {ratio: 1.33, pixels: [80, 53]}],
})) {
    test(`a detached canvas can be sized before insertion with wrapped=${wrapped} and ratio=${resolution.ratio}`, async t => {
        const page = await openPage(t)
        const size = await page.evaluate(async ({wrapped, ratio}) => {
            const {GenOptimizer} = await import('/index.js')
            const canvas = document.createElement('canvas')
            const wrapper = document.createElement('div')
            const options = wrapped ? {wrapper} : {}
            if (ratio !== 1) {
                options.pixelRatio = () => ratio
            }

            new GenOptimizer(canvas, options).updateCanvasHW(40, 60)
            const css = node => [node.style.width, node.style.height]
            return {pixels: [canvas.width, canvas.height], canvas: css(canvas), wrapper: css(wrapper)}
        }, {wrapped, ratio: resolution.ratio})

        assert.deepEqual(size.pixels, resolution.pixels)
        assert.deepEqual(size.canvas, ['60px', '40px'])
        assert.deepEqual(size.wrapper, wrapped ? ['60px', '40px'] : ['', ''])
    })
}

for (const {key, field} of cartesian({
    key: ['k', 'K'],
    field: ['input', 'textarea'],
})) {
    test(`a full-page editor can opt into window shortcuts without intercepting input [${key}, ${field}]`, async t => {
        const page = await openPage(t)
        await page.evaluate(async () => {
            const {GenOptimizer} = await import('/index.js')
            const engine = new GenOptimizer(document.querySelector('canvas'), {keyboardTarget: window})
            engine.registerAction('k', phase => document.querySelector('output').append(phase + ' '))
            await engine.runWithScene({update() {}, draw() {}})
        })

        await page.getByRole('button').press(key)
        await page.locator(field).press(key)
        assert.equal(await page.locator(field).inputValue(), key)
        await page.locator('#a').click()
        await page.keyboard.press(key)
        assert.equal(await page.locator('output').textContent(), 'down up down up ')
        assert.equal(await page.locator('#a').getAttribute('tabindex'), null)
    })
}
