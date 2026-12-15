const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {openRuntime} = require('../test-support/runtime.cjs')

for (const {initial, order} of cartesian({
    initial: ['ab', 'adb'],
    order: ['bca', 'cba'],
})) {
    test(`keyed portals share a target without moving unrelated siblings or losing input focus [${initial} → ${order}]`, async t => {
        const page = await openRuntime(t, '<main></main><aside><b>before</b></aside>')
        const result = await page.evaluate(async ({initial, order}) => {
            const {h, createPortal, createRoot} = await import('/index.js')
            const host = document.querySelector('main')
            const target = document.querySelector('aside')
            const before = target.firstChild
            const root = createRoot(host)
            function Pair({id}) {
                return [id, h('input', {defaultValue: id})]
            }

            function render(ids) {
                root.render(['start', ids && createPortal([...ids].map(id => h(Pair, {id, key: id})), target, 'fields'),
                    createPortal(['other', h('button', {}, 'range')], target, 'actions'), 'end'])
            }

            render(initial)
            const field = target.querySelector('input')
            const button = target.querySelector('button')
            const after = document.createTextNode('after')
            target.append(after)
            field.value = 'edited'
            field.focus()
            render(order)
            const events = [host.textContent, target.textContent, field === button.previousElementSibling,
                document.activeElement === field, field.value]

            render(null)
            events.push(target.textContent, target.querySelector('button') === button)
            root.unmount()
            events.push(host.childNodes.length, target.childNodes.length, target.firstChild === before, target.lastChild === after)
            return events
        }, {initial, order})

        assert.deepEqual(result, ['startend', `before${order}otherrangeafter`, true, true, 'edited',
            'beforeotherrangeafter', true, 0, 2, true, true])
    })
}

for (const {route, clicks} of cartesian({
    route: [['left', 'right'], ['right', 'left']],
    clicks: [1, 2],
})) {
    const [start, end] = route
    test(`portal children read context through memo and remount when the target changes [${start} → ${end}, clicks=${clicks}]`, async t => {
        const page = await openRuntime(t, '<main></main><aside>left</aside><aside>right</aside>')
        const result = await page.evaluate(async ({start, end, clicks}) => {
            const {h, createRoot, createPortal, createContext, useContext, useState, useLayoutEffect, memo} = await import('/index.js')
            const root = createRoot(document.querySelector('main'))
            const [left, right] = document.querySelectorAll('aside')
            const targets = {left, right}
            const source = targets[start]
            const destination = targets[end]
            const Theme = createContext('default')
            const events = []
            function Panel() {
                const theme = useContext(Theme)
                const [count, set] = useState(0)
                useLayoutEffect(() => () => events.push('release'), [])
                return h('button', {onClick() {
                    events.push('click')
                    set(count + 1)
                }}, theme, count)
            }

            const Overlay = memo(({target}) => createPortal(h(Panel), target))
            function render(target, value) {
                root.render(h(Theme.Provider, {value}, h(Overlay, {target})))
            }

            render(source, 'light')
            const button = source.querySelector('button')
            for (let i = 0; i < clicks; i++) {
                button.click()
                await Promise.resolve()
            }

            render(source, 'dark')
            events.push(source.textContent, source.querySelector('button') === button)
            render(destination, 'dark')
            button.click()
            events.push(source.textContent, destination.textContent, button.isConnected)
            root.unmount()
            events.push(destination.textContent)
            return events
        }, {start, end, clicks})

        assert.deepEqual(result, [...Array(clicks).fill('click'), `${start}dark${clicks}`, true, 'release',
            start, `${end}dark0`, false, 'release', end])
    })
}

for (const {nested, click} of cartesian({
    nested: [false, true],
    click: ['button', 'span'],
})) {
    test(`portal children inherit source context while clicks follow the target DOM [nested=${nested}, click=${click}]`, async t => {
        const page = await openRuntime(t, '<main></main><aside></aside>')
        const events = await page.evaluate(async ({nested, click}) => {
            const {createContext, createPortal, createRoot, h, useContext} = await import('/index.js')
            const Theme = createContext('default')
            const root = createRoot(document.querySelector('main'))
            const target = document.querySelector('aside')
            const events = []
            target.addEventListener('click', () => events.push('capture'), true)
            target.addEventListener('click', () => events.push('bubble'))

            function Button() {
                const theme = useContext(Theme)
                const direct = click === 'button'
                return h('button', {onClick: () => events.push(theme)}, direct ? 'Open' : h('span', {}, 'Open'))
            }

            const portal = createPortal(h(Button), target)
            const content = nested ? h(Theme.Provider, {value: 'light'}, portal) : portal
            root.render(h(Theme.Provider, {value: 'dark'},
                h('section', {onClick: () => events.push('source')}, content)))

            target.querySelector(click).click()
            root.unmount()
            return events
        }, {nested, click})

        assert.deepEqual(events, ['capture', nested ? 'light' : 'dark', 'bubble'])
    })
}

for (const {multiple, sibling} of cartesian({
    multiple: [false, true],
    sibling: ['keep', '<b>keep</b>'],
})) {
    test(`a failed portal mount leaves unrelated target content intact and can be retried [multiple=${multiple}, ${sibling}]`, async t => {
        const page = await openRuntime(t, `<aside>${sibling}</aside>`)
        const result = await page.evaluate(async ({multiple}) => {
            const {h, createRoot, createPortal, createRef} = await import('/index.js')
            const root = createRoot(document.createDocumentFragment())
            const target = document.querySelector('aside')
            const before = target.firstChild
            const ref = createRef()
            function Fail() {
                throw new Error('failed')
            }

            const button = h('button', {ref}, 'ok')
            const portal = createPortal(multiple ? [button, h('span', {}, '!')] : button, target)
            const events = []
            try {
                root.render([portal, h(Fail)])
            } catch (error) {
                events.push(error.message, target.textContent, ref.current === null, target.firstChild === before)
            }

            root.render(portal)
            events.push(ref.current.isConnected, target.textContent)
            root.unmount()
            events.push(ref.current === null, target.textContent, target.firstChild === before)
            return events
        }, {multiple})

        const mounted = multiple ? 'keepok!' : 'keepok'
        assert.deepEqual(result, ['failed', 'keep', true, true, true, mounted, true, 'keep', true])
    })
}

for (const {destination, keyed} of cartesian({
    destination: ['left', 'right'],
    keyed: [false, true],
})) {
    test(`unmount releases a replaced portal after a sibling throws, target=${destination} keyed=${keyed}`, async t => {
        const page = await openRuntime(t, '<main></main><aside>left</aside><aside>right</aside>')
        const result = await page.evaluate(async ({destination, keyed}) => {
            const {h, createRoot, createPortal, createRef} = await import('/index.js')
            const [left, right] = document.querySelectorAll('aside')
            const events = []
            function Peer({fail}) {
                if (fail) {
                    throw new Error('peer')
                }

                return 'ready'
            }

            const root = createRoot(document.querySelector('main'))
            const ref = createRef()
            const key = keyed ? 'panel' : undefined
            const target = {left, right}[destination]
            root.render([createPortal('old', left, key), h(Peer)])
            try {
                root.render([createPortal(h('button', {ref}, 'new'), target, key), h(Peer, {fail: true})])
            } catch (error) {
                events.push(error.message)
            }

            root.unmount()
            events.push(left.textContent, right.textContent, ref.current === null)
            return events
        }, {destination, keyed})

        assert.deepEqual(result, ['peer', 'left', 'right', true])
    })
}

for (const {next, updates} of cartesian({
    next: [2, -1],
    updates: [1, 2],
})) {
    test(`a portal before its parent in the document still receives new props before queued state [step=${next}, updates=${updates}]`, async t => {
        const page = await openRuntime(t, '<aside></aside><main></main>')
        const result = await page.evaluate(async ({next, updates}) => {
            const {GenComponent, createRoot, createPortal, h, useState} = await import('/index.js')
            const host = document.querySelector('main')
            const target = document.querySelector('aside')
            const root = createRoot(host)
            let nextStep, counter
            class Counter extends GenComponent {
                state = {n: 0}

                render({step}) {
                    counter = this
                    return [step, '/', this.state.n]
                }
            }

            function Panel() {
                const [step, setStep] = useState(1)
                nextStep = setStep
                return createPortal(h(Counter, {step}), target)
            }

            root.render(h(Panel))
            for (let i = 0; i < updates; i++) {
                counter.setState(({n}, {step}) => ({n: n + step}))
            }

            nextStep(next)
            await Promise.resolve()
            const text = target.textContent
            root.unmount()
            return text
        }, {next, updates})

        assert.equal(result, `${next}/${updates * next}`)
    })
}
