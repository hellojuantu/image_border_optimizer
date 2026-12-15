const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../../../test-support/cartesian.cjs')
const {openRuntime} = require('../../../test-support/runtime.cjs')
const {mouseInput} = require('../../../test-support/editor.cjs')

for (const {capture, destination} of cartesian({
    capture: ['released', 'held'],
    destination: [
        {name: 'a neighboring canvas', id: 'b', x: 490, localX: 440},
        {name: 'an overlay', id: 'overlay', x: 400, localX: 350},
    ],
})) {
    test(`release over ${destination.name} with capture ${capture} uses the origin and stops on destruction`, async t => {
        const page = await openRuntime(t, `
            <style>canvas { position: absolute; left: 50px; top: 30px } #b { left: 450px }</style>
            <canvas id="a"></canvas><canvas id="b"></canvas>
            <div id="overlay" style="position: absolute; left: 370px; top: 60px; width: 60px; height: 60px"></div>
        `)

        await page.evaluate(async capture => {
            const {GenOptimizer, GenScene} = await import('/index.js')
            window.events = []
            for (const canvas of document.querySelectorAll('canvas')) {
                const engine = new GenOptimizer(canvas)
                engine.registerPointer((event, action, point) => {
                    if (action === 'down' || action === 'up') {
                        window.events.push([canvas.id, event.target.id, event.type, point.x, point.y])
                    }
                })

                await engine.runWithScene(new GenScene(engine))
                if (canvas.id === 'a') {
                    if (capture === 'released') {
                        canvas.addEventListener('pointermove', event => canvas.releasePointerCapture(event.pointerId), {once: true})
                    }

                    window.destroyFirst = () => engine.destroy()
                }
            }
        }, capture)

        const held = capture === 'held'
        const target = held ? 'a' : destination.id
        const send = await mouseInput(page)
        await send('mousePressed', 80, 50)
        await send('mouseMoved', 130, 65)
        await send('mouseReleased', destination.x, 90)
        await send('mousePressed', 490, 90)
        await send('mouseReleased', 510, 120)
        await send('mousePressed', 90, 60)
        await page.evaluate(() => window.destroyFirst())
        await send('mouseReleased', 500, 90)
        assert.deepEqual(await page.evaluate(() => window.events), [
            ['a', 'a', 'pointerdown', 30, 20], ['a', target, 'pointerup', destination.localX, 60],
            ['b', 'b', 'pointerdown', 40, 60], ['b', 'b', 'pointerup', 60, 90],
            ['a', 'a', 'pointerdown', 40, 30],
        ])
    })
}

test('a missing pointerup falls back to mouseup or cancels once if both are lost', async t => {
    const page = await openRuntime(t)
    await page.evaluate(async () => {
        const {GenOptimizer, GenScene} = await import('/index.js')
        let releases = 0
        window.addEventListener('pointerup', event => {
            if (++releases <= 2) {
                event.stopImmediatePropagation()
            }
        }, true)

        window.addEventListener('mouseup', event => {
            if (releases === 2) {
                event.stopImmediatePropagation()
            }
        }, true)

        const engine = new GenOptimizer(document.querySelector('canvas'))
        window.ends = []
        engine.registerPointer((event, action) => {
            if (action === 'up') {
                window.ends.push(event.type)
            }
        })

        await engine.runWithScene(new GenScene(engine))
    })

    for (const count of [1, 2, 3]) {
        await page.mouse.move(40, 40)
        await page.mouse.down()
        await page.mouse.move(120, 90)
        await page.mouse.up()
        await page.waitForFunction(n => window.ends.length >= n, count, {timeout: 2000})
    }

    assert.deepEqual(await page.evaluate(() => window.ends), ['mouseup', 'lostpointercapture', 'pointerup'])
})
