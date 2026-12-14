const assert = require('node:assert/strict')
const {test} = require('node:test')

const {ESLint} = require('eslint')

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

test('external imports precede local modules within a block', async () => {
    const code = [
        "import {icon} from './icons'",
        "import Sortable from 'sortablejs'",
    ].join('\n')

    const result = await lint(code, true)
    assert.deepEqual(result.messages.map(m => m.messageId), ['order'])
    assert.equal(result.output, code.replace('\n', '\n\n'))
})

test('fixing spacing preserves stylesheet and side effect order', async () => {
    const groups = [
        "import {loadSettings} from './config/settings'",
        "import './message.css'\nimport './editor.css'",
        "import {GenComponent} from '@inktack/gen-optimizer'",
        "import MainScene from './scene/main_scene'",
        "import './initialize'",
        "import {mount} from 'renderer'",
        "import './theme.css'",
        'mount(MainScene)',
    ]

    const code = groups.join('\n').replace("css'\nimport './editor", "css'\n\nimport './editor")
    const result = await lint(code, true)
    assert.deepEqual(result.messages, [])
    assert.equal(result.output, groups.join('\n\n'))
})

test('grouping leaves comments and multiline import contents alone', async () => {
    const code = "import {\r\n    a,\r\n    b,\r\n} from 'pkg'\r\nimport './app.css' // last\r\n\r\na(b)"
    const result = await lint(code, true)
    assert.equal(result.output, code.replace("pkg'\r\n", "pkg'\r\n\r\n"))
})
