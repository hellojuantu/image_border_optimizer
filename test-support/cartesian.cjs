const assert = require('node:assert/strict')

function cartesian(axes) {
    let rows = [{}]
    for (const [name, values] of Object.entries(axes)) {
        assert.ok(Array.isArray(values) && values.length, 'Missing cases for ' + name)
        assert.equal(new Set(values).size, values.length, 'Duplicate cases for ' + name)
        rows = rows.flatMap(row => values.map(value => ({...row, [name]: value})))
    }

    return rows
}

module.exports = {cartesian}
