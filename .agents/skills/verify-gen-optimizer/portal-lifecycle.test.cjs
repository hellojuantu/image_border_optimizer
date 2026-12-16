const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../../../test-support/cartesian.cjs')
const {openRuntime} = require('../../../test-support/runtime.cjs')

for (const {queued, changeKey} of cartesian({
    queued: [true, false],
    changeKey: [false, true],
})) {
    test(`moving a portal retires its store listener and click handler, queued=${queued}, changeKey=${changeKey}`, async t => {
        const page = await openRuntime(t, '<main></main><aside></aside><aside></aside>')
        const trace = await page.evaluate(async ({queued, changeKey}) => {
            const {createContext, createPortal, createRoot, h, useContext, useSyncExternalStore} = await import('/index.js')
            const root = createRoot(document.querySelector('main'))
            const [left, right] = document.querySelectorAll('aside')
            const Theme = createContext('default')
            const listeners = []
            const events = []
            let value = 0
            function subscribe(listener) {
                const id = listeners.push(listener)
                events.push('subscribe ' + id)
                return () => events.push('release ' + id)
            }

            function Button() {
                const theme = useContext(Theme)
                const count = useSyncExternalStore(subscribe, () => value)
                const label = theme + count
                events.push('render ' + label)
                return h('button', {onClick: event => events.push(['click', label, event.currentTarget === right.firstElementChild])}, label)
            }

            function render(target, value) {
                const key = changeKey ? value : undefined
                root.render(h(Theme.Provider, {value}, createPortal(h(Button), target, key)))
            }

            render(left, 'light')
            await Promise.resolve()
            const old = left.querySelector('button')
            value = 1
            if (queued) {
                listeners[0]()
            }

            render(right, 'dark')
            await Promise.resolve()
            const current = right.querySelector('button')
            events.push([old.isConnected, left.textContent, right.textContent])
            old.click()
            value = 2
            listeners[0]()
            await Promise.resolve()
            current.click()
            listeners[1]()
            await Promise.resolve()
            current.click()
            root.unmount()
            await Promise.resolve()
            events.push([current.isConnected, right.textContent])
            current.click()
            value = 3
            listeners.forEach(notify => notify())
            await Promise.resolve()
            return events
        }, {queued, changeKey})

        assert.deepEqual(trace, [
            'render light0', 'subscribe 1', 'render dark1', 'release 1', 'subscribe 2',
            [false, '', 'dark1'], ['click', 'dark1', true], 'render dark2', ['click', 'dark2', true],
            'release 2', [false, ''],
        ])
    })
}
