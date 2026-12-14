const {test} = require('node:test')
const assert = require('node:assert/strict')
const {ESLint} = require('eslint')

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

test('the original carbon electron call violates both checks', async () => {
    const before = `oval(215 + radius * Math.cos(theta), 220 + radius * Math.sin(theta), 36, 36, '−',
        {color: blue, fill: blue, weight: 700})`

    assert.deepEqual(await check(before), ['wrap', 'math'])
    assert.deepEqual(await check(before.replace(/\n +/, ' ')), ['math'])
    assert.deepEqual(await check("oval(x, y, 36, 36, '−', {color: blue, fill: blue, weight: 700})"), [])
})

test('mixed argument wrapping includes constructors', async () => {
    assert.deepEqual(await check('new Point(x, y,\n options)'), ['wrap'])
    assert.deepEqual(await check('draw(\n x,\n y, options\n)'), ['wrap'])
    assert.deepEqual(await check('draw(\n x,\n y,\n options\n)'), [])
})

test('multiline options and callbacks may follow inline arguments', async () => {
    assert.deepEqual(await check('draw(x, y, {\n color,\n fill,\n})'), [])
    assert.deepEqual(await check('visit(x, y,\n () => {\n paint()\n})'), [])
    assert.deepEqual(await check('visit(x, y,\n width, () => {\n paint()\n})'), ['wrap'])
})

test('a single long calculation needs a name while ordinary offsets remain inline', async () => {
    assert.deepEqual(await check('Math.abs((x - left) * 2 / width - 1)'), ['math'])
    assert.deepEqual(await check('draw(x + width / 2, y + height / 2)'), [])
    assert.deepEqual(await check('Math.hypot(x / rx, y / ry)'), [])
})
