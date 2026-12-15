import GenBox from './gen_box'
import {worldPoint} from './rotation'
import {config} from '../config/config'

function curve(path, x, y, nx, ny) {
    path.quadraticCurveTo(x, y, (x + nx) / 2, (y + ny) / 2)
}

function extremum(start, control, end) {
    const t = (start - control) / (start - 2 * control + end)
    if (t > 0 && t < 1) {
        return start + t * (control - start)
    }

    return end
}

export default class GenStroke extends GenBox {
    constructor(scene, x, y) {
        super(scene, x, y)
        this.color = config.penColor.value
        this.border = config.penWeight.value
        this.samples = [[x, y]]
    }

    static defaultConfigAttribute() {
        return {
            'config.penWeight': config.penWeight,
            'config.penColor': config.penColor,
        }
    }

    static configAttribute() {
        return {
            'config.shapeBorder': config.shapeBorder,
            'config.shapeColor': config.shapeColor,
        }
    }

    creating(x, y) {
        const [px, py] = this.samples.at(-1)
        if (px !== x || py !== y) {
            if (!this.preview) {
                this.preview = new Path2D()
                this.preview.moveTo(0, 0)
            }

            curve(this.preview, px - this.x, py - this.y, x - this.x, y - this.y)
            this.samples.push([x, y])
        }
    }

    idle() {
        if (!this.vertices) {
            let left = this.x
            let right = this.x
            let top = this.y
            let bottom = this.y
            for (const [x, y] of this.samples) {
                left = Math.min(left, x)
                right = Math.max(right, x)
                top = Math.min(top, y)
                bottom = Math.max(bottom, y)
            }

            this.w = Math.max(1, right - left)
            this.h = Math.max(1, bottom - top)
            this.x = (left + right - this.w) / 2
            this.y = (top + bottom - this.h) / 2
            this.vertices = this.samples.map(([x, y]) => [(x - this.x) / this.w, (y - this.y) / this.h])
        } else if (this.samples) {
            this.verticesOutsideFrame = this.vertices.some(([u, v]) => u < 0 || u > 1 || v < 0 || v > 1)
        }

        this.preview = null
        this.samples = null
        super.idle()
    }

    outside(view) {
        return !this.samples && !this.verticesOutsideFrame && super.outside(view)
    }

    setupDraggers() {
        if (this.vertices.length > 1) {
            super.setupDraggers()
        }
    }

    resizeTo(width, height, original) {
        super.resizeTo(width, height)
        const flipX = width < 0
        const flipY = height < 0
        if (flipX || flipY) {
            this.vertices = original.vertices.map(([u, v]) => [flipX ? 1 - u : u, flipY ? 1 - v : v])
        } else {
            this.vertices = original.vertices
        }
    }

    checkStatus() {
        if (this.border <= 0) {
            this.deleted()
        } else if (this.isIdle()) {
            super.checkStatus()
        }
    }

    points() {
        return this.samples || this.vertices.map(([u, v]) => [this.x + u * this.w, this.y + v * this.h])
    }

    trace(path, points) {
        path.moveTo(...points[0])
        for (let i = 0; i < points.length - 1; i++) {
            const [x, y] = points[i]
            const [nx, ny] = points[i + 1]
            curve(path, x, y, nx, ny)
        }

        path.lineTo(...points.at(-1))
        return path
    }

    inkGeometry() {
        const {vertices, x, y, w, h, angle, border, ink} = this
        if (ink && ink.vertices === vertices && ink.x === x && ink.y === y && ink.w === w && ink.h === h
            && ink.angle === angle && ink.border === border) {
            return ink
        }

        const points = this.points()
        let minX = Infinity
        let minY = Infinity
        let maxX = -Infinity
        let maxY = -Infinity
        for (const point of points) {
            if (angle) {
                const rotated = worldPoint(this, ...point)
                point[0] = rotated.x
                point[1] = rotated.y
            }

            minX = Math.min(minX, point[0])
            minY = Math.min(minY, point[1])
            maxX = Math.max(maxX, point[0])
            maxY = Math.max(maxY, point[1])
        }

        const pointBounds = {x: minX, y: minY, w: maxX - minX, h: maxY - minY}
        let left = Infinity
        let top = Infinity
        let right = -Infinity
        let bottom = -Infinity
        let px
        let py
        const curves = []
        function include(nx, ny) {
            left = Math.min(left, nx)
            right = Math.max(right, nx)
            top = Math.min(top, ny)
            bottom = Math.max(bottom, ny)
            px = nx
            py = ny
        }

        this.trace({
            moveTo: include,
            quadraticCurveTo(cx, cy, nx, ny) {
                curves.push([px, py, cx, cy, nx, ny])
                include(extremum(px, cx, nx), extremum(py, cy, ny))
                include(nx, ny)
            },
            lineTo(nx, ny) {
                curves.push([px, py, (px + nx) / 2, (py + ny) / 2, nx, ny])
                include(nx, ny)
            },
        }, points)

        const bounds = {x: left - border / 2, y: top - border / 2, w: right - left + border, h: bottom - top + border}
        this.ink = {vertices, x, y, w, h, angle, border, bounds, pointBounds, curves}
        return this.ink
    }

    pathAt(x, y) {
        if (this.preview) {
            const path = new Path2D()
            path.addPath(this.preview, {e: x, f: y})
            const [sx, sy] = this.samples[0]
            const [tx, ty] = this.samples.at(-1)
            path.lineTo(x + (tx - sx), y + (ty - sy))
            return path
        }

        const {w, h, vertices, cache} = this
        if (cache && vertices === cache.vertices && w === cache.w && h === cache.h && x === cache.x && y === cache.y) {
            return cache.path
        }

        const path = this.trace(new Path2D(), vertices.map(([u, v]) => [x + u * w, y + v * h]))
        this.cache = {x, y, w, h, vertices, path}
        return path
    }

    pointInShapeFrame(x, y, options) {
        const {context} = this
        const width = this.border + 2 * this.hitRadius(options)
        if (!this.verticesOutsideFrame && (x < this.x - width || x > this.x + this.w + width || y < this.y - width || y > this.y + this.h + width)) {
            return false
        }

        if (this.vertices.length === 1) {
            const [[px, py]] = this.points()
            return Math.hypot(x - px, y - py) <= width / 2
        }

        context.save()
        context.resetTransform()
        context.lineCap = 'round'
        context.lineJoin = 'round'
        context.lineWidth = width
        const hit = context.isPointInStroke(this.pathAt(0, 0), x - this.x, y - this.y)
        context.restore()
        return hit
    }

    draw(context = this.context) {
        context.save()
        if ((this.vertices || this.samples).length === 1) {
            const [[u, v]] = this.vertices ?? [[0, 0]]
            context.fillStyle = this.color
            context.beginPath()
            context.arc(this.x + u * this.w, this.y + v * this.h, this.border / 2, 0, 2 * Math.PI)
            context.fill()
        } else {
            context.strokeStyle = this.color
            context.lineWidth = this.border
            context.lineCap = 'round'
            context.lineJoin = 'round'
            context.stroke(this.pathAt(this.x, this.y))
        }

        context.restore()
    }
}
