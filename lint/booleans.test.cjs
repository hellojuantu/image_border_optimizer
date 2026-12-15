const assert = require('node:assert/strict')
const {test} = require('node:test')

const {ESLint} = require('eslint')
const {cartesian} = require('../test-support/cartesian.cjs')

async function findings(source) {
    const {invertedPredicates, namedBooleanArguments} = await import('./booleans.mjs')
    const eslint = new ESLint({
        overrideConfigFile: true,
        overrideConfig: {
            plugins: {local: {rules: {invertedPredicates, namedBooleanArguments}}},
            rules: {'local/invertedPredicates': 'warn', 'local/namedBooleanArguments': 'error'},
        },
    })

    const [result] = await eslint.lintText(source)
    assert.equal(result.fatalErrorCount, 0)
    return result.messages.map(({messageId}) => messageId)
}

for (const {args, position} of cartesian({
    args: [
        {name: 'long', listen: 'area, type, finish', reconcile: 'container, before, view.children, owner'},
        {name: 'three arguments', listen: 'area, type', reconcile: 'container, before'},
    ],
    position: ['last', 'first'],
})) {
    test(`long calls require named boolean arguments [${args.name}, ${position}]`, async () => {
        const withFlag = values => position === 'last' ? `${values}, true` : `true, ${values}`
        assert.deepEqual(await findings(`
            scene.listen(${withFlag(args.listen)})
            reconcile(${withFlag(args.reconcile)})
        `), ['unnamed', 'unnamed'])
    })
}

for (const {callee, flags} of cartesian({
    callee: ['transform', 'new Selection'],
    flags: [
        {args: 'true, false', expected: ['unnamed']},
        {args: 'box, false, options', expected: ['unnamed']},
        {args: 'box, false', expected: []},
        {args: 'box, {visible: false}, options', expected: []},
    ],
})) {
    const call = `${callee}(${flags.args})`
    test(`boolean arguments in ${call}`, async () => {
        assert.deepEqual(await findings(call), flags.expected)
    })
}

for (const {flag, short} of cartesian({
    flag: ['{capture: true}', 'capture'],
    short: ['true', 'true, options'],
})) {
    test(`named flags and short calls are accepted [${flag}, ${short}]`, async () => {
        assert.deepEqual(await findings(`
            scene.listen(area, type, finish, ${flag})
            transform(box, x, y, keepRatio)
            element.toggleAttribute('hidden', false)
            setOpen(${short})
        `), [])
    })
}

for (const {scope, calls} of cartesian({
    scope: [
        {name: 'local', prefix: '', expected: ['inverted', 'inverted']},
        {name: 'exported', prefix: 'export ', expected: []},
    ],
    calls: ['repeated', 'single'],
})) {
    test(`the inversion audit only reports repeated negative calls to local helpers [${scope.name}, ${calls}]`, async () => {
        const repeated = calls === 'repeated'
        assert.deepEqual(await findings(`
            ${scope.prefix}function prepareOutput() { return !busy() }
            function save() { if (!prepareOutput()) return }
            ${repeated ? 'function exportImage() { if (!prepareOutput()) return }' : ''}
            ${scope.prefix}const ready = () => true
            if (!ready()) stop()
            ${repeated ? 'if (!ready()) wait()' : ''}
        `), repeated ? scope.expected : [])

        assert.deepEqual(await findings(`
            export function shallowEqual(a, b) { return a === b }
            const enabled = value => value > 0
            function check() { return true }
            function read() { return getValue() }
            !shallowEqual(a, b) || !shallowEqual(c, d)
            enabled(a) && !enabled(b)
            !check() || !check()
            onChange(check)
            !!read() && !!read()
        `), [])
    })
}
