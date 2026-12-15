const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

for (const {position, key} of cartesian({
    position: [{x: 50, y: 40}, {x: 239, y: 139}],
    key: ['k', 'ArrowLeft'],
})) {
    test(`a standalone canvas handles pointer and keyboard input, then releases the scene [${position.x},${position.y} ${key}]`, async t => {
        const page = await openRuntime(t)
        await page.evaluate(async ({key}) => {
            const {GenOptimizer, GenScene, GenComponent} = await import('/index.js')
            const engine = new GenOptimizer(document.querySelector('canvas'))
            const scene = new GenScene(engine)
            const output = document.querySelector('output')
            class Status extends GenComponent {
                componentDidMount() {
                    this.onCleanup(() => output.append('unmounted'))
                }
            }
            scene.bindComponent('status', new Status(scene)).buildWith()
            engine.registerPointer((_event, action, {x, y}) => {
                if (action === 'down') {
                    output.append(x + ',' + y + ' ')
                }
            })

            engine.registerAction(key, status => output.append(status + ' '))
            document.querySelector('button').onclick = () => engine.destroy()
            await engine.runWithScene(scene)
        }, {key})

        assert.equal(await page.locator('.messages').count(), 0)
        const canvas = page.locator('canvas')
        const click = () => canvas.click({position})
        await click()
        await page.keyboard.press(key)
        await page.getByRole('button').click()
        await click()
        await page.keyboard.press(key)
        assert.equal(await page.locator('output').textContent(), `${position.x},${position.y} down up unmounted`)
        assert.equal(await page.locator('.messages').count(), 0)
    })
}

for (const {order, x} of cartesian({
    order: [
        {moves: [false, true], expected: 'pointerup lostpointercapture '},
        {moves: [true, false], expected: 'lostpointercapture pointerup '},
    ],
    x: [80, 310],
})) {
    test(`mouse capture loss at release lets pointerup finish once, but loss mid-drag cancels [moving=${order.moves}, x=${x}]`, async t => {
        const page = await openRuntime(t)
        await page.evaluate(async () => {
            const {GenOptimizer, GenScene} = await import('/index.js')
            const canvas = document.querySelector('canvas')
            const engine = new GenOptimizer(canvas)
            engine.registerPointer((event, action) => {
                if (action === 'up') {
                    document.querySelector('output').append(event.type + ' ')
                }
            })

            canvas.addEventListener('pointermove', event => {
                if (canvas.hasPointerCapture(event.pointerId)) {
                    canvas.releasePointerCapture(event.pointerId)
                }
            })

            await engine.runWithScene(new GenScene(engine))
        })

        for (const moving of order.moves) {
            await page.mouse.move(40, 40)
            await page.mouse.down()
            await page.mouse.move(x, 80)
            if (moving) {
                await page.mouse.move(x + 20, 80)
            }

            await page.mouse.up()
        }

        assert.equal(await page.locator('output').textContent(), order.expected)
    })
}

for (const {retainedAt, duplicate} of cartesian({
    retainedAt: ['last', 'first'],
    duplicate: ['existing', 'new'],
})) {
    test(`explicit keys retain the ${retainedAt} node and reject a duplicate ${duplicate} key before changes`, async t => {
        const page = await openRuntime(t)
        const result = await page.evaluate(async ({retainedAt, duplicate}) => {
            const {GenList} = await import('/index.js')
            const parent = document.createElement('ul')
            const list = new GenList(parent, {
                key: item => item.id,
                create: () => document.createElement('li'),
                update: (node, item) => {
                    node.textContent = item.name
                },
            })

            list.render([{id: 1, name: 'Draft'}])
            const original = parent.firstChild
            const rows = [{id: 2, name: 'First'}, {id: 1, name: 'Published'}]
            if (retainedAt === 'first') {
                rows.reverse()
            }

            list.render(rows)
            const existing = duplicate === 'existing'
            const id = existing ? 2 : 3
            let error
            try {
                list.render([{id, name: 'Bad'}, {id, name: 'Duplicate'}])
            } catch (failure) {
                error = failure.message
            }

            return {
                retained: parent[retainedAt + 'Child'] === original,
                error,
                names: Array.from(parent.children, node => node.textContent),
            }
        }, {retainedAt, duplicate})

        const last = retainedAt === 'last'
        const names = last ? ['First', 'Published'] : ['Published', 'First']
        assert.deepEqual(result, {retained: true, error: 'Duplicate list key', names})
    })
}

for (const {density, resize} of cartesian({
    density: [2, 1.5],
    resize: ['applyResolution', 'window'],
})) {
    test(`input, resize and frame requests wait for the scene to restore [${density}x, ${resize}]`, async t => {
        const page = await openRuntime(t)
        await page.evaluate(async ({density, resize}) => {
            const {GenOptimizer, GenScene} = await import('/index.js')
            let ratio = 1
            const engine = new GenOptimizer(document.querySelector('canvas'), {keyboardTarget: window, pixelRatio: () => ratio})
            const scene = new GenScene(engine)
            const output = document.querySelector('output')
            const restored = Promise.withResolvers()
            scene.restore = () => restored.promise
            scene.onResolutionChange = () => output.append('resize ')
            scene.update = () => output.append('update ')
            scene.draw = () => output.append('draw' + engine.ratio + ' ')
            scene.afterFrame = () => output.append('frame ')
            engine.registerAction('k', status => output.append(status + ' '))
            engine.registerPointer((_event, action) => {
                if (action === 'down') {
                    output.append('click ')
                }
            })

            const started = engine.runWithScene(scene)
            engine.requestDraw()
            ratio = density
            if (resize === 'window') {
                window.dispatchEvent(new Event('resize'))
            } else {
                engine.applyResolution()
            }

            document.querySelector('button').onclick = async () => {
                restored.resolve()
                await started
                engine.requestDraw()
                engine.requestDraw()
            }
        }, {density, resize})

        const output = page.locator('output')
        await page.keyboard.press('k')
        await page.locator('canvas').click()
        await page.evaluate(() => new Promise(requestAnimationFrame))
        assert.equal(await output.textContent(), '')
        await page.getByRole('button').click()
        await page.evaluate(() => new Promise(requestAnimationFrame))
        assert.equal(await output.textContent(), `resize update draw${density} update draw${density} frame `)
    })
}

for (const {density, origin} of cartesian({
    density: [2, 1.5],
    origin: [0, 90],
})) {
    test(`resizing the canvas keeps logical pixels on the first high-density draw [${density}x, origin=${origin}]`, async t => {
        const page = await openRuntime(t)
        const pixel = await page.evaluate(async ({density, origin}) => {
            const {GenOptimizer, GenScene} = await import('/index.js')
            const engine = new GenOptimizer(document.querySelector('canvas'), {pixelRatio: () => density})
            const scene = new GenScene(engine)
            engine.updateCanvasHW(100, 100)
            scene.draw = () => scene.context.fillRect(origin, origin, 10, 10)
            await engine.runWithScene(scene)
            const edge = (origin + 10) * density - 1
            return scene.context.getImageData(edge, edge, 1, 1).data[3]
        }, {density, origin})

        assert.equal(pixel, 255)
    })
}

for (const {resolveFirst, resize} of cartesian({
    resolveFirst: [false, true],
    resize: [false, true],
})) {
    test(`destroy during restore cancels the first draw and pending frames [resolveFirst=${resolveFirst}, resize=${resize}]`, async t => {
        const page = await openRuntime(t)
        const events = await page.evaluate(async ({resolveFirst, resize}) => {
            const {GenOptimizer, GenScene} = await import('/index.js')
            let ratio = 1
            const engine = new GenOptimizer(document.querySelector('canvas'), {pixelRatio: () => ratio})
            const scene = new GenScene(engine)
            const restored = Promise.withResolvers()
            const events = []
            scene.restore = () => restored.promise
            scene.onResolutionChange = () => events.push('resize')
            scene.draw = () => events.push('draw')
            scene.lifetime.signal.addEventListener('abort', () => events.push('unmount'))
            const started = engine.runWithScene(scene)
            engine.requestDraw()
            if (resize) {
                ratio = 2
                engine.applyResolution()
            }

            await new Promise(requestAnimationFrame)
            if (resolveFirst) {
                restored.resolve()
                engine.destroy()
            } else {
                engine.destroy()
                restored.resolve()
            }

            await started
            await new Promise(requestAnimationFrame)
            return events
        }, {resolveFirst, resize})

        assert.deepEqual(events, ['unmount'])
    })
}

for (const {length, fromIndex} of cartesian({
    length: [100, 4],
    fromIndex: [0, 1],
})) {
    test(`moving one keyed row in either direction moves just one DOM node [length=${length}, from=${fromIndex}]`, async t => {
        const page = await openRuntime(t)
        const moves = await page.evaluate(async ({length, fromIndex}) => {
            const {GenList} = await import('/index.js')
            const parent = document.createElement('ol')
            document.body.append(parent)
            const list = new GenList(parent, {
                create: () => document.createElement('li'),
                update: (node, key) => node.value = key,
            })

            const keys = Array.from({length}, (_, i) => i)
            list.render(keys)
            const observer = new MutationObserver(() => {})
            observer.observe(parent, {childList: true})
            const reorder = order => {
                list.render(order)
                if (!order.every((key, i) => list.get(key) === parent.children[i])) {
                    throw new Error('unexpected row order')
                }

                return observer.takeRecords().flatMap(record => [...record.addedNodes]).length
            }

            const moved = [...keys]
            moved.push(...moved.splice(fromIndex, 1))
            return [reorder(moved), reorder(keys), reorder(keys)]
        }, {length, fromIndex})

        assert.deepEqual(moves, [1, 1, 0])
    })
}

for (const {hook, failureFirst} of cartesian({
    hook: ['componentWillUnmount', 'onCleanup'],
    failureFirst: [true, false],
})) {
    test(`a failed component cleanup still releases siblings, input and the frame [${hook}, failureFirst=${failureFirst}]`, async t => {
        const page = await openRuntime(t)
        const result = await page.evaluate(async ({hook, failureFirst}) => {
            const {GenOptimizer, GenScene, GenComponent} = await import('/index.js')
            const engine = new GenOptimizer(document.querySelector('canvas'))
            const scene = new GenScene(engine)
            const first = scene.bindComponent('first', new GenComponent()).buildWith()
            const last = scene.bindComponent('last', new GenComponent()).buildWith()
            const broken = failureFirst ? first : last
            const sibling = failureFirst ? last : first
            const fail = () => {
                throw new Error('failed cleanup')
            }

            if (hook === 'onCleanup') {
                broken.onCleanup(fail)
            } else {
                broken.componentWillUnmount = fail
            }

            let calls = 0
            sibling.listen(document, 'ping', () => calls++)
            engine.registerAction('k', () => calls++)
            engine.registerPointer(() => calls++)
            await engine.runWithScene(scene)
            engine.requestDraw()
            let message
            try {
                engine.destroy()
            } catch (error) {
                message = error.message
            }

            document.dispatchEvent(new Event('ping'))
            const released = sibling.signal.aborted && !engine.scene && engine.frame == null
                && !engine.actions.size && !engine.mouseActions.length

            engine.destroy()
            return {message, calls, released}
        }, {hook, failureFirst})

        assert.deepEqual(result, {message: 'failed cleanup', calls: 0, released: true})
    })
}
