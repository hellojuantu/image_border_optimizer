const {test} = require('node:test')
const assert = require('node:assert/strict')
const {ESLint} = require('eslint')
const {cartesian} = require('../test-support/cartesian.cjs')

async function check(code) {
    const {readableCalls} = await import('./calls.mjs')
    const eslint = new ESLint({
        overrideConfigFile: true,
        overrideConfig: {
            plugins: {inktack: {rules: {'readable-calls': readableCalls}}},
            rules: {'inktack/readable-calls': 'error'},
        },
    })

    const [result] = await eslint.lintText(code)
    return result.messages.map(message => message.messageId)
}

for (const {coordinates, lineBreak} of cartesian({
    coordinates: [
        {kind: 'two calculations', x: '215 + radius * Math.cos(theta)', y: '220 + radius * Math.sin(theta)'},
        {kind: 'one long calculation', x: '215 + radius * Math.cos(theta) - 18', y: 'y'},
    ],
    lineBreak: [{before: 'size', token: '36'}, {before: 'options', token: '{color'}],
})) {
    test(`the original carbon electron call violates both checks [${coordinates.kind}, before ${lineBreak.before}]`, async () => {
        const options = '{color: blue, fill: blue, weight: 700}'
        const inline = `oval(${coordinates.x}, ${coordinates.y}, 36, 36, '−', ${options})`
        const before = inline.replace(', ' + lineBreak.token, ',\n        ' + lineBreak.token)
        assert.deepEqual(await check(before), ['wrap', 'math'])
        assert.deepEqual(await check(before.replace(/\n +/, ' ')), ['math'])
        assert.deepEqual(await check(`oval(x, y, 36, 36, '−', ${options})`), [])
    })
}

for (const {callee, layout} of cartesian({
    callee: ['new Point', 'draw'],
    layout: [
        {name: 'inline first pair', args: 'x, y,\n options', expected: ['wrap']},
        {name: 'inline last pair', args: '\n x,\n y, options\n', expected: ['wrap']},
        {name: 'fully wrapped', args: '\n x,\n y,\n options\n', expected: []},
    ],
})) {
    test(`argument wrapping in ${callee} with ${layout.name}`, async () => {
        assert.deepEqual(await check(`${callee}(${layout.args})`), layout.expected)
    })
}

for (const {args, callback} of cartesian({
    args: ['x, y', 'x, y, height'],
    callback: ['() =>', 'function ()'],
})) {
    test(`multiline options and callbacks may follow inline arguments [${args}, ${callback}]`, async () => {
        const block = `${callback} {\n paint()\n}`
        assert.deepEqual(await check(`draw(${args}, {\n color,\n fill,\n})`), [])
        assert.deepEqual(await check(`visit(${args},\n ${block})`), [])
        assert.deepEqual(await check(`visit(${args},\n width, ${block})`), ['wrap'])
    })
}

for (const {callee, expression} of cartesian({
    callee: ['Math.abs', 'new Distance'],
    expression: ['(x - left) * 2 / width - 1', 'Math.round((x - left) * 2 / width)'],
})) {
    test(`a single long calculation needs a name while ordinary offsets remain inline [${callee}, ${expression}]`, async () => {
        assert.deepEqual(await check(`${callee}(${expression})`), ['math'])
        assert.deepEqual(await check(`${callee}((x - left) * 2 / width)`), [])
        assert.deepEqual(await check('draw(x + width / 2, y + height / 2)'), [])
        assert.deepEqual(await check('Math.hypot(x / rx, y / ry)'), [])
    })
}
