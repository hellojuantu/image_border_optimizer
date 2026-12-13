const {test} = require('node:test')
const assert = require('node:assert/strict')
const {getBrowser} = require('../test-support/editor.cjs')

async function openRuntime(t) {
    const page = await getBrowser().newPage()
    t.after(() => page.close())
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('https://runtime.test/**', route => {
        const name = new URL(route.request().url()).pathname.slice(1)
        if (!name) {
            return route.fulfill({contentType: 'text/html', body: '<canvas width="240" height="140"></canvas><button>Stop</button><output></output>'})
        }

        if (!['gen_optimizer', 'gen_scene', 'gen_message', 'gen_utils', 'gen_component', 'gen_list'].includes(name)) {
            return route.abort()
        }

        return route.fulfill({contentType: 'text/javascript', path: 'src/gen_optimizer/' + name + '.js'})
    })

    await page.goto('https://runtime.test/')
    t.after(() => assert.deepEqual(errors, []))
    return page
}

test('a standalone canvas handles pointer and keyboard input, then releases the scene', async t => {
    const page = await openRuntime(t)
    await page.evaluate(async () => {
        const {default: GenOptimizer} = await import('/gen_optimizer')
        const {default: GenScene} = await import('/gen_scene')
        const {default: GenComponent} = await import('/gen_component')
        const engine = new GenOptimizer(document.querySelector('canvas'))
        const scene = new GenScene(engine)
        const output = document.querySelector('output')
        class Status extends GenComponent {
            setupEvents() {
                this.onCleanup(() => output.append('unmounted'))
            }
        }
        scene.bindComponent('status', new Status(scene)).buildWith()
        engine.registerPointer((event, action, {x, y}) => {
            if (action === 'down') {
                output.append(x + ',' + y + ' ')
            }
        })

        engine.registerAction('k', status => output.append(status + ' '))
        document.querySelector('button').onclick = () => engine.destroy()
        await engine.runWithScene(scene)
    })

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

test('explicit keys retain nodes across object replacement and reject duplicate keys before changes', async t => {
    const page = await openRuntime(t)
    const result = await page.evaluate(async () => {
        const {default: GenList} = await import('/gen_list')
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
        list.render([{id: 2, name: 'First'}, {id: 1, name: 'Published'}])
        let error
        try {
            list.render([{id: 2, name: 'Bad'}, {id: 2, name: 'Duplicate'}])
        } catch (failure) {
            error = failure.message
        }

        return {
            retained: parent.lastChild === original, error,
            names: Array.from(parent.children, node => node.textContent),
        }
    })

    assert.deepEqual(result, {retained: true, error: 'Duplicate list key', names: ['First', 'Published']})
})

test('input, resize and frame requests wait for the scene to restore', async t => {
    const page = await openRuntime(t)
    await page.evaluate(async () => {
        const {default: GenOptimizer} = await import('/gen_optimizer')
        const {default: GenScene} = await import('/gen_scene')
        let ratio = 1
        const engine = new GenOptimizer(document.querySelector('canvas'), {pixelRatio: () => ratio})
        const scene = new GenScene(engine)
        const output = document.querySelector('output')
        const restored = Promise.withResolvers()
        scene.restore = () => restored.promise
        scene.onResolutionChange = () => output.append('resize ')
        scene.update = () => output.append('update ')
        scene.draw = () => output.append('draw' + engine.ratio + ' ')
        scene.afterFrame = () => output.append('frame ')
        engine.registerAction('k', status => output.append(status + ' '))
        engine.registerPointer((event, action) => {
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
        const {default: GenOptimizer} = await import('/gen_optimizer')
        const {default: GenScene} = await import('/gen_scene')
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
        const {default: GenOptimizer} = await import('/gen_optimizer')
        const {default: GenScene} = await import('/gen_scene')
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
        const {default: GenList} = await import('/gen_list')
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
