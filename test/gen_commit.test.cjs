const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

test('a pending effect can unmount the root before the next render', async t => {
    const page = await openRuntime(t)
    const events = await page.evaluate(async () => {
        const {createRoot, h, useEffect} = await import('/index.js')
        const host = document.querySelector('output')
        const root = createRoot(host)
        const log = []

        function Child() {
            useEffect(() => root.unmount(), [])
            return 'first'
        }

        root.render(h(Child))
        log.push(host.textContent)
        for (const text of ['second', 'third']) {
            try {
                root.render(text)
            } catch (error) {
                if (error.message !== 'Cannot render an unmounted root') {
                    throw error
                }
            }

            log.push(host.textContent)
        }

        return log
    })

    assert.deepEqual(events, ['first', '', ''])
})

test('a no-op hook update preserves child-first callbacks when the parent skips rendering', async t => {
    const page = await openRuntime(t)
    const result = await page.evaluate(async () => {
        const {createRoot, GenComponent, h, useState} = await import('/index.js')
        const host = document.querySelector('output')
        const root = createRoot(host)
        const events = []
        let parent, child, dispatch

        class Parent extends GenComponent {
            componentDidMount() {
                parent = this
            }

            shouldComponentUpdate() {
                return false
            }

            render() {
                return h(Middle)
            }
        }

        function Middle() {
            dispatch = useState(0)[1]
            return h(Child)
        }

        class Child extends GenComponent {
            componentDidMount() {
                child = this
            }

            componentDidUpdate() {
                events.push('child')
            }

            render() {
                return this.state.n
            }
        }

        root.render(h(Parent))
        child.setState({n: 1})
        dispatch(n => n)
        parent.setState({}, () => events.push('parent'))
        await Promise.resolve()
        return {events, text: host.textContent}
    })

    assert.deepEqual(result, {events: ['child', 'parent'], text: '1'})
})

test('retry after a mount error replaces the failed row between its siblings', async t => {
    const page = await openRuntime(t)
    const result = await page.evaluate(async () => {
        const {createRoot, GenComponent, h, useState} = await import('/index.js')
        const host = document.querySelector('output')
        const root = createRoot(host)
        let retry, failure

        class Row extends GenComponent {
            componentDidMount() {
                throw new Error('mount')
            }

            render() {
                return 'A'
            }
        }

        function List() {
            const [ready, setReady] = useState(false)
            retry = setReady
            return ready ? 'ok' : h(Row, {key: 'a'})
        }

        try {
            root.render(['[', h(List, {key: 'list'}), ']'])
        } catch (error) {
            failure = error.message
        }

        retry(true)
        await Promise.resolve()
        return {failure, text: host.textContent}
    })

    assert.deepEqual(result, {failure: 'mount', text: '[ok]'})
})

test('unmount from a layout effect cleans up earlier layout effects', async t => {
    const page = await openRuntime(t)
    const result = await page.evaluate(async () => {
        const {createRoot, h, useLayoutEffect} = await import('/index.js')
        const host = document.querySelector('output')
        const root = createRoot(host)
        const events = []

        function Panel() {
            useLayoutEffect(() => {
                events.push('open')
                return () => events.push('close')
            }, [])

            useLayoutEffect(() => root.unmount(), [])
            return 'panel'
        }

        root.render(h(Panel))
        return {events, text: host.textContent}
    })

    assert.deepEqual(result, {events: ['open', 'close'], text: ''})
})

test('failed child rendering cannot install parent handlers or styles', async t => {
    const page = await openRuntime(t)
    const result = await page.evaluate(async () => {
        const {h, createRoot} = await import('/index.js')
        const host = document.querySelector('output')
        const root = createRoot(host)
        const log = []
        const view = h('button', null, 'Retry')
        root.render(view)
        function Broken() {
            throw new Error('failed')
        }

        try {
            root.render(h('button', {onClick: () => log.push('stale'), style: {color: 'red'}}, h(Broken)))
        } catch (error) {
            log.push(error.message)
        }

        root.render(view)
        host.firstChild.click()
        return [log, host.firstChild.style.color]
    })

    assert.deepEqual(result, [['failed'], ''])
})

test('a failed keyed ref transfer keeps the old owner until a successful retry', async t => {
    const page = await openRuntime(t)
    const result = await page.evaluate(async () => {
        const {h, createRoot} = await import('/index.js')
        const root = createRoot(document.querySelector('output'))
        const events = []
        const ref = node => events.push(node?.id ?? null)
        function Broken() {
            throw new Error('failed')
        }

        const next = h('input', {key: 'b', id: 'b', ref})
        root.render([h('input', {key: 'a', id: 'a', ref}), h('input', {key: 'b', id: 'b'})])
        try {
            root.render([next, h(Broken)])
        } catch (error) {
            events.push(error.message)
        }

        root.render(next)
        root.unmount()
        return events
    })

    assert.deepEqual(result, ['a', 'failed', null, 'b', null])
})

test('reused function output restores controlled inputs after edits', async t => {
    const page = await openRuntime(t)
    const result = await page.evaluate(async () => {
        const {h, createRoot} = await import('/index.js')
        const host = document.querySelector('output')
        const root = createRoot(host)
        const view = h(() => [h('input', {value: 'abc'}), h('input', {type: 'checkbox', checked: true})])
        root.render(view)
        const [text, check] = host.children
        text.value = 'edit'
        check.checked = false
        root.render(view)
        return [text.value, check.checked]
    })

    assert.deepEqual(result, ['abc', true])
})

for (const {edge, scale} of cartesian({
    edge: ['column', 'row'],
    scale: [{ratio: 1.15, pixels: 115}, {ratio: 1.25, pixels: 125}],
})) {
    test(`fractional display scaling at ${scale.ratio} preserves the last ${edge} at ${scale.pixels} pixels`, async t => {
        const page = await openRuntime(t)
        const result = await page.evaluate(async ({edge, scale}) => {
            const {GenOptimizer, GenScene} = await import('/index.js')
            const canvas = document.querySelector('canvas')
            let ratio = 1
            const engine = new GenOptimizer(canvas, {pixelRatio: () => ratio})
            const scene = new GenScene(engine)
            const column = edge === 'column'
            const strip = column ? [99, 0, 1, 100] : [0, 99, 100, 1]
            scene.onResolutionChange = () => engine.updateCanvasHW(100, 100)
            scene.draw = () => scene.context.fillRect(...strip)
            await engine.runWithScene(scene)
            ratio = scale.ratio
            engine.applyResolution()
            const last = scale.pixels - 1
            const [x, y] = column ? [last, 50] : [50, last]
            const pixel = scene.context.getImageData(x, y, 1, 1)
            engine.destroy()
            return [canvas.width, canvas.height, pixel.data[3]]
        }, {edge, scale})

        assert.deepEqual(result, [scale.pixels, scale.pixels, 255])
    })
}

test('nullable control props preserve initial form defaults', async t => {
    const page = await openRuntime(t)
    const result = await page.evaluate(async () => {
        const {h, createRoot} = await import('/index.js')
        const host = document.querySelector('output')
        createRoot(host).render(h('form', null,
            h('input', {value: null, defaultValue: 'A'}),
            h('textarea', {value: null, defaultValue: 'A'}),
            h('input', {type: 'checkbox', checked: null, defaultChecked: true}),
            h('input', {type: 'radio', checked: null, defaultChecked: true})))

        const form = host.firstChild
        const read = () => Array.from(form.elements, field => {
            const checkable = field.type === 'checkbox' || field.type === 'radio'
            return checkable ? field.checked : field.value
        })

        const initial = read()
        form.reset()
        return [initial, read()]
    })

    assert.deepEqual(result, [['A', 'A', true, true], ['A', 'A', true, true]])
})

test('a rejected reducer action does not poison later batches', async t => {
    const page = await openRuntime(t)
    const result = await page.evaluate(async () => {
        const {h, createRoot, useReducer} = await import('/index.js')
        const host = document.querySelector('output')
        const root = createRoot(host)
        const events = []
        let dispatch
        function Counter() {
            const [value, send] = useReducer((n, action) => {
                events.push(action)
                if (action < 0) {
                    throw new Error('negative')
                }

                return n + action
            }, 1)

            dispatch = send
            return value
        }

        window.addEventListener('error', event => {
            events.push(event.error.message)
            event.preventDefault()
        })

        root.render(h(Counter))
        dispatch(-1)
        await Promise.resolve()
        dispatch(2)
        await Promise.resolve()
        return [events, host.textContent]
    })

    assert.deepEqual(result, [[-1, 'negative', 2], '3'])
})

test('a keyed reorder moves only the rows outside the longest ordered subsequence', async t => {
    const page = await openRuntime(t)
    const results = await page.evaluate(async () => {
        const {h, createRoot, useState, GenList} = await import('/index.js')
        const results = []
        function Row({id}) {
            return h('i', null, useState(id)[0])
        }

        for (const jsx of [true, false]) {
            const host = document.createElement('div')
            const root = createRoot(host)
            const list = new GenList(host, {
                create: () => document.createElement('i'),
                update: (node, id) => node.textContent = id,
            })

            function render(order) {
                const ids = [...order]
                if (jsx) {
                    root.render(ids.map(id => h(Row, {key: id, id})))
                } else {
                    list.render(ids)
                }
            }

            const observer = new MutationObserver(() => {})
            observer.observe(host, {childList: true})
            render('abcdef')
            const nodes = [...host.children]
            for (const order of ['abcdef', 'bcdefa', 'fabcde', 'cdefab', 'efabcd', 'badcfe', 'fedcba', 'cafbed']) {
                render('abcdef')
                observer.takeRecords()
                render(order)
                if (host.textContent !== order || nodes.some(node => node.parentNode !== host)) {
                    throw new Error('Lost row identity or order for ' + order)
                }

                results.push(observer.takeRecords().reduce((n, entry) => n + entry.addedNodes.length, 0))
            }
        }

        return results
    })

    const minimum = [0, 1, 1, 2, 2, 3, 5, 3]
    assert.deepEqual(results, [...minimum, ...minimum])
})

test('page shortcuts ignore edits inside a shadow root', async t => {
    const page = await openRuntime(t)
    await page.evaluate(async () => {
        const {GenOptimizer, GenScene} = await import('/index.js')
        const engine = new GenOptimizer(document.querySelector('canvas'), {keyboardTarget: window})
        const output = document.querySelector('output')
        engine.registerAction('k', action => output.append(action))
        await engine.runWithScene(new GenScene(engine))
        const shadow = document.body.appendChild(document.createElement('div')).attachShadow({mode: 'open'})
        shadow.appendChild(document.createElement('input')).focus()
    })

    await page.keyboard.press('k')
    assert.equal(await page.locator('input').inputValue(), 'k')
    assert.equal(await page.locator('output').innerText(), '')
    await page.locator('button').focus()
    await page.keyboard.press('k')
    assert.equal(await page.locator('output').innerText(), 'downup')
})

test('a child render error drops only the failed parent batch', async t => {
    const page = await openRuntime(t)
    const result = await page.evaluate(async () => {
        const {h, createRoot, useState} = await import('/index.js')
        const host = document.querySelector('output')
        const root = createRoot(host)
        const events = []
        window.addEventListener('error', event => {
            events.push(event.error.message)
            event.preventDefault()
        })

        function Child({value}) {
            if (value) {
                throw new Error('child')
            }

            return value
        }

        function Parent() {
            const [value, setValue] = useState(0)
            const [count, setCount] = useState(0)
            events.push([value, count])
            return [
                h('button', {id: 'bad', onClick: () => setValue(1)}),
                h('button', {id: 'ok', onClick: () => setCount(n => n + 1)}, count),
                h(Child, {value}),
            ]
        }

        root.render(h(Parent))
        for (const target of ['#bad', '#ok', '#ok']) {
            host.querySelector(target).click()
            await Promise.resolve()
        }

        return [events, host.textContent]
    })

    assert.deepEqual(result, [[[0, 0], [1, 0], 'child', [0, 1], [0, 2]], '20'])
})
