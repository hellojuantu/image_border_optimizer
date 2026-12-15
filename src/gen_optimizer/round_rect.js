import GenRect from './gen_rect'

export function rectOuterRadius(shape) {
    if (!shape.rounded || shape.constructor !== GenRect) {
        return 0
    }

    return shape.cornerRadius + (shape.tiny ? 0 : shape.border / 2)
}
