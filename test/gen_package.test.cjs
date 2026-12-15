const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cpSync, mkdtempSync, rmSync, writeFileSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {basename, join} = require('node:path')
const {pathToFileURL} = require('node:url')
const {cartesian} = require('../test-support/cartesian.cjs')

for (const {entry, update} of cartesian({
    entry: ['consumer.mjs', 'consumer.js'],
    update: [
        {kind: 'functional', patch: ({count}) => ({count: count + 1}), expected: 1},
        {kind: 'object', patch: {count: -1}, expected: -1},
    ],
})) {
    test(`a standalone ESM consumer can import and run the framework without InkTack [${entry}, ${update.kind}]`, async t => {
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

        if (entry === 'consumer.js') {
            writeFileSync(join(dir, 'package.json'), JSON.stringify({type: 'module'}))
        }

        const consumer = join(dir, entry)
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
        counter.setState(update.patch)
        await Promise.resolve()
        counter.unmount()
        assert.deepEqual(events, [0, 'mounted', update.expected, 'updated', 'unmounted'])
    })
}

for (const {tag, placement} of cartesian({
    tag: [{name: 'input', props: {title: 'row'}}, {name: 'Fragment', props: {}}],
    placement: [
        {props: '{...props}', key: 'first'},
        {props: '{...props} key="second"', key: 'second'},
        {props: 'key="second" {...props}', key: 'first'},
    ],
})) {
    test(`the project JSX transform respects key order on <${tag.name} ${placement.props}/>`, () => {
        const {transformSync} = require('@babel/core')
        const source = `
            const {Fragment} = require('@inktack/gen-optimizer/jsx-runtime')
            const props = ${JSON.stringify({key: 'first', ...tag.props})}
            module.exports = <${tag.name} ${placement.props}/>
        `

        const {code} = transformSync(source, {filename: 'rows.jsx'})
        const consumer = {}
        new Function('require', 'module', code)(require, consumer)
        assert.equal(consumer.exports.key, placement.key)
        assert.deepEqual(consumer.exports.props, tag.props)
    })
}
