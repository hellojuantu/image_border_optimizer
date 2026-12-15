export const maxCoordinate = 1e9

export function withinBoardLimits(x, y) {
    return Math.abs(x) <= maxCoordinate && Math.abs(y) <= maxCoordinate
}

export function canResizeBox(x, y, width, height) {
    return width !== 0 && height !== 0 && withinBoardLimits(x, y) && withinBoardLimits(width, height)
}
