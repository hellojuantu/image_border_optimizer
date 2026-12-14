const assert = require('node:assert/strict')
const {test} = require('node:test')

const {ESLint} = require('eslint')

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

test('long calls and paired flags require named boolean arguments', async () => {
    assert.deepEqual(await findings(`
        scene.listen(area, type, finish, true)
        reconcile(container, before, view.children, owner, true)
        transform(true, false)
        new Selection(box, false, options)
    `), Array(4).fill('unnamed'))

    assert.deepEqual(await findings(`
        scene.listen(area, type, finish, {capture: true})
        transform(box, x, y, keepRatio)
        element.toggleAttribute('hidden', false)
        setOpen(true)
    `), [])
})

test('the inversion audit only reports repeated negative calls to local helpers', async () => {
    assert.deepEqual(await findings(`
        function prepareOutput() { return !busy() }
        function save() { if (!prepareOutput()) return }
        function exportImage() { if (!prepareOutput()) return }
        const ready = () => true
        if (!ready()) stop()
        if (!ready()) wait()
    `), ['inverted', 'inverted'])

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
