const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

test('context crosses skipped ancestors and respects nested providers and independent roots', async t => {
    const page = await openRuntime(t, '<main></main><aside></aside>')
    const result = await page.evaluate(async () => {
        const {createContext, createRoot, GenComponent, h, memo, useContext} = await import('/index.js')
        const theme = createContext('default')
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
                    h(Inner, {value: 'inner'}, h(Read, {id: 'inner'})),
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
    })

    assert.deepEqual(result.snapshots, ['lightinnerlight', 'darkinnerdark', 'undefinedinnerundefined', 'default'])
    assert.deepEqual(result.renders, [
        'gate', ['outer', 'light'], ['inner', 'inner'], ['other', 'default'],
        ['outer', 'dark'], ['outer', undefined],
    ])
})

test('contextType and useContext see Object.is changes despite skipped props and an equal state update', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
        const {createContext, createRoot, h, memo, PureComponent, useContext, useState} = await import('/index.js')
        const number = createContext(42)
        const host = document.querySelector('main')
        const root = createRoot(host)
        const renders = []
        const format = value => Object.is(value, -0) ? '-0' : String(value)
        let set
        const Hook = memo(() => {
            const value = useContext(number)
            const [count, update] = useState(0)
            set = update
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
        render(0)
        set(n => n)
        render(-0)
        await Promise.resolve()
        const text = host.textContent
        root.unmount()
        return {renders, text}
    })

    assert.equal(result.text, '0/-0/-0')
    assert.deepEqual(result.renders, [
        ['hook', NaN], ['class', NaN], ['hook', 0], ['class', 0], ['hook', -0], ['class', -0],
    ])
})

test('memo compares against rendered props across skipped renders and local state updates', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
        const {createRoot, h, memo, useState} = await import('/index.js')
        const host = document.querySelector('main')
        const root = createRoot(host)
        const events = []
        const Counter = memo(({label}) => {
            const [count, set] = useState(0)
            events.push(['render', label, count])
            return h('button', {onClick: () => set(count + 1)}, label, count)
        }, (previous, next) => {
            events.push(['compare', previous.version, next.version])
            return previous.label === next.label
        })

        root.render(h(Counter, {label: 'A', version: 1}))
        root.render(h(Counter, {label: 'A', version: 2}))
        host.firstChild.click()
        await Promise.resolve()
        root.render(h(Counter, {label: 'B', version: 3}))
        const text = host.textContent
        root.unmount()
        return {events, text}
    })

    assert.equal(result.text, 'B1')
    assert.deepEqual(result.events, [
        ['render', 'A', 0], ['compare', 1, 2], ['render', 'A', 1], ['compare', 1, 3], ['render', 'B', 1],
    ])
})

test('memo and PureComponent shallowly compare props and state with Object.is', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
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

        for (const value of [NaN, NaN, 0, -0]) {
            root.render([h(Label, {value}), h(Counter, {value})])
        }

        for (const count of [NaN, 0, -0]) {
            counter.setState({count})
            await Promise.resolve()
        }

        root.unmount()
        return {functions, classes}
    })

    assert.deepEqual(result.functions, [NaN, 0, -0])
    assert.deepEqual(result.classes, [[NaN, NaN], [0, NaN], [-0, NaN], [-0, 0], [-0, -0]])
})

test('directly mounted PureComponent updates when primitive props change', async t => {
    const page = await openRuntime(t, '<main></main>')
    const result = await page.evaluate(async () => {
        const {PureComponent} = await import('/index.js')
        const host = document.querySelector('main')
        class Label extends PureComponent {
            render(value) {
                return value
            }
        }

        const label = new Label().mount(host, 1)
        label.buildWith(2)
        const text = host.textContent
        label.unmount()
        return text
    })

    assert.equal(result, '2')
})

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
