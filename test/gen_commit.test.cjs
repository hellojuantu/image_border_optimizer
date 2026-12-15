const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

for (const {nested, sibling} of cartesian({
    nested: [false, true],
    sibling: [false, true],
})) {
    test(`a pending effect can unmount the root before the next render [nested=${nested}, sibling=${sibling}]`, async t => {
        const page = await openRuntime(t)
        const events = await page.evaluate(async ({nested, sibling}) => {
            const {createRoot, h, useEffect} = await import('/index.js')
            const host = document.querySelector('output')
            const root = createRoot(host)
            const log = []

            function Child() {
                useEffect(() => root.unmount(), [])
                return 'first'
            }

            const view = nested ? h('section', null, h(Child)) : h(Child)
            root.render(sibling ? [view, h('span', null, '!')] : view)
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
        }, {nested, sibling})

        assert.deepEqual(events, [sibling ? 'first!' : 'first', '', ''])
    })
}

for (const {parentFirst, cancelUpdates} of cartesian({
    parentFirst: [false, true],
    cancelUpdates: [false, true],
})) {
    test(`a no-op hook update preserves child-first callbacks when the parent skips rendering [parentFirst=${parentFirst}, cancelUpdates=${cancelUpdates}]`, async t => {
        const page = await openRuntime(t)
        const result = await page.evaluate(async ({parentFirst, cancelUpdates}) => {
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
            const updateParent = () => parent.setState({}, () => events.push('parent'))
            if (parentFirst) {
                updateParent()
            }

            child.setState({n: 1})
            if (cancelUpdates) {
                dispatch(n => n + 1)
                dispatch(n => n - 1)
            } else {
                dispatch(n => n)
            }

            if (!parentFirst) {
                updateParent()
            }

            await Promise.resolve()
            return {events, text: host.textContent}
        }, {parentFirst, cancelUpdates})

        assert.deepEqual(result, {events: ['child', 'parent'], text: '1'})
    })
}

for (const {keyedSiblings, keyedRetry} of cartesian({
    keyedSiblings: [false, true],
    keyedRetry: [false, true],
})) {
    test(`retry after a mount error replaces the failed row between its siblings [keyedSiblings=${keyedSiblings}, keyedRetry=${keyedRetry}]`, async t => {
        const page = await openRuntime(t)
        const result = await page.evaluate(async ({keyedSiblings, keyedRetry}) => {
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
                const replacement = keyedRetry ? h('i', {key: 'a'}, 'ok') : 'ok'
                return ready ? replacement : h(Row, {key: 'a'})
            }

            try {
                const left = keyedSiblings ? h('span', {key: 'left'}, '[') : '['
                const right = keyedSiblings ? h('span', {key: 'right'}, ']') : ']'
                root.render([left, h(List, {key: 'list'}), right])
            } catch (error) {
                failure = error.message
            }

            retry(true)
            await Promise.resolve()
            return {failure, text: host.textContent}
        }, {keyedSiblings, keyedRetry})

        assert.deepEqual(result, {failure: 'mount', text: '[ok]'})
    })
}

for (const {sibling, lateCleanup} of cartesian({
    sibling: [false, true],
    lateCleanup: [false, true],
})) {
    test(`unmount from a layout effect cleans up earlier layout effects [sibling=${sibling}, lateCleanup=${lateCleanup}]`, async t => {
        const page = await openRuntime(t)
        const result = await page.evaluate(async ({sibling, lateCleanup}) => {
            const {createRoot, h, useLayoutEffect} = await import('/index.js')
            const host = document.querySelector('output')
            const root = createRoot(host)
            const events = []

            function Sibling() {
                useLayoutEffect(() => {
                    events.push('mount')
                    return () => events.push('unmount')
                }, [])

                return 'sibling'
            }

            function Panel() {
                useLayoutEffect(() => {
                    events.push('open')
                    return () => events.push('close')
                }, [])

                useLayoutEffect(() => {
                    root.unmount()
                    if (lateCleanup) {
                        return () => events.push('late')
                    }
                }, [])

                return 'panel'
            }

            root.render(sibling ? [h(Sibling), h(Panel)] : h(Panel))
            return {events, text: host.textContent}
        }, {sibling, lateCleanup})

        const events = sibling ? ['mount', 'open', 'unmount', 'close'] : ['open', 'close']
        if (lateCleanup) {
            events.push('late')
        }

        assert.deepEqual(result, {events, text: ''})
    })
}

for (const {handler, existing} of cartesian({
    handler: ['onClick', 'onClickCapture'],
    existing: [false, true],
})) {
    test(`failed child rendering cannot install parent handlers or styles [${handler}, existing=${existing}]`, async t => {
        const page = await openRuntime(t)
        const result = await page.evaluate(async ({handler, existing}) => {
            const {h, createRoot} = await import('/index.js')
            const host = document.querySelector('output')
            const root = createRoot(host)
            const log = []
            const props = existing ? {[handler]: () => log.push('saved'), style: {color: 'blue'}} : null
            const view = h('button', props, 'Retry')
            root.render(view)
            function Broken() {
                throw new Error('failed')
            }

            try {
                root.render(h('button', {[handler]: () => log.push('stale'), style: {color: 'red'}}, h(Broken)))
            } catch (error) {
                log.push(error.message)
            }

            root.render(view)
            host.firstChild.click()
            return [log, host.firstChild.style.color]
        }, {handler, existing})

        assert.deepEqual(result, existing ? [['failed', 'saved'], 'blue'] : [['failed'], ''])
    })
}

for (const {ownerFirst, retainOwner} of cartesian({
    ownerFirst: [true, false],
    retainOwner: [false, true],
})) {
    test(`a failed keyed ref transfer keeps the old owner until a successful retry [ownerFirst=${ownerFirst}, retainOwner=${retainOwner}]`, async t => {
        const page = await openRuntime(t)
        const result = await page.evaluate(async ({ownerFirst, retainOwner}) => {
            const {h, createRoot} = await import('/index.js')
            const root = createRoot(document.querySelector('output'))
            const events = []
            const ref = node => events.push(node?.id ?? null)
            function Broken() {
                throw new Error('failed')
            }

            const next = h('input', {key: 'b', id: 'b', ref})
            const owner = h('input', {key: 'a', id: 'a', ref})
            const target = h('input', {key: 'b', id: 'b'})
            root.render(ownerFirst ? [owner, target] : [target, owner])
            try {
                root.render([next, h(Broken)])
            } catch (error) {
                events.push(error.message)
            }

            root.render(retainOwner ? [next, h('input', {key: 'a', id: 'a'})] : next)
            root.unmount()
            return events
        }, {ownerFirst, retainOwner})

        assert.deepEqual(result, ['a', 'failed', null, 'b', null])
    })
}

for (const {value, checked} of cartesian({
    value: ['abc', ''],
    checked: [true, false],
})) {
    test(`reused function output restores controlled inputs after edits [value="${value}", checked=${checked}]`, async t => {
        const page = await openRuntime(t)
        const result = await page.evaluate(async ({value, checked}) => {
            const {h, createRoot} = await import('/index.js')
            const host = document.querySelector('output')
            const root = createRoot(host)
            const view = h(() => [h('input', {value}), h('input', {type: 'checkbox', checked})])
            root.render(view)
            const [text, check] = host.children
            text.value = 'edit'
            check.checked = !checked
            root.render(view)
            return [text.value, check.checked]
        }, {value, checked})

        assert.deepEqual(result, [value, checked])
    })
}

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

for (const {control, defaultValue} of cartesian({
    control: [null, undefined],
    defaultValue: ['A', 0],
})) {
    test(`nullable control props preserve initial form defaults [control=${control}, defaultValue=${defaultValue}]`, async t => {
        const page = await openRuntime(t)
        const result = await page.evaluate(async ({control, defaultValue}) => {
            const {h, createRoot} = await import('/index.js')
            const host = document.querySelector('output')
            createRoot(host).render(h('form', null,
                h('input', {value: control, defaultValue}),
                h('textarea', {value: control, defaultValue}),
                h('input', {type: 'checkbox', checked: control, defaultChecked: true}),
                h('input', {type: 'radio', checked: control, defaultChecked: true})))

            const form = host.firstChild
            const read = () => Array.from(form.elements, field => {
                const checkable = field.type === 'checkbox' || field.type === 'radio'
                return checkable ? field.checked : field.value
            })

            const initial = read()
            form.reset()
            return [initial, read()]
        }, {control, defaultValue})

        const defaults = [String(defaultValue), String(defaultValue), true, true]
        assert.deepEqual(result, [defaults, defaults])
    })
}

for (const {priorAction, recovery} of cartesian({
    priorAction: [false, true],
    recovery: [2, 0],
})) {
    test(`a rejected reducer action does not poison later batches [priorAction=${priorAction}, recovery=${recovery}]`, async t => {
        const page = await openRuntime(t)
        const result = await page.evaluate(async ({priorAction, recovery}) => {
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
            if (priorAction) {
                dispatch(5)
            }

            dispatch(-1)
            await Promise.resolve()
            dispatch(recovery)
            await Promise.resolve()
            return [events, host.textContent]
        }, {priorAction, recovery})

        const actions = priorAction ? [5, -1] : [-1]
        assert.deepEqual(result, [[...actions, 'negative', recovery], String(1 + recovery)])
    })
}

for (const {jsx, initial} of cartesian({
    jsx: [true, false],
    initial: [
        {order: 'abcdef', minimum: [0, 1, 1, 2, 2, 3, 5, 3]},
        {order: 'fedcba', minimum: [5, 4, 4, 4, 4, 4, 0, 3]},
    ],
})) {
    test(`a keyed reorder moves only the rows outside the longest ordered subsequence [jsx=${jsx}, ${initial.order}]`, async t => {
        const page = await openRuntime(t)
        const moves = await page.evaluate(async ({jsx, start}) => {
            const {h, createRoot, useState, GenList} = await import('/index.js')
            function Row({id}) {
                return h('i', null, useState(id)[0])
            }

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
            render(start)
            const nodes = [...host.children]
            const results = []
            for (const order of ['abcdef', 'bcdefa', 'fabcde', 'cdefab', 'efabcd', 'badcfe', 'fedcba', 'cafbed']) {
                render(start)
                observer.takeRecords()
                render(order)
                if (host.textContent !== order || nodes.some(node => node.parentNode !== host)) {
                    throw new Error('Lost row identity or order for ' + order)
                }

                results.push(observer.takeRecords().reduce((n, entry) => n + entry.addedNodes.length, 0))
            }

            return results
        }, {jsx, start: initial.order})

        assert.deepEqual(moves, initial.minimum)
    })
}

for (const {field, key} of cartesian({
    field: ['input', 'textarea'],
    key: ['k', '7'],
})) {
    test(`page shortcuts ignore edits inside a shadow root [${field}, ${key}]`, async t => {
        const page = await openRuntime(t)
        await page.evaluate(async ({field, key}) => {
            const {GenOptimizer, GenScene} = await import('/index.js')
            const engine = new GenOptimizer(document.querySelector('canvas'), {keyboardTarget: window})
            const output = document.querySelector('output')
            engine.registerAction(key, action => output.append(action))
            await engine.runWithScene(new GenScene(engine))
            const shadow = document.body.appendChild(document.createElement('div')).attachShadow({mode: 'open'})
            shadow.appendChild(document.createElement(field)).focus()
        }, {field, key})

        await page.keyboard.press(key)
        assert.equal(await page.locator(field).inputValue(), key)
        assert.equal(await page.locator('output').innerText(), '')
        await page.locator('button').focus()
        await page.keyboard.press(key)
        assert.equal(await page.locator('output').innerText(), 'downup')
    })
}

for (const {batchCount, step} of cartesian({
    batchCount: [false, true],
    step: [1, -1],
})) {
    test(`a child render error drops only the failed parent batch [batchCount=${batchCount}, step=${step}]`, async t => {
        const page = await openRuntime(t)
        const result = await page.evaluate(async ({batchCount, step}) => {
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
                function fail() {
                    setValue(1)
                    if (batchCount) {
                        setCount(5)
                    }
                }

                return [
                    h('button', {id: 'bad', onClick: fail}),
                    h('button', {id: 'ok', onClick: () => setCount(n => n + step)}, count),
                    h(Child, {value}),
                ]
            }

            root.render(h(Parent))
            for (const target of ['#bad', '#ok', '#ok']) {
                host.querySelector(target).click()
                await Promise.resolve()
            }

            return [events, host.textContent]
        }, {batchCount, step})

        const events = [[0, 0], [1, batchCount ? 5 : 0], 'child', [0, step], [0, 2 * step]]
        assert.deepEqual(result, [events, `${2 * step}0`])
    })
}
