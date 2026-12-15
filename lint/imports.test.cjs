const assert = require('node:assert/strict')
const {test} = require('node:test')

const {ESLint} = require('eslint')
const {cartesian} = require('../test-support/cartesian.cjs')

async function lint(source, fix = false) {
    const {groupedImports} = await import('./imports.mjs')
    const eslint = new ESLint({
        fix,
        overrideConfigFile: true,
        overrideConfig: {
            plugins: {local: {rules: {groupedImports}}},
            rules: {'local/groupedImports': 'error'},
        },
    })

    const [result] = await eslint.lintText(source)
    assert.equal(result.fatalErrorCount, 0)
    return result
}

for (const {local, external} of cartesian({
    local: ['./icons', '../icons'],
    external: ['sortablejs', '@scope/sortable'],
})) {
    test(`external imports precede local modules within a block [${local}, ${external}]`, async () => {
        const code = [
            `import {icon} from '${local}'`,
            `import Sortable from '${external}'`,
        ].join('\n')

        const result = await lint(code, true)
        assert.deepEqual(result.messages.map(m => m.messageId), ['order'])
        assert.equal(result.output, code.replace('\n', '\n\n'))
    })
}

for (const {stylesheet, gap} of cartesian({
    stylesheet: ['./editor.css', './editor.css?inline'],
    gap: [1, 3],
})) {
    test(`fixing spacing preserves stylesheet and side effect order [${stylesheet}, gap=${gap}]`, async () => {
        const groups = [
            "import {loadSettings} from './config/settings'",
            `import './message.css'\nimport '${stylesheet}'`,
            "import {GenComponent} from '@inktack/gen-optimizer'",
            "import MainScene from './scene/main_scene'",
            "import './initialize'",
            "import {mount} from 'renderer'",
            "import './theme.css'",
            'mount(MainScene)',
        ]

        const code = groups.join('\n'.repeat(gap)).replace("css'\nimport './editor", "css'\n\nimport './editor")
        const result = await lint(code, true)
        assert.deepEqual(result.messages, [])
        assert.equal(result.output, groups.join('\n\n'))
    })
}

for (const {newline, group} of cartesian({
    newline: ['\n', '\r\n'],
    group: [
        {name: 'styles', next: "import './app.css'", before: 1, after: 2},
        {name: 'external', next: "import c from 'other'", before: 2, after: 1},
    ],
})) {
    const ending = newline === '\n' ? 'LF' : 'CRLF'
    test(`grouping preserves multiline imports and comments before ${group.name} with ${ending}`, async () => {
        const first = ['import {', '    a,', '    b,', "} from 'pkg'"].join(newline)
        const last = [group.next + ' // last', '', 'a(b)'].join(newline)
        const result = await lint(first + newline.repeat(group.before) + last, true)
        assert.equal(result.output, first + newline.repeat(group.after) + last)
        assert.deepEqual(result.messages, [])
    })
}
