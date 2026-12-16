const {test} = require('node:test')
const assert = require('node:assert/strict')
const {ESLint} = require('eslint')
const {cartesian} = require('../test-support/cartesian.cjs')

for (const {handler, capture} of cartesian({
    handler: ['event =>', 'function onKey(event)'],
    capture: [true, false],
})) {
    test(`multiline handlers are separated while adjacent single-line listeners stay together [${handler}, capture=${capture}]`, async () => {
        const source = `this.listen(this.menu, 'keydown', ${handler} {
    event.stopPropagation()
})
this.listen(this.menu, 'click', event => {
    this.returnToTrigger(event)
}${capture ? ', {capture: true}' : ''})
const dismissOutside = event => {
    this.close(event)
}
this.listen(document, 'pointerdown', dismissOutside, {capture: true})
this.listen(document, 'focusin', dismissOutside)
`

        const options = {filePath: 'src/components/command_menu.js'}
        const [report] = await new ESLint().lintText(source, options)
        assert.deepEqual(report.messages.map(message => message.line), [4, 7, 10])
        const [fixed] = await new ESLint({fix: true}).lintText(source, options)
        assert.equal(fixed.output, source.replaceAll(/^(?:\}\)|\}, \{capture: true\}\)|\})$/gm, '$&\n'))
        assert.deepEqual(fixed.messages, [])
    })
}

for (const {factory, property} of cartesian({
    factory: [
        {name: 'createElement', args: "'dialog'"},
        {name: 'createElementNS', args: "'http://www.w3.org/1999/xhtml', 'dialog'"},
    ],
    property: ['innerHTML', 'outerHTML'],
})) {
    test(`editor templates use JSX instead of writing HTML or building nodes by hand [${factory.name}, ${property}]`, async () => {
        const eslint = new ESLint()
        const options = {filePath: 'src/components/dialog.jsx'}
        const [legacy] = await eslint.lintText(`const dialog = document.${factory.name}(${factory.args})
dialog.${property} = '<form></form>'
dialog.insertAdjacentHTML('beforeend', '<footer></footer>')
`, options)

        assert.deepEqual(legacy.messages.map(message => message.ruleId), Array(3).fill('no-restricted-syntax'))
        const [component] = await eslint.lintText('export const Dialog = () => <dialog><form/></dialog>\n', options)
        assert.deepEqual(component.messages, [])
    })
}

for (const {straight, edge} of cartesian({
    straight: [
        {name: 'distance', code: 'radius > 1 + 1e-9 && Math.hypot(m.x - dx, m.y - dy) <= near'},
        {name: 'predicate', code: 'withinRadius(m)'},
    ],
    edge: [
        {
            name: 'tolerances',
            code: `Math.abs(m.x - edge.x) <= Math.min(near, Math.max(5, w / 20))
        && Math.abs(m.y - edge.y) <= Math.min(near, Math.max(5, h / 20))`,
        },
        {name: 'predicate', code: 'withinEdge(m)'},
    ],
})) {
    test(`the original multiline snap expression violates the simple ternary rule [straight=${straight.name}, edge=${edge.name}]`, async () => {
        const eslint = new ESLint()
        const snap = `const snap = !constrained && midpoints(w, h).find(m => straight
    ? ${straight.code}
    : ${edge.code})
`

        const [old] = await eslint.lintText(snap, {filePath: 'src/gen_optimizer/connector.js'})
        assert.equal(old.messages.filter(m => m.ruleId === 'inktack/simple-ternary').length, 1)
    })
}

const accepted = [
    "locked ? 'Unlock' : 'Lock'",
    "a?.name ?? 'default'",
    "a ? '&&' : '??'",
    'a < b ? c : d',
    `a ? '${'x'.repeat(80)}' : d`,
]

const rejected = [
    'a ? b : c ? d : e',
    'a ? b\n    : c',
    '(a && b) ? c : d',
    'a ? b : c ?? d',
    'a ? f(b ? c : d) : e',
    '!(a && b) ? c : d',
    'a ? f(b || c) : d',
    `a ? '${'x'.repeat(81)}' : d`,
    '(sx < 0) !== (sy < 0) ? -angle : angle',
    '(a ??= b) ? c : d',
    '(a, b) ? c : d',
    'a ? b++ : c',
]

const filePaths = [
    'src/components/app.jsx',
    'packages/gen-optimizer/dom.js',
    'test/board.test.cjs',
    'test-support/editor.cjs',
    '.agents/skills/verify-inktack/check.cjs',
]

const ternaryLint = new ESLint()
for (const {filePath, expression} of cartesian({
    filePath: filePaths,
    expression: [...accepted, ...rejected],
})) {
    test(`simple ternary in ${filePath} for ${JSON.stringify(expression)}`, async () => {
        const [result] = await ternaryLint.lintText(`use(${expression})\n`, {filePath})
        const found = result.messages.some(m => m.ruleId === 'inktack/simple-ternary')
        assert.equal(result.fatalErrorCount, 0, expression)
        assert.equal(found, rejected.includes(expression), filePath + ' ' + expression)
    })
}

for (const {operator, condition} of cartesian({
    operator: ['/', '*'],
    condition: [
        {mixed: 'hits < fewest || hits === fewest && cost < shortest', grouped: 'hits < fewest || (hits === fewest && cost < shortest)'},
        {mixed: 'hits === fewest && cost < shortest || hits < fewest', grouped: '(hits === fewest && cost < shortest) || hits < fewest'},
    ],
})) {
    test(`fallbacks and mixed conditions cannot hide unusable values or operator precedence [${operator}, ${condition.mixed}]`, async () => {
        const eslint = new ESLint()
        const source = `use((shape?.frame).width)
use(width ${operator} scale ?? 1)
use(locked ? true : false)
use(${condition.mixed})
use(shape?.frame?.width ?? 1)
use(${condition.grouped})
`

        const [report] = await eslint.lintText(source, {filePath: 'src/gen_optimizer/arrow_route.js'})
        assert.deepEqual(report.messages.filter(m => m.ruleId !== 'no-undef').map(m => m.ruleId), [
            'no-unsafe-optional-chaining',
            'no-constant-binary-expression',
            'no-unneeded-ternary',
            '@stylistic/no-mixed-operators',
            '@stylistic/no-mixed-operators',
        ])
    })
}
