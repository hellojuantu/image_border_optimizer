const assert = require('node:assert/strict')
const {mkdtempSync, rmSync, writeFileSync} = require('node:fs')
const {tmpdir} = require('node:os')
const {join} = require('node:path')
const {test} = require('node:test')
const {cartesian} = require('../test-support/cartesian.cjs')

async function findings(t, source) {
    const {checkContracts} = await import('./contracts.mjs')
    const dir = mkdtempSync(join(tmpdir(), 'inktack-contracts-'))
    t.after(() => rmSync(dir, {recursive: true}))
    const config = join(dir, 'config.js')
    const app = join(dir, 'app.jsx')
    writeFileSync(config, "export const field = {type: 'number', width: 2}")
    writeFileSync(app, "import {field} from './config.js'\n" + source)
    return checkContracts([config, app]).map(error => error.replace(/^.*:\d+:\d+ /, ''))
}

for (const {access, key} of cartesian({
    access: ['bracket', 'dot'],
    key: [
        {name: 'widht', errors: ['Undeclared object field widht']},
        {name: 'width', errors: []},
    ],
})) {
    test(`check imported fields and redundant guards with ${access} access to ${key.name}`, async t => {
        const property = access === 'dot' ? key.name : `['${key.name}']`
        const errors = await findings(t, `
            const type = field.type || field.valueType
            const color = field?.type
            const width = field.width ?? 1
            function show(x, y) {
                const current = x ? field : null
                const value = current?.${property} ?? 0
                const text = current?.name
                const style = (x || y || x) || value
                return x ?? (y ?? x)
            }
        `)

        assert.deepEqual(errors, [
            'Unnecessary optional chain',
            'Unreachable nullish fallback',
            'Repeated fallback x',
            'Repeated fallback x',
            'Undeclared object field valueType',
            ...key.errors,
            'Undeclared object field name',
        ])
    })
}

for (const {dynamic, lookup} of cartesian({
    dynamic: ['...view', '[key]: view'],
    lookup: ['[field][key]', 'new Map([[key, field]]).get(key)'],
})) {
    test(`allow optional hooks, browser features, uncertain lookups and dynamic fields [${dynamic}, ${lookup}]`, async t => {
        const errors = await findings(t, `
            function render(view, key, getNext) {
                const state = {ready: true}
                state.timer = 1
                const dynamic = {ready: true, ${dynamic}}
                const value = dynamic[key] ?? dynamic.defaultValue
                const item = ${lookup}
                const current = key ? field : null
                view?.effect?.()
                navigator.clipboard?.writeText?.('test')
                const label = item?.type ?? current?.type ?? 'empty'
                const next = getNext()?.item ?? getNext()?.item
                return <div>{label}{next}{state.timer}</div>
            }
        `)

        assert.deepEqual(errors, [])
    })
}

for (const {cleared, alias} of cartesian({
    cleared: ['null', 'undefined'],
    alias: ['window.getSelection', "window['getSelection']"],
})) {
    test(`keep guards across teardown and optional browser aliases [${cleared}, ${alias}]`, async t => {
        const errors = await findings(t, `
            class Popup {
                constructor() { this.active = {ready: true} }
                unmount() { this.active = ${cleared} }
                render() { return this.active?.ready ?? false }
            }
            let layer = {ready: true}
            function close() { layer = ${cleared} }
            close()
            const ready = layer?.ready
            const current = layer ?? createLayer()
            const panel = {active: {ready: true}}
            function unmount() { panel.active = ${cleared} }
            unmount()
            const visible = panel.active?.ready
            const getSelection = ${alias}
            getSelection?.()
            const secure = window.isSecureContext
            const enabled = secure ?? false
            const {isSecureContext} = window
            const available = isSecureContext ?? false
        `)

        assert.deepEqual(errors, [])
    })
}

for (const {write, fallback} of cartesian({
    write: ['??=', '||='],
    fallback: ['??', '||'],
})) {
    test(`recognize dynamic writes and repeated getter reads without hiding unrelated typos [${write}, ${fallback}]`, async t => {
        const errors = await findings(t, `
            const state = {ready: true}
            state.timer ${write} 1
            state.active ||= true
            const reading = state.timer + state.active + state.raedy
            const escaped = {width: 1}
            function modify(obj) { obj.width = null; obj.height = 2 }
            modify(escaped)
            const size = (escaped.width ?? 0) + escaped.height
            const mutable = {enabled: true}
            Reflect.set(mutable, 'index', 0)
            const index = mutable.index
            const mixed = {ready: true}
            Object.assign(mixed, {timer: 1})
            const timer = mixed.timer
            const keyed = {ready: true}
            const key = 'active'
            keyed[key] = true
            const active = keyed.active
            const values = [42, null]
            const reader = {get next() {return values.pop()}}
            const value = reader.next ${fallback} reader.next
        `)

        assert.deepEqual(errors, ['Undeclared object field raedy'])
    })
}
