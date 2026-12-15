export const maxCoordinate = 1e9

export function withinBoardLimits(x, y) {
    return Math.abs(x) <= maxCoordinate && Math.abs(y) <= maxCoordinate
}

export function canResizeBox(x, y, width, height) {
    return width !== 0 && height !== 0 && withinBoardLimits(x, y) && withinBoardLimits(width, height)
}

export function translationGuard(shapes) {
    let left = Infinity
    let top = Infinity
    let right = -Infinity
    let bottom = -Infinity
    function include(x, y) {
        left = Math.min(left, x)
        top = Math.min(top, y)
        right = Math.max(right, x)
        bottom = Math.max(bottom, y)
    }

    for (const shape of shapes) {
        if (shape.segments) {
            include(shape.fromX, shape.fromY)
            include(shape.toX, shape.toY)
        } else {
            include(shape.x, shape.y)
        }
    }

    return (dx, dy) => withinBoardLimits(left + dx, top + dy) && withinBoardLimits(right + dx, bottom + dy)
}
