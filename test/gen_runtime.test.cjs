const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

test('a standalone canvas handles pointer and keyboard input, then releases the scene', async t => {
    const page = await openRuntime(t)
    await page.evaluate(async () => {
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

        engine.registerAction('k', status => output.append(status + ' '))
        document.querySelector('button').onclick = () => engine.destroy()
        await engine.runWithScene(scene)
    })

    assert.equal(await page.locator('.messages').count(), 0)
    const canvas = page.locator('canvas')
    const click = () => canvas.click({position: {x: 50, y: 40}})
    await click()
    await page.keyboard.press('k')
    await page.getByRole('button').click()
    await click()
    await page.keyboard.press('k')
    assert.equal(await page.locator('output').textContent(), '50,40 down up unmounted')
    assert.equal(await page.locator('.messages').count(), 0)
})

test('mouse capture loss at release lets pointerup finish once, but loss mid-drag cancels', async t => {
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

    for (const moving of [false, true]) {
        await page.mouse.move(40, 40)
        await page.mouse.down()
        await page.mouse.move(80, 80)
        if (moving) {
            await page.mouse.move(100, 80)
        }

        await page.mouse.up()
    }

    assert.equal(await page.locator('output').textContent(), 'pointerup lostpointercapture ')
})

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

test('input, resize and frame requests wait for the scene to restore', async t => {
    const page = await openRuntime(t)
    await page.evaluate(async () => {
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
        ratio = 2
        engine.applyResolution()
        document.querySelector('button').onclick = async () => {
            restored.resolve()
            await started
            engine.requestDraw()
            engine.requestDraw()
        }
    })

    const output = page.locator('output')
    await page.keyboard.press('k')
    await page.locator('canvas').click()
    await page.evaluate(() => new Promise(requestAnimationFrame))
    assert.equal(await output.textContent(), '')
    await page.getByRole('button').click()
    await page.evaluate(() => new Promise(requestAnimationFrame))
    assert.equal(await output.textContent(), 'resize update draw2 update draw2 frame ')
})

test('resizing the canvas keeps logical pixels on the first high-density draw', async t => {
    const page = await openRuntime(t)
    const pixel = await page.evaluate(async () => {
        const {GenOptimizer, GenScene} = await import('/index.js')
        const engine = new GenOptimizer(document.querySelector('canvas'), {pixelRatio: () => 2})
        const scene = new GenScene(engine)
        engine.updateCanvasHW(100, 100)
        scene.draw = () => scene.context.fillRect(0, 0, 10, 10)
        await engine.runWithScene(scene)
        return scene.context.getImageData(19, 19, 1, 1).data[3]
    })

    assert.equal(pixel, 255)
})

test('destroy during restore cancels the first draw and pending frames', async t => {
    const page = await openRuntime(t)
    const events = await page.evaluate(async () => {
        const {GenOptimizer, GenScene} = await import('/index.js')
        const engine = new GenOptimizer(document.querySelector('canvas'))
        const scene = new GenScene(engine)
        const restored = Promise.withResolvers()
        const events = []
        scene.restore = () => restored.promise
        scene.draw = () => events.push('draw')
        scene.lifetime.signal.addEventListener('abort', () => events.push('unmount'))
        const started = engine.runWithScene(scene)
        engine.requestDraw()
        await new Promise(requestAnimationFrame)
        engine.destroy()
        restored.resolve()
        await started
        await new Promise(requestAnimationFrame)
        return events
    })

    assert.deepEqual(events, ['unmount'])
})

test('moving one keyed row in either direction moves just one DOM node', async t => {
    const page = await openRuntime(t)
    const moves = await page.evaluate(async () => {
        const {GenList} = await import('/index.js')
        const parent = document.createElement('ol')
        document.body.append(parent)
        const list = new GenList(parent, {
            create: () => document.createElement('li'),
            update: (node, key) => node.value = key,
        })

        const keys = Array.from({length: 100}, (_, i) => i)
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

        return [reorder([...keys.slice(1), 0]), reorder(keys), reorder(keys)]
    })

    assert.deepEqual(moves, [1, 1, 0])
})

test('a failed component cleanup still releases siblings, input and the frame', async t => {
    const page = await openRuntime(t)
    const result = await page.evaluate(async () => {
        const {GenOptimizer, GenScene, GenComponent} = await import('/index.js')
        const engine = new GenOptimizer(document.querySelector('canvas'))
        const scene = new GenScene(engine)
        const first = scene.bindComponent('first', new GenComponent()).buildWith()
        first.componentWillUnmount = () => {
            throw new Error('failed cleanup')
        }

        let calls = 0
        const last = scene.bindComponent('last', new GenComponent()).buildWith()
        last.listen(document, 'ping', () => calls++)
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
        const released = last.signal.aborted && !engine.scene && engine.frame == null
            && !engine.actions.size && !engine.mouseActions.length

        engine.destroy()
        return {message, calls, released}
    })

    assert.deepEqual(result, {message: 'failed cleanup', calls: 0, released: true})
})
