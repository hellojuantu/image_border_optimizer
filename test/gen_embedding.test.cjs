const {test} = require('node:test')
const assert = require('node:assert/strict')
const {openRuntime} = require('../test-support/runtime.cjs')

function openPage(t) {
    return openRuntime(t, '<canvas id="a"></canvas><canvas id="b" tabindex="-1"></canvas><button>Host</button><input><output></output>')
}

test('embedded shortcuts follow canvas focus and leave host controls alone', async t => {
    const page = await openPage(t)
    await page.evaluate(async () => {
        const {GenOptimizer} = await import('/index.js')
        for (const canvas of document.querySelectorAll('canvas')) {
            const engine = new GenOptimizer(canvas)
            engine.registerAction('k', phase => document.querySelector('output').append(canvas.id + phase + ' '))
            await engine.runWithScene({update() {}, draw() {}})
            document.querySelector('button').addEventListener('click', () => engine.destroy())
        }
    })

    const output = page.locator('output')
    await page.keyboard.press('k')
    assert.equal(await output.textContent(), '')
    await page.keyboard.press('Tab')
    await page.keyboard.press('k')
    await page.locator('#b').click()
    await page.keyboard.press('k')
    await page.locator('#a').click()
    await page.keyboard.press('k')
    await page.keyboard.down('k')
    await page.locator('#b').focus()
    await page.keyboard.up('k')
    await page.getByRole('button').focus()
    await page.keyboard.press('k')
    assert.equal(await output.textContent(), 'adown aup bdown bup adown aup adown aup ')
    await page.getByRole('button').click()
    assert.equal(await page.locator('#a').getAttribute('tabindex'), null)
    assert.equal(await page.locator('#b').getAttribute('tabindex'), '-1')
    await page.locator('#b').click()
    await page.keyboard.press('k')
    assert.equal(await output.textContent(), 'adown aup bdown bup adown aup adown aup ')
})

test('resizing only changes the canvas unless a wrapper is supplied', async t => {
    const page = await openPage(t)
    const sizes = await page.evaluate(async () => {
        const {GenOptimizer} = await import('/index.js')
        const canvas = document.querySelector('canvas')
        const engine = new GenOptimizer(canvas)
        const wrapper = document.createElement('div')
        const wrapped = new GenOptimizer(document.querySelector('#b'), {wrapper})
        const size = node => [node.style.width, node.style.height]
        engine.updateCanvasHW(50, 100)
        wrapped.updateCanvasHW(20, 30)
        return [size(document.body), size(canvas), size(wrapper)]
    })

    assert.deepEqual(sizes, [['', ''], ['100px', '50px'], ['30px', '20px']])
})

test('a detached canvas can be sized before insertion', async t => {
    const page = await openPage(t)
    const size = await page.evaluate(async () => {
        const {GenOptimizer} = await import('/index.js')
        const canvas = document.createElement('canvas')
        new GenOptimizer(canvas).updateCanvasHW(40, 60)
        return [canvas.width, canvas.height]
    })

    assert.deepEqual(size, [60, 40])
})

test('a full-page editor can opt into window shortcuts without intercepting input', async t => {
    const page = await openPage(t)
    await page.evaluate(async () => {
        const {GenOptimizer} = await import('/index.js')
        const engine = new GenOptimizer(document.querySelector('canvas'), {keyboardTarget: window})
        engine.registerAction('k', phase => document.querySelector('output').append(phase + ' '))
        await engine.runWithScene({update() {}, draw() {}})
    })

    await page.getByRole('button').press('k')
    await page.locator('input').press('k')
    await page.locator('#a').click()
    await page.keyboard.press('k')
    assert.equal(await page.locator('output').textContent(), 'down up down up ')
    assert.equal(await page.locator('#a').getAttribute('tabindex'), null)
})
