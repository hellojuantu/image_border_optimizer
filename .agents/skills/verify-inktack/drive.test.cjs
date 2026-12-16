const {test} = require('node:test')
const assert = require('node:assert/strict')
const {execFileSync} = require('node:child_process')
const {mkdtemp, rm} = require('node:fs/promises')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const {cartesian} = require('../../../test-support/cartesian.cjs')
const {editor, boardPanel} = require('../../../test-support/editor.cjs')
const {drive} = require('./drive.cjs')

for (const {command, suite} of cartesian({
    command: ['map', 'list'],
    suite: ['editor-ui/layout', 'editor-ui/readme', 'verify-inktack/drive'],
})) {
    test(`${command} includes the project skill suite ${suite}`, () => {
        const output = execFileSync(process.execPath, [join(__dirname, 'check.cjs'), command])
        const result = JSON.parse(output)
        const file = '.agents/skills/' + suite + '.test.cjs'
        if (command === 'map') {
            const commands = result.flatMap(page => page.commands)
            assert.ok(commands.some(line => line.split(' ').includes(file)))
        } else {
            assert.ok(Object.values(result).flat().includes(file))
        }
    })
}

async function fixture(t) {
    const page = await editor(t)
    const output = await mkdtemp(join(tmpdir(), 'inktack-drive-'))
    t.after(() => rm(output, {recursive: true, force: true}))
    const run = actions => drive(page, output, actions.split(' '))
    return {page, run}
}

for (const {preview, commit} of cartesian({
    preview: ['r', 'o'],
    commit: [
        {key: 'd', type: 'diamond'},
        {key: 'r', type: 'rect'},
    ],
})) {
    test(`reload discards a held preview and the next drag commits on release [preview=${preview}, commit=${commit.type}]`, async t => {
        const {page, run} = await fixture(t)
        await run(`press ${preview} down 300 200 move 380 280 reload press ${commit.key} down 400 300 up 500 380`)
        const {layers} = await boardPanel(page)
        assert.equal(layers.length, 1)
        const [{type, x, y, w, h}] = layers
        assert.deepEqual([type, x, y, w, h], [commit.type, 400, 300, 100, 80])
    })
}

for (const {invalid, axis} of cartesian({
    invalid: ['oops', 'Infinity'],
    axis: ['x', 'y'],
})) {
    test(`drive rejects bad coordinates before opening a session and closes held drags on exit [${axis}=${invalid}]`, async t => {
        const {page, run} = await fixture(t)
        const open = t.mock.method(page.context(), 'newCDPSession')
        const down = t.mock.method(page.mouse, 'down')
        await assert.rejects(run('drag 300 200 400'), /Missing argument/)
        assert.equal(down.mock.callCount(), 0)
        await assert.rejects(run('down 300'), /Missing argument/)
        const point = axis === 'x' ? `${invalid} 200` : `300 ${invalid}`
        await assert.rejects(run(`down ${point}`), /Invalid coordinate/)
        assert.equal(open.mock.callCount(), 0)
    })
}

for (const {command, missing} of cartesian({
    command: ['move', 'up'],
    missing: ['x', 'y'],
})) {
    test(`drive rejects bad coordinates before opening a session and closes held drags on exit [${command}, missing ${missing}]`, async t => {
        const {page, run} = await fixture(t)
        const detach = t.mock.fn()
        const send = t.mock.fn()
        const open = t.mock.method(page.context(), 'newCDPSession', async () => ({detach, send}))
        await assert.rejects(run('down 300 200 reload up 380 280'), /Start a drag/)
        const partial = missing === 'x' ? command : `${command} 310`
        await assert.rejects(run(`down 300 200 ${partial}`), /Missing argument/)
        await assert.rejects(run('down 300 200 down 300 200'), /Finish the previous drag/)
        await run('down 300 200')
        assert.equal(open.mock.callCount(), 4)
        assert.equal(detach.mock.callCount(), 4)
        assert.deepEqual(send.mock.calls.map(call => call.arguments[1].type), Array(4).fill('mousePressed'))
    })
}

for (const {dispatch, detachFails} of cartesian({
    dispatch: [
        {type: 'mousePressed', actions: 'down 300 200'},
        {type: 'mouseMoved', actions: 'down 300 200 move 310 210'},
        {type: 'mouseReleased', actions: 'down 300 200 move 310 210 up 320 220'},
    ],
    detachFails: [true, false],
})) {
    test(`failed ${dispatch.type} releases the session and reports the original error (detachFails=${detachFails})`, async t => {
        const {page, run} = await fixture(t)
        const detach = t.mock.fn(async () => {
            if (detachFails) {
                throw new Error('session already closed')
            }
        })

        const failure = new Error('dispatch failed')
        const send = async (_, {type}) => {
            if (type === dispatch.type) {
                throw failure
            }
        }

        t.mock.method(page.context(), 'newCDPSession', async () => ({detach, send}))
        await assert.rejects(run(dispatch.actions), failure)
        assert.equal(detach.mock.callCount(), 1)
    })
}
