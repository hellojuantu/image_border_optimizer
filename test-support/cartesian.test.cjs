const assert = require('node:assert/strict')
const {test} = require('node:test')
const {cartesian} = require('./cartesian.cjs')

const expectedRows = [
    [100, false, 9], [100, false, 10], [100, false, 11],
    [100, true, 9], [100, true, 10], [100, true, 11],
    [150, false, 9], [150, false, 10], [150, false, 11],
    [150, true, 9], [150, true, 10], [150, true, 11],
    [125, false, 9], [125, false, 10], [125, false, 11],
    [125, true, 9], [125, true, 10], [125, true, 11],
]

const sizes = []
for (const {zoom, dx} of cartesian({
    zoom: [[100, 150], [100, 150, 125]],
    dx: [[9, 10, 11], [9, 11]],
})) {
    sizes.push([zoom.length, dx.length])
    test(`every combination occurs exactly once in declaration order [zoom=${zoom}, dx=${dx}]`, () => {
        const expected = expectedRows.filter(([z, , d]) => zoom.includes(z) && dx.includes(d))
        const rows = cartesian({zoom, shift: [false, true], dx})
        assert.equal(rows.length, expected.length)
        assert.deepEqual(rows.map(({zoom, shift, dx}) => [zoom, shift, dx]), expected)
    })
}

assert.deepEqual(sizes, [[2, 3], [2, 2], [3, 3], [3, 2]])

const missing = []
for (const {prototype, zoom} of cartesian({
    prototype: ['plain', 'inherited axis'],
    zoom: [[100, 150], []],
})) {
    missing.push([prototype, zoom.length])
    test(`missing dimensions cannot register an empty or single-axis matrix [${prototype}, zoom=${zoom.length} values]`, () => {
        const inherited = prototype === 'inherited axis'
        const axes = inherited ? Object.create({dx: [9, 10]}) : {}
        assert.throws(() => cartesian(axes), /two dimensions/)
        axes.zoom = zoom
        assert.throws(() => cartesian(axes), /two dimensions/)
    })
}

assert.deepEqual(missing, [['plain', 2], ['plain', 0], ['inherited axis', 2], ['inherited axis', 0]])

for (const {axis, invalid} of cartesian({
    axis: ['zoom', 'dx'],
    invalid: [
        {name: 'empty', values: [], reason: 'Missing alternatives'},
        {name: 'constant', values: [1], reason: 'Missing alternatives'},
        {name: 'sparse', values: Array(2), reason: 'Missing value'},
        {name: 'repeated', values: [1, 2, 1], reason: 'Duplicate cases'},
        {name: 'equal objects', values: [{x: 1}, {x: 1}], reason: 'Duplicate cases'},
    ],
})) {
    test(`rejects ${invalid.name} values for ${axis}`, () => {
        const axes = {zoom: [100, 150], dx: [9, 10], [axis]: invalid.values}
        assert.throws(() => cartesian(axes), {message: new RegExp('^' + invalid.reason + ' for ' + axis)})
    })
}
