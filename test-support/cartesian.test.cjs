const assert = require('node:assert/strict')
const {test} = require('node:test')
const {cartesian} = require('./cartesian.cjs')

test('every combination occurs exactly once in declaration order', () => {
    const rows = cartesian({zoom: [100, 150], shift: [false, true], dx: [9, 10, 11]})
    assert.equal(rows.length, 12)
    assert.deepEqual(rows.map(({zoom, shift, dx}) => [zoom, shift, dx]), [
        [100, false, 9], [100, false, 10], [100, false, 11],
        [100, true, 9], [100, true, 10], [100, true, 11],
        [150, false, 9], [150, false, 10], [150, false, 11],
        [150, true, 9], [150, true, 10], [150, true, 11],
    ])
})

test('missing dimensions cannot register an empty or single-axis matrix', () => {
    assert.throws(() => cartesian({}), /two dimensions/)
    assert.throws(() => cartesian({zoom: [100, 150]}), /two dimensions/)
})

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
