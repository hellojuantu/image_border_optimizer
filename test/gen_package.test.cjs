const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cpSync, mkdtempSync, rmSync, writeFileSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {basename, join} = require('node:path')
const {pathToFileURL} = require('node:url')

test('a standalone ESM consumer can import and run the framework without InkTack', async t => {
    const dir = mkdtempSync(join(tmpdir(), 'gen-consumer-'))
    t.after(() => rmSync(dir, {recursive: true, force: true}))
    const pkg = join(dir, 'node_modules', '@inktack', 'gen-optimizer')
    cpSync(join(__dirname, '../packages/gen-optimizer'), pkg, {
        recursive: true,
        filter: path => basename(path) !== 'node_modules',
    })

    const manifest = require(join(pkg, 'package.json'))
    for (const field of ['dependencies', 'peerDependencies', 'optionalDependencies']) {
        assert.deepEqual(manifest[field] ?? {}, {}, field)
    }

    const consumer = join(dir, 'consumer.mjs')
    writeFileSync(consumer, "export * from '@inktack/gen-optimizer'")
    const api = await import(pathToFileURL(consumer).href)
    for (const name of ['GenComponent', 'GenList', 'GenOptimizer', 'GenScene', 'bindView', 'childSlot', 'h', 'createRef', 'createRoot']) {
        assert.equal(typeof api[name], 'function', name)
    }

    const events = []
    const counter = new api.GenComponent()
    counter.state = {count: 0}
    counter.render = () => events.push(counter.state.count)
    counter.componentDidMount = () => events.push('mounted')
    counter.componentDidUpdate = () => events.push('updated')
    counter.componentWillUnmount = () => events.push('unmounted')
    counter.buildWith()
    counter.setState(({count}) => ({count: count + 1}))
    await Promise.resolve()
    counter.unmount()
    assert.deepEqual(events, [0, 'mounted', 1, 'updated', 'unmounted'])
})

test('the project JSX transform respects key order on inputs and Fragments', () => {
    const {transformSync} = require('@babel/core')
    const source = `
        const {Fragment} = require('@inktack/gen-optimizer/jsx-runtime')
        const props = {key: 'first', title: 'row'}
        const rows = [<input {...props}/>, <input {...props} key="second"/>, <input key="second" {...props}/>]
        const group = {key: 'first'}
        const fragments = [<Fragment {...group} key="second"/>, <Fragment key="second" {...group}/>]
        module.exports = {
            rows: rows.map(row => [row.key, row.props.title]),
            fragments: fragments.map(fragment => fragment.key),
        }
    `

    const {code} = transformSync(source, {filename: 'rows.jsx'})
    const consumer = {}
    new Function('require', 'module', code)(require, consumer)
    assert.deepEqual(consumer.exports, {
        rows: [['first', 'row'], ['second', 'row'], ['first', 'row']],
        fragments: ['second', 'first'],
    })
})
