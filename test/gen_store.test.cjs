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

for (const {memoized, replaceNode} of cartesian({
    memoized: [true, false],
    replaceNode: [false, true],
})) {
    test(`handles see mounted nodes and release the old ref before assigning a new one [memoized=${memoized}, replaceNode=${replaceNode}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const log = await page.evaluate(async ({memoized, replaceNode}) => {
            const {h, createRoot, createRef, useImperativeHandle, useRef} = await import('/index.js')
            const root = createRoot(document.querySelector('main'))
            const events = []
            const ref = createRef()
            function Field({ref, value}) {
                const node = useRef(null)
                useImperativeHandle(ref, () => ({text: node.current.textContent}), memoized ? [value] : undefined)
                return h('span', {ref: node, key: replaceNode ? value : undefined}, value)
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
        }, {memoized, replaceNode})

        assert.deepEqual(log, ['a', memoized, [null, 'a'], 'detach', [null, 'b'], 'detach', 'b', 'cleanup'])
    })
}

for (const {duringSubscribe, factor} of cartesian({
    duringSubscribe: [2, 0],
    factor: [2, -1],
})) {
    test(`stores catch changes during subscription and update alongside an unchanged reducer [snapshot=${duringSubscribe}, factor=${factor}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const log = await page.evaluate(async ({duringSubscribe, factor}) => {
            const {h, createRoot, useReducer, useSyncExternalStore} = await import('/index.js')
            const host = document.querySelector('main')
            const root = createRoot(host)
            const events = []
            let value = 1
            let notify
            function subscribe(listener) {
                events.push('subscribe')
                notify = listener
                value = duringSubscribe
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
            root.render(h(View, {factor}))
            host.firstChild.click()
            value = 4
            notify()
            await Promise.resolve()
            events.push(host.textContent)
            root.unmount()
            await Promise.resolve()
            return events
        }, {duringSubscribe, factor})

        assert.deepEqual(log, [
            1, 'subscribe', duringSubscribe, String(duringSubscribe), 0,
            3 * factor, 4 * factor, String(4 * factor), 'unsubscribe',
        ])
    })
}

for (const {replacement, notified} of cartesian({
    replacement: ['b', 'c'],
    notified: ['d', 0],
})) {
    test(`only a committed store can notify the view and unmount stops its listener [replacement=${replacement}, notified=${notified}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const log = await page.evaluate(async ({replacement, notified}) => {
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
            const second = store(replacement)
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
            second.value = notified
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
        }, {replacement, notified})

        assert.deepEqual(log, [
            'a', 'start a', 'failed render', 'c', replacement, 'stop a',
            'start ' + replacement, 'before notify', notified, 'stop ' + replacement,
        ])
    })
}

for (const {renders, remount} of cartesian({
    renders: [
        {depth: 2, events: [1, 2, -1, -2]},
        {depth: 3, events: [1, 2, 3, -2, -1, -3]},
    ],
    remount: [false, true],
})) {
    const {depth} = renders
    test(`a layout render cannot publish an older handle over the committed one [depth=${depth}, remount=${remount}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const log = await page.evaluate(async ({depth, remount}) => {
            const {createRoot, createRef, h, useImperativeHandle, useLayoutEffect} = await import('/index.js')
            const host = document.querySelector('main')
            const root = createRoot(host)
            const ref = createRef()
            const events = []

            function Panel({n}) {
                useLayoutEffect(() => {
                    if (n < depth) {
                        root.render(h(Panel, {n: n + 1, key: remount ? n : undefined}))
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
        }, {depth, remount})

        assert.deepEqual(log, [String(depth), depth, null])
    })

    test(`an effect replaced during its own setup releases both handles once [depth=${depth}, remount=${remount}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const log = await page.evaluate(async ({depth, remount}) => {
            const {createRoot, h, useImperativeHandle} = await import('/index.js')
            const root = createRoot(document.querySelector('main'))
            const events = []
            function attach(n) {
                events.push(n)
                if (n < depth) {
                    root.render(h(Panel, {n: n + 1, key: remount ? n : undefined}))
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
        }, {depth, remount})

        assert.deepEqual(log, renders.events)
    })
}
