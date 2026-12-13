import GenBox from "./gen_box"
import {config} from "../config/config"

export function imageRadius({rounded, w, h}) {
    return rounded ? Math.min(20, w / 5, h / 5) : 0
}

function drawPixels(context, {x, y, w, h, flipX, flipY, image, crop}) {
    context.translate(flipX ? x + w : x, flipY ? y + h : y)
    context.scale(flipX ? -1 : 1, flipY ? -1 : 1)
    if (crop) {
        context.drawImage(image, crop.x * image.width, crop.y * image.height,
            crop.w * image.width, crop.h * image.height, 0, 0, w, h)
    } else {
        context.drawImage(image, 0, 0, w, h)
    }
}

export default class GenImage extends GenBox {
    flipX = false
    flipY = false
    rounded = false
    opacity = 100

    constructor(scene, x, y, image) {
        super(scene, x, y)
        this.image = image
        this.border = 0
        this.w = image.width
        this.h = image.height
    }

    static configAttribute() {
        return {
            "config.shapeBorder": {...config.shapeBorder, min: 0, default: 0},
            "config.shapeColor": {...config.shapeColor},
            "config.opacity": {...config.opacity, min: 0, default: 100},
        }
    }

    selected() {
        const fields = GenImage.configAttribute()
        fields['config.shapeBorder'].value = this.border
        fields['config.shapeColor'].value = this.color
        fields['config.opacity'].value = this.opacity
        return fields
    }

    draw(context = this.context, frame = this) {
        const {x, y, w, h, rounded, border, color, opacity} = frame
        if (!opacity || !w || !h) {
            return
        }

        context.save()
        context.globalAlpha *= opacity / 100
        if ('filter' in context) {
            context.filter = 'none'
        }

        // Keep the image and border disjoint so opacity applies only once.
        const radius = imageRadius(frame)
        const path = rounded || border ? new Path2D() : null
        if (Math.min(w, h) > 2 * border) {
            context.save()
            if (path) {
                path.roundRect(x + border, y + border, w - 2 * border, h - 2 * border, Math.max(0, radius - border))
                context.clip(path)
            }

            drawPixels(context, frame)
            context.restore()
        }

        if (border && rounded) {
            path.roundRect(x, y, w, h, radius)
            context.fillStyle = color
            context.fill(path, 'evenodd')
        } else if (border) {
            this.drawBox(context)
        }

        context.restore()
    }
}
