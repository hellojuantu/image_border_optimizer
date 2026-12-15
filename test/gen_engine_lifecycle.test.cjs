const {test} = require('node:test')
const assert = require('node:assert/strict')
const {openRuntime} = require('../test-support/runtime.cjs')
const {cartesian} = require('../test-support/cartesian.cjs')

test('only one scene may start, including while the first is restoring', async t => {
    const page = await openRuntime(t)
    const events = await page.evaluate(async () => {
        const {GenOptimizer, GenScene} = await import('/index.js')
        const engine = new GenOptimizer(document.querySelector('canvas'))
        const first = new GenScene(engine)
        const next = new GenScene(engine)
        const gate = Promise.withResolvers()
        const calls = []
        first.restore = () => gate.promise
        first.draw = () => calls.push('first')
        next.restore = () => calls.push('replacement')
        const start = engine.runWithScene(first)
        const replace = () => engine.runWithScene(next).catch(error => calls.push(error.message))
        await replace()
        gate.resolve()
        await start
        engine.requestDraw()
        await replace()
        await new Promise(requestAnimationFrame)
        engine.destroy()
        await replace()
        return calls
    })

    assert.deepEqual(events, ['Scene already started', 'first', 'Scene already started', 'first', 'Engine destroyed'])
})

test('failed startup releases the scene, input and frames without masking the failure', async t => {
    const page = await openRuntime(t)
    const result = await page.evaluate(async () => {
        const {GenOptimizer, GenScene} = await import('/index.js')
        const canvas = document.querySelector('canvas')
        const calls = []
        for (const stage of ['restore', 'draw']) {
            const engine = new GenOptimizer(canvas)
            const scene = new GenScene(engine)
            scene.listen(document, 'ping', () => calls.push('leaked'))
            const fail = () => {
                engine.requestDraw()
                throw new Error(stage)
            }

            scene[stage] = stage === 'restore' ? async () => fail() : fail
            await engine.runWithScene(scene).catch(error => calls.push(error.message))
            calls.push(scene.lifetime.signal.aborted && !engine.scene && engine.frame == null && !canvas.hasAttribute('tabindex'))
            document.dispatchEvent(new Event('ping'))
            await new Promise(requestAnimationFrame)
        }

        return calls
    })

    assert.deepEqual(result, ['restore', true, 'draw', true])
})

for (const stage of ['update', 'draw']) {
    test('destroy during ' + stage + ' stops the current frame', async t => {
        const page = await openRuntime(t)
        const result = await page.evaluate(async stage => {
            const {GenOptimizer, GenScene} = await import('/index.js')
            const engine = new GenOptimizer(document.querySelector('canvas'))
            const scene = new GenScene(engine)
            await engine.runWithScene(scene)
            const calls = []
            for (const method of ['update', 'draw', 'afterDraw', 'afterFrame']) {
                scene[method] = () => {
                    calls.push(method)
                    if (stage === method) {
                        engine.requestDraw()
                        engine.destroy()
                    }
                }
            }

            engine.requestDraw()
            await new Promise(requestAnimationFrame)
            await new Promise(requestAnimationFrame)
            return calls
        }, stage)

        assert.deepEqual(result, stage === 'update' ? ['update'] : ['update', 'draw'])
    })
}

test('startup and cleanup errors both reach the caller and input stays closed', async t => {
    const page = await openRuntime(t)
    const result = await page.evaluate(async () => {
        const {GenOptimizer, GenScene} = await import('/index.js')
        const engine = new GenOptimizer(document.querySelector('canvas'))
        const scene = new GenScene(engine)
        scene.restore = () => {
            throw new Error('restore')
        }

        scene.bindComponent('broken', {
            unmount() {
                throw new Error('cleanup')
            },
        })

        const errors = await engine.runWithScene(scene).catch(error => error.errors.map(issue => issue.message))
        for (const attach of [() => engine.registerPointer(() => 0), () => engine.registerAction('k', () => 0)]) {
            try {
                attach()
            } catch (error) {
                errors.push(error.message)
            }
        }

        return errors
    })

    assert.deepEqual(result, ['restore', 'cleanup', 'Engine destroyed', 'Engine destroyed'])
})

test('teardown stops sibling elements and cancels a pointer press during focus', async t => {
    const page = await openRuntime(t)
    await page.evaluate(async () => {
        const {GenOptimizer, GenScene} = await import('/index.js')
        for (const phase of ['update', 'draw']) {
            const engine = new GenOptimizer(document.createElement('canvas'))
            const scene = new GenScene(engine)
            scene.elements.push({update() {}, draw() {}, [phase]: () => engine.destroy()}, {
                [phase]: () => document.querySelector('output').append(phase),
                ...phase === 'draw' && {update() {}},
            })

            await engine.runWithScene(scene)
        }

        const canvas = document.querySelector('canvas')
        const engine = new GenOptimizer(canvas)
        await engine.runWithScene(new GenScene(engine))
        canvas.addEventListener('focus', () => engine.destroy())
        canvas.addEventListener('pointerdown', () => document.querySelector('output').append(String(engine.drawing)))
    })

    await page.locator('canvas').click()
    assert.equal(await page.locator('output').textContent(), 'false')
})

test('scene listeners honor capture, once and lifetime for both options and boolean callers', async t => {
    const page = await openRuntime(t)
    const events = await page.evaluate(async () => {
        const {GenOptimizer, GenScene} = await import('/index.js')
        const canvas = document.querySelector('canvas')
        const engine = new GenOptimizer(canvas)
        const scene = new GenScene(engine)
        const calls = []
        scene.listen(document, 'ping', () => calls.push('bubble'), {capture: false, once: true})
        scene.listen(document, 'ping', () => calls.push('capture'), true)
        scene.listen(canvas, 'ping', () => calls.push('target'))
        const ping = () => canvas.dispatchEvent(new Event('ping', {bubbles: true}))
        ping()
        ping()
        scene.unmount()
        ping()
        engine.destroy()
        return calls
    })

    assert.deepEqual(events, ['capture', 'target', 'bubble', 'capture', 'target'])
})

for (const {ownerType, abortedAtRegistration} of cartesian({
    ownerType: ['scene', 'component'],
    abortedAtRegistration: [false, true],
})) {
    test(`${ownerType} listeners respect both lifetimes with caller already aborted=${abortedAtRegistration}`, () => {
        const {GenScene, GenComponent} = require('@inktack/gen-optimizer')
        const scene = ownerType === 'scene'
        const owner = scene ? new GenScene({}) : new GenComponent().buildWith()
        const target = new EventTarget()
        const first = new AbortController()
        const second = new AbortController()
        const seen = []
        if (abortedAtRegistration) {
            first.abort()
        }

        owner.listen(target, 'ping', () => seen.push(1), {signal: first.signal})
        owner.listen(target, 'ping', () => seen.push(2), {signal: second.signal})
        target.dispatchEvent(new Event('ping'))
        first.abort()
        target.dispatchEvent(new Event('ping'))
        owner.unmount()
        target.dispatchEvent(new Event('ping'))
        assert.deepEqual(seen, abortedAtRegistration ? [2, 2] : [1, 2, 2])
        assert.equal(second.signal.aborted, false)
    })
}
