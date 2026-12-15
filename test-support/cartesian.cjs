const assert = require('node:assert/strict')
const {isDeepStrictEqual} = require('node:util')

function checkDimension(name, values) {
    assert.ok(Array.isArray(values) && values.length >= 2, 'Missing alternatives for ' + name)
    for (let index = 0; index < values.length; index++) {
        assert.ok(Object.hasOwn(values, index), 'Missing value for ' + name)
        const first = values.findIndex(value => isDeepStrictEqual(value, values[index]))
        assert.equal(first, index, 'Duplicate cases for ' + name)
    }
}

function cartesian(axes) {
    const dimensions = Object.entries(axes)
    assert.ok(dimensions.length >= 2, 'A test matrix needs at least two dimensions')
    let rows = [{}]
    for (const [name, values] of dimensions) {
        checkDimension(name, values)
        rows = rows.flatMap(row => values.map(value => ({...row, [name]: value})))
    }

    return rows
}

module.exports = {cartesian}
