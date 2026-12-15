const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

for (const {remount, wrapped} of cartesian({
    remount: ['a', 'b'],
    wrapped: [false, true],
})) {
    test(`IDs stay with keyed fields across moves and change on remount of ${remount}, wrapped=${wrapped}`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({remount, wrapped}) => {
            const {h, createRoot, useId} = await import('/index.js')
            const host = document.querySelector('main')
            const root = createRoot(host)
            function Field({name}) {
                const id = useId()
                const hint = useId()
                const nodes = [
                    h('label', {htmlFor: id}, name),
                    h('input', {id, 'aria-describedby': hint}),
                    h('span', {id: hint}),
                ]

                return wrapped ? h('div', {}, ...nodes) : nodes
            }

            function render(...names) {
                root.render(names.map(name => h(Field, {name, key: name})))
                return [...host.querySelectorAll('label')].map(label => {
                    const field = label.control
                    return [field.id, document.getElementById(field.getAttribute('aria-describedby')).id]
                })
            }

            const first = render('a', 'b')
            const moved = render('b', 'a')
            const removeA = remount === 'a'
            render(removeA ? 'b' : 'a')
            const last = render('a', 'b')
            root.unmount()
            return {first, moved, last}
        }, {remount, wrapped})

        const [a, b] = result.first
        const replaced = ['a', 'b'].indexOf(remount)
        const retained = 1 - replaced
        assert.equal(new Set([...a, ...b, ...result.last[replaced]]).size, 6)
        assert.deepEqual(result.moved, [b, a])
        assert.deepEqual(result.last[retained], result.first[retained])
    })
}

test('handles see mounted nodes and release the old ref before assigning a new one', async t => {
    const page = await openRuntime(t, '<main></main>')
    const log = await page.evaluate(async () => {
        const {h, createRoot, createRef, useImperativeHandle, useRef} = await import('/index.js')
        const root = createRoot(document.querySelector('main'))
        const events = []
        const ref = createRef()
        function Field({ref, value}) {
            const node = useRef(null)
            useImperativeHandle(ref, () => ({text: node.current.textContent}), [value])
            return h('span', {ref: node}, value)
        }

        root.render(h(Field, {ref, value: 'a'}))
        const first = ref.current
        root.render(h(Field, {ref, value: 'a'}))
        events.push(first.text, first === ref.current)
        function callback(handle) {
            events.push(handle ? [ref.current, handle.text] : 'detach')
        }

        function withCleanup(handle) {
            events.push(handle.text)
            return () => events.push('cleanup')
        }

        root.render(h(Field, {ref: callback, value: 'a'}))
        root.render(h(Field, {ref: callback, value: 'b'}))
        root.render(h(Field, {ref: withCleanup, value: 'b'}))
        root.unmount()
        return events
    })

    assert.deepEqual(log, ['a', true, [null, 'a'], 'detach', [null, 'b'], 'detach', 'b', 'cleanup'])
})

test('stores catch changes during subscription and update alongside an unchanged reducer', async t => {
    const page = await openRuntime(t, '<main></main>')
    const log = await page.evaluate(async () => {
        const {h, createRoot, useReducer, useSyncExternalStore} = await import('/index.js')
        const host = document.querySelector('main')
        const root = createRoot(host)
        const events = []
        let value = 1
        let notify
        function subscribe(listener) {
            events.push('subscribe')
            notify = listener
            value = 2
            return () => events.push('unsubscribe')
        }

        function View({factor}) {
            const [, dispatch] = useReducer(n => n, 0)
            const total = useSyncExternalStore(subscribe, () => factor * value)
            events.push(total)
            return h('button', {onClick: () => dispatch()}, total)
        }

        root.render(h(View, {factor: 1}))
        await new Promise(resolve => setTimeout(resolve, 0))
        events.push(host.textContent)
        notify()
        await Promise.resolve()
        root.render(h(View, {factor: 0}))
        value = 3
        notify()
        await Promise.resolve()
        root.render(h(View, {factor: 2}))
        host.firstChild.click()
        value = 4
        notify()
        await Promise.resolve()
        events.push(host.textContent)
        root.unmount()
        await Promise.resolve()
        return events
    })

    assert.deepEqual(log, [1, 'subscribe', 2, '2', 0, 6, 8, '8', 'unsubscribe'])
})

test('only a committed store can notify the view and unmount stops its listener', async t => {
    const page = await openRuntime(t, '<main></main>')
    const log = await page.evaluate(async () => {
        const {h, createRoot, useSyncExternalStore} = await import('/index.js')
        const root = createRoot(document.querySelector('main'))
        const events = []
        function store(name) {
            const source = {value: name}
            source.subscribe = listener => {
                events.push('start ' + name)
                source.notify = listener
                return () => events.push('stop ' + name)
            }

            return source
        }

        const first = store('a')
        const second = store('b')
        function View({source, fail}) {
            const value = useSyncExternalStore(source.subscribe, () => source.value)
            if (fail) {
                throw new Error('failed render')
            }

            events.push(value)
            return value
        }

        root.render(h(View, {source: first}))
        try {
            root.render(h(View, {source: second, fail: true}))
        } catch (error) {
            events.push(error.message)
        }

        first.value = 'c'
        first.notify()
        await Promise.resolve()
        root.render(h(View, {source: second}))
        await Promise.resolve()
        second.value = 'd'
        first.notify()
        await Promise.resolve()
        events.push('before notify')
        second.notify()
        await Promise.resolve()
        root.unmount()
        second.value = 'e'
        second.notify()
        await Promise.resolve()
        return events
    })

    assert.deepEqual(log, ['a', 'start a', 'failed render', 'c', 'b', 'stop a', 'start b', 'before notify', 'd', 'stop b'])
})

test('a layout render cannot publish an older handle over the committed one', async t => {
    const page = await openRuntime(t, '<main></main>')
    const log = await page.evaluate(async () => {
        const {createRoot, createRef, h, useImperativeHandle, useLayoutEffect} = await import('/index.js')
        const host = document.querySelector('main')
        const root = createRoot(host)
        const ref = createRef()
        const events = []

        function Panel({n}) {
            useLayoutEffect(() => {
                if (n === 1) {
                    root.render(h(Panel, {n: 2}))
                }
            }, [n])

            useImperativeHandle(ref, () => ({n}), [n])
            return n
        }

        root.render(h(Panel, {n: 1}))
        events.push(host.textContent, ref.current.n)
        root.unmount()
        events.push(ref.current)
        return events
    })

    assert.deepEqual(log, ['2', 2, null])
})

test('an effect replaced during its own setup releases both handles once', async t => {
    const page = await openRuntime(t, '<main></main>')
    const log = await page.evaluate(async () => {
        const {createRoot, h, useImperativeHandle} = await import('/index.js')
        const root = createRoot(document.querySelector('main'))
        const events = []
        function attach(n) {
            events.push(n)
            if (n === 1) {
                root.render(h(Panel, {n: 2}))
            }

            return () => events.push(-n)
        }

        function Panel({n}) {
            useImperativeHandle(attach, () => n, [n])
            return n
        }

        root.render(h(Panel, {n: 1}))
        root.unmount()
        return events
    })

    assert.deepEqual(log, [1, 2, -1, -2])
})
