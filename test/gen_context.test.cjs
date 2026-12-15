const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

for (const {fallback, inner} of cartesian({
    fallback: ['default', null],
    inner: ['inner', undefined],
})) {
    test(`context crosses skipped ancestors and respects nested providers and independent roots [default=${fallback}, inner=${inner}]`, async t => {
        const page = await openRuntime(t, '<main></main><aside></aside>')
        const result = await page.evaluate(async ({fallback, inner}) => {
            const {createContext, createRoot, GenComponent, h, memo, useContext} = await import('/index.js')
            const theme = createContext(fallback)
            const Inner = memo(theme.Provider)
            const host = document.querySelector('main')
            const aside = document.querySelector('aside')
            const root = createRoot(host)
            const other = createRoot(aside)
            const renders = []
            const Read = memo(({id}) => {
                const value = useContext(theme)
                renders.push([id, value])
                return String(value)
            })

            class Gate extends GenComponent {
                shouldComponentUpdate() {
                    return false
                }

                render() {
                    renders.push('gate')
                    return h('section', null, h(Read, {id: 'outer'}),
                        h(Inner, {value: inner}, h(Read, {id: 'inner'})),
                        h(theme.Consumer, {children: value => String(value)}))
                }
            }

            const snapshots = []
            function render(value) {
                root.render(h(theme.Provider, {value}, h(Gate)))
                snapshots.push(host.textContent)
            }

            render('light')
            other.render(h(Read, {id: 'other'}))
            render('dark')
            render(undefined)
            root.unmount()
            snapshots.push(aside.textContent)
            other.unmount()
            return {renders, snapshots}
        }, {fallback, inner})

        assert.deepEqual(result.snapshots, [
            `light${inner}light`, `dark${inner}dark`, `undefined${inner}undefined`, String(fallback),
        ])

        assert.deepEqual(result.renders, [
            'gate', ['outer', 'light'], ['inner', inner], ['other', fallback],
            ['outer', 'dark'], ['outer', undefined],
        ])
    })
}

const signedZeros = [
    {from: 0, to: -0, text: '-0'},
    {from: -0, to: 0, text: '0'},
]

for (const {zero, update} of cartesian({
    zero: signedZeros,
    update: ['functional', 'direct'],
})) {
    test(`contextType and useContext see Object.is changes despite skipped props and an equal state update [to ${zero.text}, ${update}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({zero, update}) => {
            const {createContext, createRoot, h, memo, PureComponent, useContext, useState} = await import('/index.js')
            const number = createContext(42)
            const host = document.querySelector('main')
            const root = createRoot(host)
            const renders = []
            const format = value => Object.is(value, -0) ? '-0' : String(value)
            let set
            const Hook = memo(() => {
                const value = useContext(number)
                const [count, setCount] = useState(0)
                set = setCount
                renders.push(['hook', value])
                return [count, '/', format(value), '/']
            }, () => true)

            class Label extends PureComponent {
                static contextType = number

                render() {
                    renders.push(['class', this.context])
                    return format(this.context)
                }
            }

            const Group = memo(() => [h(Hook), h(Label)])
            function render(value) {
                root.render(h(number.Provider, {value}, h(Group)))
            }

            render(NaN)
            render(NaN)
            render(zero.from)
            if (update === 'functional') {
                set(n => n)
            } else {
                set(0)
            }

            render(zero.to)
            await Promise.resolve()
            const text = host.textContent
            root.unmount()
            return {renders, text}
        }, {zero, update})

        assert.equal(result.text, `0/${zero.text}/${zero.text}`)
        assert.deepEqual(result.renders, [
            ['hook', NaN], ['class', NaN], ['hook', zero.from], ['class', zero.from],
            ['hook', zero.to], ['class', zero.to],
        ])
    })
}

for (const {skipped, step} of cartesian({
    skipped: [[2], [2, 3]],
    step: [1, -1],
})) {
    test(`memo compares against rendered props across skipped renders and local state updates [skip ${skipped.join('+')}, step ${step}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({skipped, step}) => {
            const {createRoot, h, memo, useState} = await import('/index.js')
            const host = document.querySelector('main')
            const root = createRoot(host)
            const events = []
            const Counter = memo(({label}) => {
                const [count, set] = useState(0)
                events.push(['render', label, count])
                return h('button', {onClick: () => set(count + step)}, label, count)
            }, (previous, next) => {
                events.push(['compare', previous.version, next.version])
                return previous.label === next.label
            })

            root.render(h(Counter, {label: 'A', version: 1}))
            for (const version of skipped) {
                root.render(h(Counter, {label: 'A', version}))
            }

            host.firstChild.click()
            await Promise.resolve()
            root.render(h(Counter, {label: 'B', version: skipped.at(-1) + 1}))
            const text = host.textContent
            root.unmount()
            return {events, text}
        }, {skipped, step})

        assert.equal(result.text, `B${step}`)
        assert.deepEqual(result.events, [
            ['render', 'A', 0],
            ...skipped.map(version => ['compare', 1, version]),
            ['render', 'A', step], ['compare', 1, skipped.at(-1) + 1], ['render', 'B', step],
        ])
    })
}

for (const {prop, state} of cartesian({
    prop: signedZeros,
    state: signedZeros,
})) {
    test(`memo and PureComponent shallowly compare props and state with Object.is [prop to ${prop.text}, state to ${state.text}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({prop, state}) => {
            const {createRoot, h, memo, PureComponent} = await import('/index.js')
            const root = createRoot(document.querySelector('main'))
            const functions = []
            const classes = []
            let counter
            const Label = memo(({value}) => {
                functions.push(value)
                return String(value)
            })

            class Counter extends PureComponent {
                state = {count: NaN}

                render({value}) {
                    counter = this
                    classes.push([value, this.state.count])
                    return String(value)
                }
            }

            for (const value of [NaN, NaN, prop.from, prop.to]) {
                root.render([h(Label, {value}), h(Counter, {value})])
            }

            for (const count of [NaN, state.from, state.to]) {
                counter.setState({count})
                await Promise.resolve()
            }

            root.unmount()
            return {functions, classes}
        }, {prop, state})

        assert.deepEqual(result.functions, [NaN, prop.from, prop.to])
        assert.deepEqual(result.classes, [
            [NaN, NaN], [prop.from, NaN], [prop.to, NaN],
            [prop.to, state.from], [prop.to, state.to],
        ])
    })
}

for (const {initial, next} of cartesian({
    initial: [1, 0],
    next: [2, '1'],
})) {
    test(`directly mounted PureComponent updates when primitive props change [from ${initial}, to ${JSON.stringify(next)}]`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const result = await page.evaluate(async ({initial, next}) => {
            const {PureComponent} = await import('/index.js')
            const host = document.querySelector('main')
            const renders = []
            class Label extends PureComponent {
                render(value) {
                    renders.push(value)
                    return value
                }
            }

            const label = new Label().mount(host, initial)
            label.buildWith(next)
            const text = host.textContent
            label.unmount()
            return {text, renders}
        }, {initial, next})

        assert.equal(result.text, String(next))
        assert.deepEqual(result.renders, [initial, next])
    })
}

for (const {noticeFirst, reader} of cartesian({
    noticeFirst: [true, false],
    reader: ['useContext', 'contextType'],
})) {
    test(`context skips unmounted children and reaches ${reader} with noticeFirst=${noticeFirst}`, async t => {
        const page = await openRuntime(t, '<main></main>')
        const text = await page.evaluate(async ({noticeFirst, reader}) => {
            const {createContext, createRoot, GenComponent, h, memo, useContext} = await import('/index.js')
            const host = document.querySelector('main')
            const root = createRoot(host)
            const theme = createContext('default')
            class Notice extends GenComponent {
                render() {
                    return h('button', {onClick: () => this.unmount()}, 'dismiss')
                }
            }

            class Label extends GenComponent {
                static contextType = theme

                render() {
                    return this.context
                }
            }

            const useHook = reader === 'useContext'
            const Read = useHook ? () => useContext(theme) : Label
            const Panel = memo(() => noticeFirst ? [h(Notice), h(Read)] : [h(Read), h(Notice)])
            root.render(h(theme.Provider, {value: 'light'}, h(Panel)))
            host.querySelector('button').click()
            root.render(h(theme.Provider, {value: 'dark'}, h(Panel)))
            const result = host.textContent
            root.unmount()
            return result
        }, {noticeFirst, reader})

        assert.equal(text, 'dark')
    })
}
