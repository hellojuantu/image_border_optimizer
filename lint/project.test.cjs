const assert = require('node:assert/strict')
const {test} = require('node:test')
const {ESLint} = require('eslint')
const {cartesian} = require('../test-support/cartesian.cjs')

async function rules(source, filePath = 'src/examples/data.js') {
    const [report] = await new ESLint().lintText(source + '\n', {filePath})
    assert.equal(report.fatalErrorCount, 0)
    return new Set(report.messages.map(message => message.ruleId))
}

for (const {path, rounding} of cartesian({
    path: ['src/examples/data.js', 'packages/gen-optimizer/dom.js'],
    rounding: ['round', 'floor'],
})) {
    test(`project configuration protects actual drawing calls, including rounded coordinates [${path}, Math.${rounding}]`, async () => {
        const original = `oval(Math.${rounding}(215 + radius * Math.cos(theta)), Math.${rounding}(220 + radius * Math.sin(theta)), 36, 36)`
        assert.ok((await rules(original, path)).has('inktack/readable-calls'))
        const negative = 'draw(-(100 + radius * Math.sin(theta)), -(220 + radius * Math.cos(theta)))'
        assert.ok((await rules(negative, path)).has('inktack/readable-calls'))
        assert.ok((await rules("scene.listen(document, 'click', handler, true)", path)).has('inktack/named-boolean-arguments'))
        assert.ok((await rules("import local from './draw'\nimport other from 'lib'", path)).has('inktack/grouped-imports'))
        assert.ok(!(await rules('draw(x + w / 2, y + h / 2)', path)).has('inktack/readable-calls'))
    })
}

for (const {kind, pair} of cartesian({
    kind: ['const', 'let'],
    pair: [
        {code: 'x = -1, y = -1', split: false},
        {code: 'cx = x + w / 2, cy = y + h / 2', split: false},
        {code: 'width = w, height = h', split: false},
        {code: 'crossings = 0, length = 0', split: true},
        {code: 'x = first(), y = next()', split: true},
        {code: 'x = a && b, y = c', split: true},
        {code: 'x = 1, y = 2, z = 3', split: true},
        {code: 'box = 1, boy = 2', split: true},
        {code: 'x = a < b, y = c === d', split: true},
    ],
})) {
    test(`only short coordinate pairs share one declaration in ${kind} ${pair.code}`, async () => {
        const found = await rules(`${kind} ${pair.code}`)
        assert.equal(found.has('inktack/separate-declarations'), pair.split)
    })
}

for (const {path, callback} of cartesian({
    path: ['src/main.jsx', 'test/board.test.cjs', '.agents/skills/verify-inktack/check.cjs'],
    callback: ['(value, unused) =>', 'function(value, unused)'],
})) {
    test(`the same hygiene checks cover source, tests and hidden verification scripts [${path}, ${callback}]`, async () => {
        const found = await rules(`var run = ${callback} { if (value) return true }\ntry { run() } catch (error) { throw new Error('failed') }`, path)
        for (const rule of ['no-var', 'curly', 'no-unused-vars', 'preserve-caught-error']) {
            assert.ok(found.has(rule), path + ' ' + rule)
        }

        const ok = await rules('export const f = (_event, value) => value')
        assert.equal(ok.size, 0)
    })
}

for (const {filePath, list} of cartesian({
    filePath: ['test/gen_forms.test.cjs', 'src/examples/data.js'],
    list: [
        {kind: 'arguments', source: 'run(first,\n    second,\n    third)\n'},
        {kind: 'array', source: 'run([\n    first,\n    second,\n    third,\n])\n'},
    ],
})) {
    test(`autofix leaves multiline lists and calls readable [${filePath}, ${list.kind}]`, async () => {
        const {source} = list
        const [result] = await new ESLint({fix: true}).lintText(source, {filePath})
        assert.equal(result.fatalErrorCount, 0)
        assert.equal(result.output ?? source, source)
    })
}

for (const {path, loop} of cartesian({
    path: ['test/selection_click.test.cjs', '.agents/skills/verify-inktack/gallery.test.cjs'],
    loop: ['', 'for (const zoom of [100, 150]) '],
})) {
    test(`test registration in ${path} rejects ${loop ? 'a single axis' : 'a standalone call'}`, async () => {
        const header = "const {test} = require('node:test')\n"
        const previous = "test('Shift adds an overlapping layer without moving the selection on a two-pixel wobble', async () => {})"
        const old = await rules(header + loop + previous, path)
        assert.ok(old.has('inktack/test-matrix'))
        const alias = "const {test: it} = require('node:test')\n"
        const renamed = await rules(alias + loop + previous.replace('test(', 'it('), path)
        assert.ok(renamed.has('inktack/test-matrix'))
        const member = "const test = require('node:test').test\n"
        assert.ok((await rules(member + loop + previous, path)).has('inktack/test-matrix'))
        const only = await rules(header + loop + previous.replace('test(', 'test.only('), path)
        assert.ok(only.has('inktack/test-matrix'))
        const matrix = 'for (const {zoom, dx} of cartesian({zoom: [100, 150], dx: [0, 2]}))'
        const source = header + "const {cartesian} = require('./cartesian.cjs')\n" + matrix
        const body = " {\n    test(zoom + '/' + dx, async () => {})\n}"
        assert.equal((await rules(source + body, path)).size, 0)
        const namespace = source.replace('{test}', 'suite')
        assert.equal((await rules(namespace + body.replace('test(', 'suite.test('), path)).size, 0)
        const partial = body.replace('    test(', '    if (dx) {\n        continue\n    }\n    test(')
        assert.ok((await rules(source + partial, path)).has('inktack/test-matrix'))
        const filtered = await rules(source + " {\n    if (dx) {\n        test(zoom + '/' + dx, async () => {})\n    }\n}", path)
        assert.ok(filtered.has('inktack/test-matrix'))
        const unrelated = await rules('const test = value => value\ntest(1)', path)
        assert.equal(unrelated.size, 0)
    })
}
