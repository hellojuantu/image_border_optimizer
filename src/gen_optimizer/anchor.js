export function anchorRadius(type, x, y) {
    if (type === 'circle') {
        return Math.hypot(x, y)
    }

    return type === 'diamond' ? Math.abs(x) + Math.abs(y) : Math.max(Math.abs(x), Math.abs(y))
}

export function outlineBinding(node, toward, route) {
    const {x, y, w, h, type, nodeId} = node
    const dx = toward.x + toward.w / 2 - x - w / 2
    const dy = toward.y + toward.h / 2 - y - h / 2
    if (route === 'Loopback') {
        const right = Math.abs(dy) > Math.abs(dx)
        return {nodeId, mode: 'orbit', x: right ? 1 : 0.5, y: right ? 0.5 : 1}
    }

    const diameter = 2 * anchorRadius(type, dx / w, dy / h)
    return {nodeId, mode: 'orbit', x: 0.5 + dx / w / diameter, y: 0.5 + dy / h / diameter}
}
