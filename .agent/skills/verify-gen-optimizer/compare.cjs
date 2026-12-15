const assert = require('node:assert/strict')
const path = require('node:path')
const {chromium} = require('playwright-core')
const {cartesian} = require('../../../test-support/cartesian.cjs')

async function compare({name, initial}) {
    const gen = await import('/index.js')
    const {React, ReactDOM} = window

    async function run(react) {
        const Base = react ? React.Component : gen.GenComponent
        const h = react ? React.createElement : gen.h
        const host = document.createElement('main')
        host.textContent = initial
        document.body.append(host)
        const root = react ? ReactDOM.createRoot(host) : gen.createRoot(host)
        const counters = {}
        const trace = []
        const record = label => trace.push([label, counters.a.state.n, counters.b.state.n, host.textContent])
        let parent

        function click() {
            const {a, b} = counters
            const add = ({n}, {step}) => ({n: n + step})
            const done = () => record('done')
            if (name === 'object' || name === 'functional') {
                const increment = () => a.setState(name === 'object' ? {n: a.state.n + 1} : add, done)
                increment()
                record('between')
                increment()
            } else if (name === 'new props' || name === 'remove') {
                a.setState(add, done)
                parent.setState(name === 'remove' ? {show: false} : {step: 5})
            } else if (name === 'null') {
                a.setState(() => null, done)
            } else if (name === 'force') {
                a.forceUpdate(done)
            } else if (name === 'nested') {
                a.setState({n: 1}, () => a.setState({n: 3}, done))
                a.setState({n: 2}, done)
            } else if (name === 'siblings' || name === 'sibling callback') {
                b.setState({n: 1}, () => record('b callback'))
                a.setState({n: 1}, () => {
                    record('a callback')
                    if (name === 'sibling callback') {
                        b.setState({n: 2}, done)
                    }
                })
            } else if (name === 'receiver') {
                a.setState(function (_state, props) {
                    return {n: this === a ? props.step : -1}
                }, done)
            } else if (name === 'skipped parent') {
                a.setState({n: 1}, done)
                parent.setState({step: 3}, () => record('parent callback'))
            } else {
                a.setState({n: name === 'equal' ? 0 : 1}, done)
            }

            record('inside')
        }

        class Counter extends Base {
            state = {n: 0}

            componentDidMount() {
                counters[this.props.id] = this
            }

            shouldComponentUpdate() {
                return !['skip', 'force'].includes(name)
            }

            componentDidUpdate() {
                record(this.props.id + ' updated')
            }

            componentWillUnmount() {
                record(this.props.id + ' removed')
            }

            render() {
                return h('button', {onClick: click}, this.state.n)
            }
        }

        class Parent extends Base {
            state = {show: true, step: 1}

            componentDidMount() {
                parent = this
            }

            shouldComponentUpdate() {
                return name !== 'skipped parent'
            }

            render() {
                const {step, show} = this.state
                return h('section', null, show && h(Counter, {key: 'a', id: 'a', step}), h(Counter, {key: 'b', id: 'b', step}))
            }
        }

        const mount = () => root.render(h(Parent, {}))
        if (react) {
            ReactDOM.flushSync(mount)
        } else {
            mount()
        }

        host.querySelector('button').click()
        await new Promise(resolve => setTimeout(resolve, 0))
        record('end')
        const result = trace.slice()
        root.unmount()
        host.remove()
        return result
    }

    return {react: await run(true), gen: await run(false)}
}

async function main() {
    const modules = path.resolve(process.argv[2] || '.cache/react/node_modules')
    const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || 'chrome'})
    try {
        const page = await browser.newPage()
        const errors = []
        page.on('pageerror', error => errors.push(error.message))
        await page.route('**/*', route => {
            const {origin, pathname} = new URL(route.request().url())
            if (origin !== 'https://runtime.test') {
                return route.abort()
            }

            if (pathname === '/') {
                return route.fulfill({contentType: 'text/html', body: '<body></body>'})
            }

            return route.fulfill({contentType: 'text/javascript', path: path.join('packages/gen-optimizer', pathname)})
        })

        await page.goto('https://runtime.test')
        for (const name of ['react', 'react-dom']) {
            assert.equal(require(path.join(modules, name, 'package.json')).version, '18.3.1')
            await page.addScriptTag({path: path.join(modules, name, 'umd', name + '.production.min.js')})
        }

        for (const {name, initial} of cartesian({
            name: ['object', 'functional', 'new props', 'null', 'equal', 'skip', 'force', 'nested', 'remove',
                'siblings', 'sibling callback', 'receiver', 'skipped parent'],
            initial: ['', 'Loading'],
        })) {
            const {gen, react} = await page.evaluate(compare, {name, initial})
            const label = `${name} [initial=${initial || 'empty'}]`
            assert.deepEqual(errors, [])
            assert.deepEqual(gen, react, label)
            console.log('Match', label)
        }
    } finally {
        await browser.close()
    }
}

main().catch(error => {
    console.error(error)
    process.exitCode = 1
})
