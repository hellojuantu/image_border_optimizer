const assert = require('node:assert/strict')
const path = require('node:path')
const {test} = require('node:test')
const {cartesian} = require('../../../test-support/cartesian.cjs')
const {openRuntime} = require('../../../test-support/runtime.cjs')

async function compare({name, initial}) {
    const {React, ReactDOM} = window
    const gen = await import('/index.js')

    async function run(api) {
        const {createElement: h, useState, useReducer, useRef, useMemo, useCallback, useLayoutEffect, useEffect} = api
        const host = document.createElement('main')
        host.textContent = initial
        document.body.append(host)
        const {createRoot, createPortal} = api === React ? ReactDOM : api
        const root = createRoot(host)
        const trace = []
        const log = (...entry) => {
            trace.push(entry)
        }

        const tick = () => new Promise(resolve => setTimeout(resolve, 0))
        async function render(Component, props, settled) {
            const mount = () => root.render(h(Component, props))
            if (api === React) {
                ReactDOM.flushSync(mount)
            } else {
                mount()
            }

            await (settled ?? tick())
            log('rendered', host.textContent)
        }

        async function click() {
            host.querySelector('button').click()
            await tick()
            log('clicked', host.textContent)
        }

        if (name === 'state batching') {
            let first
            function Counter() {
                const [n, set] = useState(() => {
                    log('init')
                    return 2
                })

                first ??= set
                log('render', n, set === first)
                function update() {
                    set(n + 1)
                    set(n + 1)
                    set(value => value * 2)
                    set(value => value + 1)
                    log('inside', n, host.textContent)
                }

                return h('button', {onClick: update}, n)
            }

            await render(Counter)
            await click()
            await click()
        } else if (name === 'replacement and function values') {
            function Value() {
                const [info, setInfo] = useState({old: true})
                const [format, setFormat] = useState(() => JSON.stringify)
                const count = useRef(0)
                function update() {
                    count.current++
                    setInfo({value: count.current})
                    setFormat(() => data => JSON.stringify(Object.keys(data)))
                }

                return h('button', {onClick: update}, count.current, format(info))
            }

            await render(Value)
            await click()
            await click()
        } else if (name === 'reducer and incoming props') {
            let first
            function Child({step, change}) {
                function add(n, action) {
                    log('reduce', arguments.length, n, action, step)
                    return n + action * step
                }

                const [total, dispatch] = useReducer(add, 3, seed => {
                    log('init', seed)
                    return seed * 2
                })

                first ??= dispatch
                log('render', step, total, dispatch === first)
                function update() {
                    dispatch(1)
                    change(step + 1)
                    dispatch(2)
                    log('inside', total, host.textContent)
                }

                return h('button', {onClick: update}, total)
            }

            function Parent() {
                const [step, change] = useState(1)
                return h('section', null, h(Child, {step, change}))
            }

            await render(Parent)
            await click()
            await click()
        } else if (name === 'ref, memo and callback identity') {
            let last
            function Value({dep, label}) {
                const ref = useRef(label)
                const memo = useMemo(() => {
                    log('compute', label)
                    return {value: String(1 / dep)}
                }, [dep])

                const callback = useCallback(() => String(1 / dep), [dep])
                log('identity', ref === last?.ref, memo === last?.memo, callback === last?.callback)
                last = {ref, memo, callback}
                return h('span', null, ref.current, memo.value, callback())
            }

            for (const [label, dep] of [NaN, NaN, 0, -0, -0].entries()) {
                await render(Value, {label, dep})
            }
        } else if (name === 'equal state') {
            let next
            function Value() {
                const [n, set] = useState(NaN)
                useLayoutEffect(() => log('commit', String(1 / n)))
                return h('button', {onClick: () => set(next)}, String(1 / n))
            }

            await render(Value)
            for (next of [NaN, 0, -0, -0, n => n]) {
                await click()
            }
        } else if (name === 'effect dependencies and ref cleanup') {
            function Value({value, label}) {
                const ref = useRef(null)
                const record = phase => log(phase, label, ref.current?.textContent, ref.current?.isConnected)
                useLayoutEffect(() => {
                    record('layout')
                    return () => record('layout cleanup')
                }, [value])

                useEffect(() => {
                    record('passive')
                    return () => record('passive cleanup')
                }, [value])

                useEffect(() => {
                    record('once')
                    return () => record('once cleanup')
                }, [])

                useEffect(() => {
                    record('always')
                    return () => record('always cleanup')
                })

                return h('span', {ref}, label)
            }

            await render(Value, {value: 1, label: 'first'})
            await render(Value, {value: 1, label: 'second'})
            await render(Value, {value: 2, label: 'third'})
        } else if (name === 'parent and sibling effects') {
            function useTrace(id, n) {
                useLayoutEffect(() => {
                    log('layout', id, n, host.textContent)
                    return () => log('layout cleanup', id, n)
                }, [n])

                useEffect(() => {
                    log('passive', id, n, host.textContent)
                    return () => log('passive cleanup', id, n)
                }, [n])
            }

            function Child({id, n}) {
                useTrace(id, n)
                return h('span', null, id, n)
            }

            function Parent({n}) {
                useTrace('parent', n)
                return h('div', null, h(Child, {id: 'a', n}), h(Child, {id: 'b', n}))
            }

            await render(Parent, {n: 0})
            await render(Parent, {n: 1})
        } else if (name === 'updates from effects') {
            const done = Promise.withResolvers()
            function Counter() {
                const [n, set] = useState(0)
                useLayoutEffect(() => {
                    log('layout', n, host.textContent)
                    if (n === 0) {
                        set(1)
                    }
                }, [n])

                useEffect(() => {
                    log('passive', n, host.textContent)
                    if (n === 1) {
                        set(value => value + 1)
                        set(value => value + 1)
                    } else if (n === 3) {
                        done.resolve()
                    }
                }, [n])

                return h('span', null, n)
            }

            const timer = setTimeout(() => done.reject(new Error('Missing final effect')), 2000)
            try {
                await render(Counter, {}, done.promise)
            } finally {
                clearTimeout(timer)
            }
        } else if (name === 'effects after reorder and deletion') {
            const setters = {}
            function Row({id, version}) {
                const [n, set] = useState(0)
                setters[id] = set
                useLayoutEffect(() => {
                    log('layout', id)
                    return () => log('layout cleanup', id)
                }, [n, version])

                useEffect(() => {
                    log('passive', id)
                    return () => log('passive cleanup', id)
                }, [n, version])

                return id + n
            }

            function List({ids}) {
                return [...ids].map(id => h(Row, {key: id, id, version: ids.length}))
            }

            await render(List, {ids: 'ab'})
            await render(List, {ids: 'ba'})
            const update = () => {
                setters.b(1)
                setters.a(1)
            }

            if (api === React) {
                ReactDOM.flushSync(update)
            } else {
                update()
            }

            await tick()
            log('updated', host.textContent)
            await render(List, {ids: 'b'})
        } else if (name === 'keyed reorder and remount') {
            const setters = {}
            function Row({id}) {
                const [n, set] = useState(0)
                useEffect(() => {
                    setters[id] = set
                    log('mount', id)
                    return () => log('unmount', id)
                }, [])

                return h('button', {onClick: () => set(n + 1)}, id, n)
            }

            function List({ids}) {
                return h('section', null, ids.map(id => h(Row, {key: id, id})))
            }

            await render(List, {ids: ['a', 'b']})
            const a = host.querySelector('button')
            const stale = setters.a
            await click()
            await render(List, {ids: ['b', 'a']})
            log('moved', a === host.querySelector('button:last-child'))
            await render(List, {ids: ['b']})
            await render(List, {ids: ['a', 'b']})
            stale(99)
            await tick()
            log('remounted', a !== host.querySelector('button'), host.textContent)
        } else if (name === 'context through memo') {
            const Theme = api.createContext('default')
            const Read = api.memo(function Read({id}) {
                const theme = api.useContext(Theme)
                useLayoutEffect(() => log('commit', id, theme))
                return h('span', null, theme)
            })

            function App({value}) {
                return h('div', null, h(Read, {id: 'outside'}),
                    h(Theme.Provider, {value}, h(Read, {id: 'inside'}),
                        h(Theme.Provider, {value: 'local'}, h(Read, {id: 'nested'}))))
            }

            for (const value of ['light', 'light', 'dark']) {
                await render(App, {value})
            }
        } else if (name === 'pure component props and state') {
            class Counter extends api.PureComponent {
                state = {n: 0}

                componentDidUpdate() {
                    log('updated', this.props.step, this.state.n)
                }

                render() {
                    const onClick = () => this.setState({n: this.props.step})
                    return h('button', {onClick}, this.props.step, '/', this.state.n)
                }
            }

            await render(Counter, {step: 1})
            await render(Counter, {step: 1})
            await click()
            await click()
            await render(Counter, {step: 2})
            await click()
        } else if (name === 'portal target and context') {
            const Theme = api.createContext('default')
            const first = document.createElement('aside')
            const second = document.createElement('aside')
            document.body.append(first, second)
            function Panel() {
                const theme = api.useContext(Theme)
                const [n, set] = useState(0)
                return h('button', {onClick: () => set(n + 1)}, theme, n)
            }

            function App({target, value}) {
                return h(Theme.Provider, {value}, 'anchor', target && createPortal(h(Panel), target))
            }

            await render(App, {target: first, value: 'light'})
            const button = first.querySelector('button')
            button.click()
            await tick()
            log('clicked', first.textContent)
            await render(App, {target: first, value: 'dark'})
            log('updated', first.textContent, button === first.querySelector('button'))
            await render(App, {target: second, value: 'moved'})
            log('moved', first.textContent, second.textContent, button.isConnected)
            await render(App, {target: null, value: 'closed'})
            log('closed', second.textContent)
            first.remove()
            second.remove()
        } else if (name === 'keyed field IDs') {
            function Field({name}) {
                const id = api.useId()
                return h('div', null, h('label', {htmlFor: id}, name), h('input', {id}))
            }

            function Form({order}) {
                return [...order].map(name => h(Field, {key: name, name}))
            }

            const ids = new Map()
            for (const order of ['ab', 'ba', 'b', 'ab']) {
                await render(Form, {order})
                for (const label of host.querySelectorAll('label')) {
                    const field = label.nextElementSibling
                    if (!ids.has(field.id)) {
                        ids.set(field.id, ids.size)
                    }

                    log('field', label.textContent, label.control === field, ids.get(field.id))
                }
            }
        } else if (name === 'imperative handle replacement') {
            function Field({handleRef, value}) {
                const node = useRef(null)
                api.useImperativeHandle(handleRef, () => ({text: node.current.textContent}), [value])
                return h('span', {ref: node}, value)
            }

            const handleRef = api.createRef()
            await render(Field, {handleRef, value: 'a'})
            const first = handleRef.current
            await render(Field, {handleRef, value: 'a'})
            log('stable', first.text, first === handleRef.current)
            const callback = handle => log('handle', handle?.text ?? null, handleRef.current === null)
            await render(Field, {handleRef: callback, value: 'a'})
            await render(Field, {handleRef: callback, value: 'b'})
        } else if (name === 'external store subscription') {
            function store(value) {
                const listeners = new Set()
                return {
                    subscribe(listener) {
                        listeners.add(listener)
                        log('subscribe', value)
                        return () => {
                            listeners.delete(listener)
                            log('unsubscribe', value)
                        }
                    },
                    getSnapshot: () => value,
                    publish(next) {
                        value = next
                        log('publish', value, listeners.size)
                        listeners.forEach(listener => listener())
                    },
                }
            }

            function View({source}) {
                const value = api.useSyncExternalStore(source.subscribe, source.getSnapshot)
                useLayoutEffect(() => log('commit', value))
                return h('span', null, value)
            }

            const first = store('a')
            const second = store('b')
            await render(View, {source: first})
            for (const next of ['a', 'changed']) {
                first.publish(next)
                await tick()
                log('snapshot', host.textContent)
            }

            await render(View, {source: second})
            first.publish('stale')
            second.publish('current')
            await tick()
            log('snapshot', host.textContent)
        } else if (name === 'class error boundary') {
            const Base = api === React ? React.Component : gen.GenComponent
            class Boundary extends Base {
                state = {message: null}

                static getDerivedStateFromError(error) {
                    return {message: error.message}
                }

                componentDidCatch(error, info) {
                    log('caught', error.message, info.componentStack.includes('Child'), host.textContent)
                }

                render() {
                    return this.state.message ?? this.props.children
                }
            }

            function Child({fail}) {
                if (fail) {
                    throw new Error('broken')
                }

                return 'ready'
            }

            function App({fail, version}) {
                return h(Boundary, {key: version}, h(Child, {fail}))
            }

            await render(App, {fail: false, version: 1})
            await render(App, {fail: true, version: 1})
            await render(App, {fail: false, version: 1})
            await render(App, {fail: false, version: 2})
        } else if (name === 'keyed fragment ranges') {
            function Pair({id, hidden}) {
                const [label] = useState(id)
                if (hidden) {
                    return null
                }

                return [h('input', {key: 'field', defaultValue: label}), h('b', {key: 'name'}, label)]
            }

            function List({order, hide}) {
                return h('div', null, '[', [...order].map(id => h(Pair, {key: id, id, hidden: hide === id})), ']')
            }

            await render(List, {order: 'abc'})
            const field = host.querySelector('input')
            field.value = 'draft'
            field.focus()
            field.setSelectionRange(1, 4)
            for (const [order, hide] of [['cab'], ['dca', 'c'], ['adc'], ['a']]) {
                await render(List, {order, hide})
                log('identity', field.isConnected, document.activeElement === field, field.selectionStart, field.selectionEnd)
                log('fields', [...host.querySelectorAll('input')].map(input => input.value))
            }
        } else if (name === 'identity by type and key') {
            function Input() {
                return h('input', {defaultValue: 'initial'})
            }

            function Other() {
                return h('input', {defaultValue: 'other'})
            }

            function Editor({type, id}) {
                return h(type, {key: id})
            }

            let previous
            for (const [type, id] of [[Input, 1], [Input, 1], [Other, 1], [Other, 2]]) {
                await render(Editor, {type, id})
                const field = host.firstChild
                log('field', field === previous, field.value)
                field.value = 'edited'
                previous = field
            }
        } else if (name === 'controlled form updates') {
            function Fields({value, checked, selected}) {
                return h('form', null, h('input', {value, readOnly: true}),
                    h('input', {type: 'checkbox', checked, readOnly: true}),
                    h('select', {multiple: true, value: selected, onChange() {}},
                        ['a', 'b', 'c'].map(id => h('option', {key: id, value: id}, id))))
            }

            for (const value of ['first', 'first', 'second']) {
                const checked = value === 'first'
                await render(Fields, {value, checked, selected: checked ? ['a', 'c'] : ['b']})
                const [text, box, select] = host.firstChild.elements
                log(text.value, box.checked, [...select.selectedOptions].map(option => option.value))
                text.value = 'local edit'
                box.checked = !checked
                select.selectedIndex = 0
            }
        } else if (name === 'event update and release') {
            function Buttons({name}) {
                return h('div', {onClickCapture: () => log('before', name), onClick: () => log('after', name)},
                    h('button', {onClick: name ? () => log('button', name) : undefined}, 'Run'))
            }

            for (const name of ['first', 'next', null]) {
                await render(Buttons, {name})
                await click()
            }

            const old = host.querySelector('button')
            await render(() => null)
            old.click()
        } else if (name === 'svg and style patch') {
            function Icon({active}) {
                const style = active ? {color: 'red', '--accent': 'teal'} : {color: 'blue'}
                return h('svg', {style, viewBox: '0 0 10 10', 'aria-hidden': active},
                    h('path', {d: 'M0 0L10 10'}), h('foreignObject', null, h('span', null, 'ink')))
            }

            for (const active of [true, false]) {
                await render(Icon, {active})
                const svg = host.firstChild
                log(svg.style.color, svg.style.getPropertyValue('--accent'), svg.getAttribute('aria-hidden'),
                    svg.getAttribute('viewBox'), svg.firstChild.namespaceURI, svg.querySelector('span').namespaceURI)
            }
        } else {
            throw new Error(name)
        }

        root.unmount()
        await tick()
        log('unmounted', host.textContent)
        host.remove()
        return trace
    }

    return {react: await run(React), gen: await run(gen)}
}

const modules = path.resolve(process.argv[2] || '.cache/react/node_modules')
const scripts = ['react', 'react-dom'].map(name => {
    assert.equal(require(path.join(modules, name, 'package.json')).version, '18.3.1')
    return path.join(modules, name, 'umd', name + '.production.min.js')
})

for (const {name, initial} of cartesian({
    name: ['state batching', 'replacement and function values', 'reducer and incoming props', 'ref, memo and callback identity',
        'equal state', 'effect dependencies and ref cleanup', 'parent and sibling effects', 'updates from effects',
        'keyed reorder and remount', 'effects after reorder and deletion', 'context through memo', 'pure component props and state',
        'portal target and context', 'keyed field IDs', 'imperative handle replacement', 'external store subscription',
        'class error boundary', 'keyed fragment ranges', 'identity by type and key',
        'controlled form updates', 'event update and release', 'svg and style patch'],
    initial: ['', 'Loading'],
})) {
    test(`${name} matches React DOM 18.3.1 [initial=${initial || 'empty'}]`, async t => {
        const page = await openRuntime(t, '<body></body>')
        for (const script of scripts) {
            await page.addScriptTag({path: script})
        }

        const {react, gen} = await page.evaluate(compare, {name, initial})
        assert.deepEqual(gen, react)
    })
}
