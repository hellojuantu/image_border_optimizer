const {test} = require('node:test')
const assert = require('node:assert/strict')
const {openRuntime} = require('../../../test-support/runtime.cjs')

test('moving a portal retires its store listener and click handler even with an update queued', async t => {
    const page = await openRuntime(t, '<main></main><aside></aside><aside></aside>')
    const trace = await page.evaluate(async () => {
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
            root.render(h(Theme.Provider, {value}, createPortal(h(Button), target)))
        }

        render(left, 'light')
        await Promise.resolve()
        const old = left.querySelector('button')
        value = 1
        listeners[0]()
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
    })

    assert.deepEqual(trace, [
        'render light0', 'subscribe 1', 'render dark1', 'release 1', 'subscribe 2',
        [false, '', 'dark1'], ['click', 'dark1', true], 'render dark2', ['click', 'dark2', true],
        'release 2', [false, ''],
    ])
})
