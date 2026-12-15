const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {routeArrow} = require('../src/gen_optimizer/arrow_route.js')

const box = {x: 0, y: 0, w: 100, h: 80}

function sides(target) {
    const {x, y, w, h} = target
    return [
        {x: x - 6, y: y + h / 3, direction: {x: -1, y: 0}, target},
        {x: x + w + 6, y: y + h / 2, direction: {x: 1, y: 0}, target},
        {x: x + w / 4, y: y - 6, direction: {x: 0, y: -1}, target},
        {x: x + w / 2, y: y + h + 6, direction: {x: 0, y: 1}, target},
    ]
}

test('ordinary elbows use the midpoint and loopbacks keep their 90 pixel offset', () => {
    const start = {x: 106, y: 40}, end = {x: 294, y: 70}
    const elbow = [[106, 40, 200, 40], [200, 40, 200, 70], [200, 70, 294, 70]]
    assert.deepEqual(routeArrow('Elbow', start, end), elbow)
    const other = {...box, x: 300, y: 30}
    assert.deepEqual(routeArrow('Elbow', sides(box)[1], {...sides(other)[0], y: 70}), elbow)
    assert.deepEqual(routeArrow('Elbow', start, {x: 120, y: 40}), [[106, 40, 120, 40]])
    assert.deepEqual(routeArrow('Loopback', start, end, false), [[106, 40, 106, 160], [106, 160, 294, 160], [294, 160, 294, 70]])
    assert.deepEqual(routeArrow('Loopback', sides(box)[3], sides(other)[3], false),
        [[50, 86, 50, 206], [50, 206, 350, 206], [350, 206, 350, 116]])

    assert.deepEqual(routeArrow('Loopback', end, start, true), [[294, 70, 384, 70], [384, 70, 384, 40], [384, 40, 106, 40]])
})

function check(route, start, end, obstacles) {
    const shaft = routeArrow(route, start, end, Math.abs(start.y - end.y) > Math.abs(start.x - end.x))
    let point = [start.x, start.y]
    for (const [x, y, u, v] of shaft) {
        assert.deepEqual([x, y], point)
        assert.notEqual(x === u, y === v)
        for (const box of obstacles) {
            assert.ok(Math.max(x, u) <= box.x || Math.min(x, u) >= box.x + box.w
                || Math.max(y, v) <= box.y || Math.min(y, v) >= box.y + box.h, JSON.stringify(shaft))
        }

        point = [u, v]
    }

    assert.deepEqual(point, [end.x, end.y])
    for (const [anchor, [x, y]] of [[start, shaft[0].slice(2)], [end, shaft.at(-1)]]) {
        if (anchor.direction) {
            assert.ok((x - anchor.x) * anchor.direction.x + (y - anchor.y) * anchor.direction.y > 0)
        }
    }
}

const routes = ['Elbow', 'Loopback']
const destinations = [box, {...box, x: -122, y: 15}, {...box, x: 110, y: -110, h: 140}]
for (const {route, start, end} of cartesian({
    route: routes,
    start: sides(box),
    end: [...destinations.flatMap(sides), {x: 50, y: 170}],
})) {
    test(`${route} connects (${start.x}, ${start.y}) and (${end.x}, ${end.y}) without crossing either box`, () => {
        if (start.x === end.x && start.y === end.y) {
            assert.deepEqual(routeArrow(route, start, end), [[start.x, start.y, end.x, end.y]])
            return
        }

        const obstacles = [box, end.target].filter(Boolean)
        check(route, start, end, obstacles)
        check(route, end, start, obstacles)
    })
}

for (const route of routes) {
    test(route + ' follows a rotated edge and detours around overlapping boxes', () => {
        const target = {...box, angle: Math.PI / 6}
        const direction = {x: Math.cos(target.angle), y: Math.sin(target.angle)}
        const start = {x: 50 + 56 * direction.x, y: 40 + 56 * direction.y, direction, target}
        const shaft = routeArrow(route, start, {x: -150, y: 40}, false)
        const right = 50 + 50 * direction.x + 40 * direction.y
        assert.equal(shaft[0][3], start.y)
        assert.ok(shaft[0][2] > right)
        assert.ok(shaft.some(([, y, , v]) => y === v && Math.abs(y - 40) > 40 * direction.x + 50 * direction.y))
        const other = {...box, x: -90, y: -60}
        check(route, sides(box)[0], sides(other)[1], [box, other])
        assert.deepEqual(routeArrow(route, start, start), [[start.x, start.y, start.x, start.y]])
    })
}
