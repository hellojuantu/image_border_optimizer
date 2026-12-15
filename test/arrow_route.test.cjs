const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {fitRouteEndpoint, routeArrow} = require('../src/gen_optimizer/arrow_route.js')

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

for (const {horizontal, vertical} of cartesian({
    horizontal: [{x: 300, mid: 200, right: 384}, {x: 205, mid: 152.5, right: 289}],
    vertical: [{y: 30, bottom: 160, below: 206}, {y: -45, bottom: 130, below: 176}],
})) {
    test(`ordinary elbows use the midpoint and loopbacks keep their 90 pixel offset [${horizontal.x}, ${vertical.y}]`, () => {
        const {mid, right} = horizontal
        const {bottom, below} = vertical
        const other = {...box, x: horizontal.x, y: vertical.y}
        const start = {x: 106, y: 40}, end = {x: other.x - 6, y: other.y + 40}
        const {x, y} = end
        const elbow = [[106, 40, mid, 40], [mid, 40, mid, y], [mid, y, x, y]]
        assert.deepEqual(routeArrow('Elbow', start, end), elbow)
        assert.deepEqual(routeArrow('Elbow', sides(box)[1], {...sides(other)[0], y}), elbow)
        assert.deepEqual(routeArrow('Elbow', start, {x: 120, y: 40}), [[106, 40, 120, 40]])
        assert.deepEqual(routeArrow('Loopback', start, end, false), [[106, 40, 106, bottom], [106, bottom, x, bottom], [x, bottom, x, y]])
        const tail = sides(other)[3]
        assert.deepEqual(routeArrow('Loopback', sides(box)[3], tail, false),
            [[50, 86, 50, below], [50, below, tail.x, below], [tail.x, below, tail.x, tail.y]])

        assert.deepEqual(routeArrow('Loopback', end, start, true), [[x, y, right, y], [right, y, right, 40], [right, 40, 106, 40]])
    })
}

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

    return shaft
}

const routes = ['Elbow', 'Loopback']
for (const {route, vertical, gap, offset} of cartesian({
    route: routes,
    vertical: [false, true],
    gap: [6, 24, 25],
    offset: [1, 40, 41, 79],
})) {
    test(`${route} routes between offset facing edges [vertical=${vertical}, gap=${gap}, offset=${offset}]`, () => {
        const first = {...box, w: 80}
        const x = vertical ? offset : 80 + gap
        const y = vertical ? 80 + gap : offset
        const other = {...first, x, y}
        const a = sides(first)[vertical ? 3 : 1]
        const b = vertical ? {...sides(other)[2], x: x + 40} : {...sides(other)[0], y: y + 40}
        const start = fitRouteEndpoint(a, b, 6)
        const end = fitRouteEndpoint(b, a, 6)
        const shaft = check(route, start, end, [first, other])
        check(route, end, start, [first, other])
        const loop = route === 'Loopback'
        assert.equal(shaft.length, loop ? 5 : 3)
        const [u, v, m, n] = shaft[Math.floor(shaft.length / 2)]
        const middle = 80 + gap / 2
        const turn = 80 + offset + 90
        const axis = vertical ? [v, n] : [u, m]
        const cross = vertical ? [u, m] : [v, n]
        if (loop) {
            assert.deepEqual(cross, [turn, turn])
            assert.ok(axis[0] < middle && axis[1] > middle)
        } else {
            assert.deepEqual(axis, [middle, middle])
            assert.deepEqual(cross, [40, 40 + offset])
        }
    })
}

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

for (const {route, degrees, overlapY} of cartesian({
    route: routes,
    degrees: [30, 15],
    overlapY: [-60, -75],
})) {
    test(`${route} follows a rotated edge and detours around overlapping boxes [${degrees}°, y=${overlapY}]`, () => {
        const target = {...box, angle: degrees * Math.PI / 180}
        const direction = {x: Math.cos(target.angle), y: Math.sin(target.angle)}
        const start = {x: 50 + 56 * direction.x, y: 40 + 56 * direction.y, direction, target}
        const shaft = routeArrow(route, start, {x: -150, y: 40}, false)
        const right = 50 + 50 * direction.x + 40 * direction.y
        assert.equal(shaft[0][3], start.y)
        assert.ok(shaft[0][2] > right)
        assert.ok(shaft.some(([, y, , v]) => y === v && Math.abs(y - 40) > 40 * direction.x + 50 * direction.y))
        const other = {...box, x: -90, y: overlapY}
        check(route, sides(box)[0], sides(other)[1], [box, other])
        assert.deepEqual(routeArrow(route, start, start), [[start.x, start.y, start.x, start.y]])
    })
}

for (const {route, offset} of cartesian({route: routes, offset: [-1, 1]})) {
    test(`${route} keeps the head leg clear when opposite edges nearly align [${offset}]`, () => {
        const other = {...box, x: 112 + offset, y: 200}
        const start = sides(box)[1], end = sides(other)[0]
        check(route, start, end, [box, other])
        const shaft = routeArrow(route, start, end, true)
        const [x, y, u, v] = shaft.at(-1)
        assert.ok(Math.hypot(u - x, v - y) >= 24)
    })

    test(`${route} turns on the open side of two left edges [${offset}]`, () => {
        const other = {...box, x: offset, y: 300}
        const start = sides(box)[0], end = sides(other)[0]
        const shaft = routeArrow(route, start, end, true)
        assert.equal(shaft.length, 3)
        const turn = Math.min(start.x, end.x) - (route === 'Loopback' ? 90 : 24)
        assert.deepEqual(shaft.at(-1), [turn, end.y, end.x, end.y])
    })
}
