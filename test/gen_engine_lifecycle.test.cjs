const {test} = require('node:test')
const assert = require('node:assert/strict')
const {openRuntime} = require('../test-support/runtime.cjs')
const {cartesian} = require('../test-support/cartesian.cjs')

for (const {retry, ratio} of cartesian({
    retry: ['replacement', 'same scene'],
    ratio: [1, 2],
})) {
    test(`only one scene may start, including while the first is restoring [${retry}, ${ratio}×]`, async t => {
        const page = await openRuntime(t)
        const events = await page.evaluate(async ({retry, ratio}) => {
            const {GenOptimizer, GenScene} = await import('/index.js')
            let resolution = 1
            const engine = new GenOptimizer(document.querySelector('canvas'), {pixelRatio: () => resolution})
            const first = new GenScene(engine)
            const next = new GenScene(engine)
            const gate = Promise.withResolvers()
            const calls = []
            first.restore = () => gate.promise
            first.draw = () => calls.push('first')
            first.onResolutionChange = () => calls.push('resolution')
            next.restore = () => calls.push('replacement')
            const start = engine.runWithScene(first)
            first.restore = () => calls.push('restarted')
            resolution = ratio
            engine.applyResolution()
            const candidate = retry === 'replacement' ? next : first
            const replace = () => engine.runWithScene(candidate).catch(error => calls.push(error.message))
            await replace()
            gate.resolve()
            await start
            engine.requestDraw()
            await replace()
            await new Promise(requestAnimationFrame)
            engine.destroy()
            await replace()
            return calls
        }, {retry, ratio})

        const resized = ratio === 2 ? ['resolution'] : []
        assert.deepEqual(events, ['Scene already started', ...resized, 'first', 'Scene already started', 'first', 'Engine destroyed'])
    })
}

for (const {stages, tabIndex} of cartesian({
    stages: [['restore', 'draw'], ['draw', 'restore']],
    tabIndex: [null, '-1'],
})) {
    test(`failed startup releases the scene, input and frames without masking the failure [${stages.join(' then ')}, tabindex=${tabIndex}]`, async t => {
        const page = await openRuntime(t)
        const result = await page.evaluate(async ({stages, tabIndex}) => {
            const {GenOptimizer, GenScene} = await import('/index.js')
            const canvas = document.querySelector('canvas')
            if (tabIndex !== null) {
                canvas.setAttribute('tabindex', tabIndex)
            }

            const calls = []
            for (const stage of stages) {
                const engine = new GenOptimizer(canvas)
                const scene = new GenScene(engine)
                scene.listen(document, 'ping', () => calls.push('leaked'))
                const fail = () => {
                    engine.requestDraw()
                    throw new Error(stage)
                }

                scene[stage] = stage === 'restore' ? async () => fail() : fail
                await engine.runWithScene(scene).catch(error => calls.push(error.message))
                calls.push(scene.lifetime.signal.aborted && !engine.scene && engine.frame == null, canvas.getAttribute('tabindex'))
                document.dispatchEvent(new Event('ping'))
                await new Promise(requestAnimationFrame)
            }

            return calls
        }, {stages, tabIndex})

        assert.deepEqual(result, stages.flatMap(stage => [stage, true, tabIndex]))
    })
}

for (const {stage, trigger} of cartesian({
    stage: ['update', 'draw'],
    trigger: ['requestDraw', 'keydown'],
})) {
    test(`destroy during ${stage} stops the current frame [${trigger}]`, async t => {
        const page = await openRuntime(t)
        const result = await page.evaluate(async ({stage, trigger}) => {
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

            if (trigger === 'keydown') {
                engine.registerAction('k', action => calls.push(action))
                engine.canvas.dispatchEvent(new KeyboardEvent('keydown', {key: 'k'}))
            } else {
                engine.requestDraw()
            }

            await new Promise(requestAnimationFrame)
            await new Promise(requestAnimationFrame)
            return calls
        }, {stage, trigger})

        const frame = stage === 'update' ? ['update'] : ['update', 'draw']
        assert.deepEqual(result, trigger === 'keydown' ? ['down', ...frame] : frame)
    })
}

for (const {stage, cleanup} of cartesian({
    stage: ['restore', 'draw'],
    cleanup: ['component', 'scene'],
})) {
    test(`startup and cleanup errors both reach the caller and input stays closed [${stage}, ${cleanup}]`, async t => {
        const page = await openRuntime(t)
        const result = await page.evaluate(async ({stage, cleanup}) => {
            const {GenOptimizer, GenScene} = await import('/index.js')
            const engine = new GenOptimizer(document.querySelector('canvas'))
            const scene = new GenScene(engine)
            scene[stage] = () => {
                throw new Error(stage)
            }

            const failCleanup = () => {
                throw new Error('cleanup')
            }

            if (cleanup === 'component') {
                scene.bindComponent('broken', {unmount: failCleanup})
            } else {
                scene.unmount = failCleanup
            }

            const errors = await engine.runWithScene(scene).catch(error => error.errors.map(issue => issue.message))
            for (const attach of [() => engine.registerPointer(() => 0), () => engine.registerAction('k', () => 0)]) {
                try {
                    attach()
                } catch (error) {
                    errors.push(error.message)
                }
            }

            return errors
        }, {stage, cleanup})

        assert.deepEqual(result, [stage, 'cleanup', 'Engine destroyed', 'Engine destroyed'])
    })
}

for (const {phase, frame} of cartesian({
    phase: ['update', 'draw'],
    frame: ['startup', 'requested'],
})) {
    test(`teardown stops sibling elements and cancels a pointer press during focus [siblings, ${phase}, ${frame}]`, async t => {
        const page = await openRuntime(t)
        const calls = await page.evaluate(async ({phase, frame}) => {
            const {GenOptimizer, GenScene} = await import('/index.js')
            const engine = new GenOptimizer(document.createElement('canvas'))
            const scene = new GenScene(engine)
            if (frame === 'requested') {
                await engine.runWithScene(scene)
            }

            const calls = []
            scene.elements.push({
                update() {},
                draw() {},
                [phase]() {
                    calls.push('destroy')
                    engine.destroy()
                },
            }, {
                [phase]: () => calls.push('sibling'),
                ...phase === 'draw' && {update() {}},
            })

            if (frame === 'startup') {
                await engine.runWithScene(scene)
            } else {
                engine.requestDraw()
                await new Promise(requestAnimationFrame)
            }

            return calls
        }, {phase, frame})

        assert.deepEqual(calls, ['destroy'])
    })
}

for (const {keyboard, focusEvent} of cartesian({
    keyboard: ['canvas', 'document'],
    focusEvent: [
        {canvas: 'focus', document: 'blur'},
        {canvas: 'focusin', document: 'focusout'},
    ],
})) {
    test(`teardown stops sibling elements and cancels a pointer press during focus [pointer, ${keyboard}, ${focusEvent[keyboard]}]`, async t => {
        const page = await openRuntime(t)
        await page.evaluate(async ({keyboard, event}) => {
            const {GenOptimizer, GenScene} = await import('/index.js')
            const canvas = document.querySelector('canvas')
            const keyboardTarget = keyboard === 'canvas' ? canvas : document
            const engine = new GenOptimizer(canvas, {keyboardTarget})
            await engine.runWithScene(new GenScene(engine))
            const target = keyboardTarget === canvas ? canvas : document.querySelector('button')
            if (target !== canvas) {
                target.focus()
            }

            target.addEventListener(event, () => engine.destroy())
            canvas.addEventListener('pointerdown', () => document.querySelector('output').append(String(engine.drawing)))
        }, {keyboard, event: focusEvent[keyboard]})

        await page.locator('canvas').click()
        assert.equal(await page.locator('output').textContent(), 'false')
    })
}

for (const {capture, once} of cartesian({
    capture: [true, false],
    once: [true, false],
})) {
    test(`scene listeners honor capture, once and lifetime for both options and boolean callers [capture=${capture}, once=${once}]`, async t => {
        const page = await openRuntime(t)
        const events = await page.evaluate(async ({capture, once}) => {
            const {GenOptimizer, GenScene} = await import('/index.js')
            const canvas = document.querySelector('canvas')
            const engine = new GenOptimizer(canvas)
            const scene = new GenScene(engine)
            const calls = []
            scene.listen(document, 'ping', () => calls.push('bubble'), {capture: false, once})
            scene.listen(document, 'ping', () => calls.push('boolean'), capture)
            scene.listen(canvas, 'ping', () => calls.push('target'))
            const ping = () => canvas.dispatchEvent(new Event('ping', {bubbles: true}))
            ping()
            ping()
            scene.unmount()
            ping()
            engine.destroy()
            return calls
        }, {capture, once})

        const first = capture ? ['boolean', 'target', 'bubble'] : ['target', 'bubble', 'boolean']
        const second = once ? first.filter(call => call !== 'bubble') : first
        assert.deepEqual(events, [...first, ...second])
    })
}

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

for (const {first, second} of cartesian({
    first: ['view', 'edit'],
    second: ['view', 'edit'],
})) {
    test(`a frame can reuse layers only if all requests change the view [${first}, ${second}]`, async t => {
        const page = await openRuntime(t)
        const frames = await page.evaluate(async requests => {
            const {GenOptimizer, GenScene} = await import('/index.js')
            const engine = new GenOptimizer(document.querySelector('canvas'))
            const scene = new GenScene(engine)
            const frames = []
            scene.afterFrame = frame => frames.push(frame.viewOnly)
            await engine.runWithScene(scene)
            for (const request of requests) {
                if (request === 'view') {
                    engine.requestDraw({viewOnly: true})
                } else {
                    engine.requestDraw()
                }
            }

            await new Promise(requestAnimationFrame)
            engine.requestDraw({viewOnly: true})
            await new Promise(requestAnimationFrame)
            engine.destroy()
            return frames
        }, [first, second])

        assert.deepEqual(frames, [first === 'view' && second === 'view', true])
    })
}
