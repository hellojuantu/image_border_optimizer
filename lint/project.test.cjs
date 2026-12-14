const assert = require('node:assert/strict')
const {test} = require('node:test')
const {ESLint} = require('eslint')

async function rules(source, filePath = 'src/examples/data.js') {
    const [report] = await new ESLint().lintText(source + '\n', {filePath})
    assert.equal(report.fatalErrorCount, 0)
    return new Set(report.messages.map(message => message.ruleId))
}

test('project configuration protects actual drawing calls, including rounded coordinates', async () => {
    for (const path of ['src/examples/data.js', 'packages/gen-optimizer/dom.js']) {
        const original = 'oval(Math.round(215 + radius * Math.cos(theta)), Math.round(220 + radius * Math.sin(theta)), 36, 36)'
        assert.ok((await rules(original, path)).has('inktack/readable-calls'))
        const negative = 'draw(-(100 + radius * Math.sin(theta)), -(220 + radius * Math.cos(theta)))'
        assert.ok((await rules(negative, path)).has('inktack/readable-calls'))
        assert.ok((await rules("scene.listen(document, 'click', handler, true)", path)).has('inktack/named-boolean-arguments'))
        assert.ok((await rules("import local from './draw'\nimport other from 'lib'", path)).has('inktack/grouped-imports'))
        assert.ok(!(await rules('draw(x + w / 2, y + h / 2)', path)).has('inktack/readable-calls'))
    }
})

test('only short coordinate pairs share one declaration', async () => {
    const rule = 'inktack/separate-declarations'
    for (const pair of ['x = -1, y = -1', 'cx = x + w / 2, cy = y + h / 2', 'width = w, height = h']) {
        assert.ok(!(await rules('const ' + pair)).has(rule))
    }

    const rejected = [
        'crossings = 0, length = 0',
        'x = first(), y = next()',
        'x = a && b, y = c',
        'x = 1, y = 2, z = 3',
        'box = 1, boy = 2',
        'x = a < b, y = c === d',
    ]

    for (const pair of rejected) {
        assert.ok((await rules('let ' + pair)).has(rule))
    }
})

test('the same hygiene checks cover source, tests and hidden verification scripts', async () => {
    for (const path of ['src/main.jsx', 'test/board.test.cjs', '.agent/skills/verify-inktack/check.cjs']) {
        const found = await rules("var run = (value, unused) => { if (value) return true }\ntry { run() } catch (error) { throw new Error('failed') }", path)
        for (const rule of ['no-var', 'curly', 'no-unused-vars', 'preserve-caught-error']) {
            assert.ok(found.has(rule), path + ' ' + rule)
        }
    }

    const ok = await rules('export const f = (_event, value) => value')
    assert.equal(ok.size, 0)
})

test('autofix leaves multiline lists and calls readable', async () => {
    const source = 'run(first,\n    second,\n    third)\n'
    const [result] = await new ESLint({fix: true}).lintText(source, {filePath: 'test/gen_forms.test.cjs'})
    assert.equal(result.output ?? source, source)
})
