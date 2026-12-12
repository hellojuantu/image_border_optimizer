import GenStroke from '../gen_optimizer/gen_stroke'

export function legacyStrokes(scene, points = []) {
    const strokes = []
    let stroke
    for (const point of points) {
        if (point.status === 'down') {
            stroke = null
            if (point.lineWidth > 0) {
                stroke = new GenStroke(scene, point.x, point.y)
                stroke.color = point.color
                stroke.border = point.lineWidth
                strokes.push(stroke)
            }
        } else if (stroke) {
            stroke.creating(point.x, point.y)
            if (point.status === 'up') {
                stroke = null
            }
        }
    }

    for (const stroke of strokes) {
        stroke.idle()
    }
    return strokes.reverse()
}
