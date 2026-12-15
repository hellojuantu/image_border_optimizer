import {layerShortcut} from './shortcuts'
import RotationHandle from './rotation_handle'
import ImageCrop from './image_crop'
import {localPoint, withRotation} from '../gen_optimizer/rotation'
import {startErasing} from './eraser'
import {drawTarget, pickBinding} from '../gen_optimizer/connector'
import {pruneGroups} from '../scene/groups'
import {cloneLayers} from '../scene/draft'
import Selection, {shapeBounds} from './selection'
import {anchors, drawGuides, snapMove} from './smart_guides'
import {resizeHandles, startTransform} from './selection_transform'
import GenControls from '../gen_optimizer/gen_controls'
import {layers} from '../scene/layers'
import {config} from '../config/config'
import GenImage from '../gen_optimizer/gen_image'
import {snapAngle} from '../gen_optimizer/gen_line'
import {nearestHandle} from '../gen_optimizer/gen_dragger'
import {boardOrigin, setBoardTransform} from './board'
import {relativeShape} from '../scene/render'

export function belowDragThreshold(origin, point, axisLocked, threshold = 10) {
    const dx = Math.abs(point.clientX - origin.clientX)
    const dy = Math.abs(point.clientY - origin.clientY)
    const distance = axisLocked ? Math.max(dx, dy) : Math.hypot(dx, dy)
    return distance < threshold
}

function constrainedEnd(shape, {x, y}, nx, ny) {
    const dx = nx - x
    const dy = ny - y
    if (shape.segments) {
        return snapAngle(x, y, nx, ny)
    }

    const size = Math.max(Math.abs(dx), Math.abs(dy))
    return [x + (dx < 0 ? -size : size), y + (dy < 0 ? -size : size)]
}

export default class ShapeControls extends GenControls {
    constructor(scene) {
        super(scene)
        this.selection = new Selection(() => this.shapes)
        this.setupKey()
        scene.listen(document, 'click', event => {
            if (this.crop && !this.optimizer.drawing && !this.canvasArea.contains(event.target)
                && !event.target.closest('.image-crop, [data-panel=properties], .canvas-zoom, .minimap, .return-to-content')) {
                this.finishCrop(true)
            }
        }, {capture: true})
    }

    get crop() {
        const session = this.cropSession
        if (!session || session.shape !== this.single || session.shape.locked) {
            return null
        }

        return session
    }

    startCrop() {
        const shape = this.single
        if (this.crop || !(shape instanceof GenImage) || shape.locked || this.scene.tool !== 'select') {
            return
        }

        this.cropSession = new ImageCrop(shape)
        this.showProperties()
        this.canvas.focus({preventScroll: true})
    }

    finishCrop(apply) {
        if (apply && this.crop) {
            this.crop.commit()
            this.scene.saveDraft()
        }

        this.cropSession = null
        this.showProperties()
    }

    get single() {
        return this.selection.items.size === 1 ? this.selection.items.values().next().value : null
    }

    select(shape, additive = false) {
        this.selection.select(shape, additive)
        this.showProperties()
    }

    showProperties() {
        this.scene.getComponent('layers').buildWith()
        if (this.selection.items.size > 1 || this.selection.hasLocked) {
            this.scene.getComponent('attribute').buildWith({selection: this.selection})
        } else {
            const fields = this.single?.selected() ?? this.scene.page.toolFields()
            this.scene.getComponent('attribute').buildWith(fields)
        }

        this.optimizer.requestDraw()
    }

    toggleLock() {
        if (this.crop) {
            this.finishCrop(true)
        }

        this.selection.toggleLock()
        this.refreshLayers()
        this.showProperties()
    }

    changeGrouping(group) {
        if (this.selection.hasLocked) {
            return
        }

        if (group) {
            this.selection.group()
        } else {
            this.selection.ungroup()
        }

        this.refreshLayers()
        this.showProperties()
    }

    selectionTarget(x, y, {includeLocked = true, preferSelected = false} = {}) {
        const hits = this.shapesAt(x, y)
        const top = hits.next().value
        if (!includeLocked && top?.locked) {
            for (const candidate of hits) {
                if (!candidate.locked) {
                    return candidate
                }
            }

            return null
        }

        const shape = this.pickHit(top, hits, x, y, {preferSelected})

        if (shape || !this.selection.items.size || (!includeLocked && this.selection.hasLocked)) {
            return shape
        }

        const single = this.single
        if (single) {
            if (!single.inSelectionBox) {
                return null
            }

            const point = localPoint(single, x, y)
            return single.inSelectionBox(point.x, point.y) ? single : null
        }

        return this.inGroupBounds(x, y) ? this.selection.items.values().next().value : null
    }

    inGroupBounds(x, y) {
        const {x: left, y: top, w, h} = this.selection.bounds()
        return x >= left && x <= left + w && y >= top && y <= top + h
    }

    rotationHandle() {
        if (this.scene.tool !== 'select' || !this.selection.items.size || this.selection.hasLocked) {
            return null
        }

        if (this.rotation) {
            return this.rotation
        }

        const single = this.single
        if (single?.segments) {
            return single.hasPreview ? new RotationHandle(this.selection.bounds(), single.draggers) : null
        }

        return new RotationHandle(single ?? this.selection.bounds())
    }

    hitTest(x, y, additive = false) {
        if (this.scene.tool !== 'select') {
            return null
        }

        if (this.crop) {
            const target = this.crop.hitTest(x, y)
            return target && {target}
        }

        const rotation = this.rotationHandle()
        if (rotation?.contains(x, y)) {
            return {target: rotation}
        }

        if (this.single && !this.single.locked) {
            const point = localPoint(this.single, x, y)
            const handle = nearestHandle(this.single.draggers, point.x, point.y)
            if (handle) {
                return {shape: this.single, target: handle}
            }
        }

        if (this.selection.items.size > 1 && !this.selection.hasLocked) {
            const corner = nearestHandle(resizeHandles(this.selection.bounds()), x, y)
            if (corner) {
                return {target: corner}
            }
        }

        const options = {includeLocked: false}
        const shape = additive ? this.pointInShape(x, y, options) : this.selectionTarget(x, y, options)

        return shape && {shape, target: shape}
    }

    hoverArrowHandle(hit) {
        const onHandle = hit?.shape?.beginConnection && hit.target !== hit.shape
        const handle = onHandle ? hit.target : null
        if (this.hoveredHandle !== handle) {
            if (this.hoveredHandle) {
                this.hoveredHandle.hovered = false
            }

            this.hoveredHandle = handle
            if (handle) {
                handle.hovered = true
            }

            this.optimizer.requestDraw({viewOnly: true})
        }
    }

    previewConnection(x, y, modifiers = {}) {
        const route = config.route.value
        const binding = pickBinding(this.shapes, x, y, route, modifiers)
        if (binding || this.hoverTarget) {
            this.hoverTarget = binding && {binding, x, y, route, constrained: modifiers.constrained}
            this.optimizer.requestDraw({viewOnly: true})
        }
    }

    eraseGesture(x, y, altKey) {
        this.eraser = startErasing(this, x, y, altKey)
        return this.eraser
    }

    guideTargets() {
        const {items} = this.selection
        const view = this.canvasView()
        const targets = []
        for (const shape of this.shapes) {
            if (items.has(shape) || shape.isDeleted() || shape.editing || shape.outside?.(view)
                || items.has(shape.fromBinding?.target) || items.has(shape.toBinding?.target)) {
                continue
            }

            for (const point of anchors(shape.segments ? shape : shapeBounds([shape]))) {
                if (point.right >= view.left && point.left <= view.right && point.bottom >= view.top && point.top <= view.bottom) {
                    targets.push(point)
                }
            }
        }

        return targets
    }

    canDragSelection(shape, x, y) {
        const {selection, single} = this
        if (!selection.items.size || selection.hasLocked) {
            return false
        }

        if (selection.items.has(shape)) {
            return true
        }

        if (single) {
            const point = localPoint(single, x, y)
            return single.pointInShapeFrame(point.x, point.y)
        }

        return this.inGroupBounds(x, y)
    }

    cycleTarget(x, y) {
        const {selection} = this
        if (!selection.items.size || selection.hasLocked) {
            return null
        }

        const chosen = new Set(Array.from(selection.items, shape => selection.groupKey(shape)))
        if (chosen.size !== 1) {
            return null
        }

        const hits = new Map()
        for (const shape of this.shapesAt(x, y, {includeLocked: false})) {
            const key = selection.groupKey(shape)
            if (selection.contains(shape) && !hits.has(key)) {
                hits.set(key, shape)
            }
        }

        const stack = [...hits.values()]
        const current = stack.findIndex(shape => selection.items.has(shape))
        if (current < 0 || stack.length < 2) {
            return null
        }

        return stack[(current + 1) % stack.length]
    }

    cycleOrDrag(hit, origin, next, start) {
        const moving = hit.target === hit.shape
        let drag
        return {
            moving,
            resizing: !moving,
            move: (nx, ny, shift, alt, snap, point) => {
                if (!drag && belowDragThreshold(origin, point, moving && shift)) {
                    return false
                }

                drag ??= start()
                return drag.move(nx, ny, shift, alt, snap, point)
            },
            finish: type => {
                if (drag) {
                    this.finishGesture(drag, type)
                } else if (type === 'pointerup') {
                    this.select(next)
                }
            },
        }
    }

    clickSelection(x, y, {shiftKey, altKey, ctrlKey, metaKey}) {
        const clicked = this.pointInShape(x, y, {includeLocked: false})
        if (clicked) {
            if (!shiftKey && (ctrlKey || metaKey) && clicked.groupIds.length) {
                this.selection.editingGroup = clicked.groupIds[0]
            }

            this.selection.select(clicked, shiftKey && !this.selection.hasLocked)
        } else if (!altKey && !shiftKey && this.single && !this.single.groupId) {
            this.selection.clear()
        }
    }

    dragSelection(x, y, event) {
        const originals = this.selection.items
        const transform = startTransform(this.selection, null, x, y)
        const moving = anchors(this.single?.segments ? this.single : this.selection.bounds())
        let targets
        let copies
        let dragged = false
        let move = transform.move
        return {
            moving: true,
            move: (nx, ny, shift, alt, snap, point) => {
                if (shift) {
                    if (Math.abs(point.clientX - event.clientX) >= Math.abs(point.clientY - event.clientY)) {
                        ny = y
                    } else {
                        nx = x
                    }
                }

                const shiftClick = event.shiftKey && belowDragThreshold(event, point, event.shiftKey, 3)
                const altClick = (event.altKey || alt) && belowDragThreshold(event, point, shift)
                if (!dragged && (shiftClick || altClick || (nx === x && ny === y))) {
                    return false
                }

                if (alt && !copies && !altClick) {
                    transform.finish('pointercancel')
                    copies = this.copySelection()
                    this.insertLayers(copies, 0, 0)
                    move = this.selection.startMove(x, y)
                    targets = null
                }

                dragged = true
                if (snap) {
                    targets ??= this.guideTargets()
                    const {dx, dy, guides} = snapMove(moving, targets, nx - x, ny - y, config.zoom.value / 100, shift)
                    this.guides = guides
                    move(x + dx, y + dy)
                } else {
                    this.guides = null
                    move(nx, ny)
                }
            },
            finish: type => {
                this.guides = null
                if (!dragged && type === 'pointerup') {
                    this.clickSelection(x, y, event)
                }

                if (!copies) {
                    transform.finish(type)
                } else if (type !== 'pointerup') {
                    for (const copy of copies) {
                        copy.deleted()
                    }

                    this.selection.items = originals
                }

                this.showProperties()
            },
        }
    }

    startMarquee(x, y, event, {throughLock = false} = {}) {
        const additive = event.shiftKey
        const target = throughLock ? null : this.pointInShape(x, y)
        const onLock = throughLock || target?.locked
        const selection = this.selection.startMarquee(x, y, additive)
        this.showProperties()
        return {
            marquee: true,
            move: (nx, ny, shift, _alt, _snap, point) => {
                if (onLock && !this.marquee && belowDragThreshold(event, point)) {
                    return false
                }

                this.marquee = {x, y, w: nx - x, h: ny - y}
                if (selection.move(nx, ny, shift)) {
                    this.showProperties()
                }
            },
            finish: type => {
                if (type !== 'pointerup') {
                    selection.cancel()
                } else if (!this.marquee && throughLock) {
                    selection.cancel()
                    this.clickSelection(x, y, event)
                } else if (!this.marquee && !additive && target?.locked) {
                    this.selection.select(target)
                }

                this.marquee = null
                this.showProperties()
            },
        }
    }

    startGesture(x, y, event) {
        const {shiftKey: additive, altKey, ctrlKey, metaKey} = event
        const {tool} = this.scene
        if (tool === 'eraser') {
            return this.eraseGesture(x, y, altKey)
        }

        const hit = this.hitTest(x, y, additive)
        if (this.crop) {
            if (hit) {
                return this.crop.startDrag(x, y, hit.target)
            }

            return {finish: type => {
                if (type === 'pointerup') {
                    this.finishCrop(true)
                }
            }}
        }

        if (hit) {
            const endpoint = hit.shape?.segments && hit.target !== hit.shape
            if (altKey && !additive && !ctrlKey && !metaKey && !endpoint && !(hit.target instanceof RotationHandle)) {
                const next = this.cycleTarget(x, y)
                if (next) {
                    return this.cycleOrDrag(hit, event, next, () => this.startHit(hit, x, y, event))
                }
            }

            return this.startHit(hit, x, y, event)
        }

        if (tool === 'text') {
            return null
        }

        if (tool === 'select') {
            return this.startMarquee(x, y, event)
        }

        this.selection.clear()
        const Shape = layers[tool].type
        const shape = Shape.new(this.scene, x, y)
        shape.beginConnection?.({skip: ctrlKey || metaKey, fixed: altKey, constrained: additive})
        const start = shape.segments ? shape.anchorPoint('from') : {x, y}
        this.addLayer(shape)
        return {
            shape,
            move: (nx, ny, shift = additive, alt, skipBinding) => {
                if (tool === 'arrow' && nx === x && ny === y) {
                    return shape.resetConnection()
                }

                const constrained = shift && tool !== 'pen'
                const end = constrained ? constrainedEnd(shape, start, nx, ny) : [nx, ny]
                return shape.creating(...end, {skip: skipBinding, fixed: alt, constrained: shift})
            },
        }
    }

    startHit(hit, x, y, event) {
        const {shiftKey: additive} = event
        if (hit.target instanceof RotationHandle) {
            this.rotation = hit.target
        }

        if (!hit.shape) {
            return {resizing: true, ...startTransform(this.selection, hit.target, x, y)}
        }

        if (hit.target === hit.shape) {
            const selected = this.selection.items.has(hit.shape)
            if (!selected && this.pointInShape(x, y)?.locked) {
                return this.startMarquee(x, y, event, {throughLock: true})
            }

            if ((!additive || selected) && this.canDragSelection(hit.shape, x, y)) {
                return this.dragSelection(x, y, event)
            }

            if (additive) {
                return {finish: type => {
                    if (type === 'pointerup') {
                        this.select(hit.shape, !this.selection.hasLocked)
                    }
                }}
            }

            this.select(hit.shape)
            return this.dragSelection(x, y, event)
        }

        const shape = this.single
        shape.beginEndpointDrag?.(hit.target.end)
        return {shape, endpoint: !!shape.beginEndpointDrag, ...startTransform(this.selection, hit.target, x, y)}
    }

    get singleUseTool() {
        const {tool, page} = this.scene
        return !!layers[tool] && tool !== 'pen' && !page.toolLocked
    }

    finishGesture({shape, finish, resizing, endpoint}, eventType = 'pointerup') {
        this.rotation = null
        finish?.(eventType)
        if (resizing) {
            this.showProperties()
        }

        if (!shape) {
            return
        }

        const creating = shape.isCreating()
        if (creating && eventType !== 'pointerup') {
            shape.deleted()
            return
        }

        shape.checkStatus()
        if (shape.isDeleted()) {
            if (!creating) {
                this.selection.clear()
                this.showProperties()
            }

            return
        }

        if (endpoint && eventType === 'pointerup' && shape.bindingChanged) {
            this.panel.shapes = this.selection.bindingOrder(shape)
        }

        shape.update()
        shape.idle()
        if (creating) {
            if (!this.singleUseTool) {
                this.refreshLayers()
                return
            }

            this.scene.page.setTool('select')
        }

        this.select(shape)
    }

    deleteSelection() {
        if (this.selection.hasLocked) {
            return
        }

        for (const shape of this.selection.items) {
            shape.deleted()
        }

        this.selection.clear()
        this.update()
        this.showProperties()
    }

    selectAll() {
        this.scene.page.setTool('select')
        this.selection.items = new Set(this.shapes.filter(shape => !shape.locked))
        this.showProperties()
    }

    selectedLayers() {
        return this.shapes.filter(shape => this.selection.items.has(shape))
    }

    copySelection() {
        const originals = this.selectedLayers()
        const copies = cloneLayers(this.scene, originals)
        copies.forEach((copy, index) => {
            copy.groupIds = copy.groupIds.slice(0, this.selection.groupDepth(originals[index]))
        })

        return copies
    }

    duplicateSelection() {
        this.insertLayers(this.copySelection(), 16, 16)
    }

    insertLayers(shapes, dx, dy, select = true) {
        const moving = new Set(shapes)
        for (const shape of shapes) {
            shape.moveTo(shape.x + dx, shape.y + dy, moving)
        }

        if (!select) {
            this.scene.saveDraft()
            this.shapes.unshift(...shapes)
            this.scene.saveDraft({separate: true})
            this.refreshLayers()
            if (this.single?.image) {
                this.scene.getComponent('attribute').refresh()
            }

            return
        }

        this.selection.insert(moving)
        this.refreshLayers()
        this.showProperties()
    }

    setupKey() {
        const directions = {ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1]}
        this.scene.listen(document, 'keydown', event => {
            if (event.defaultPrevented || this.optimizer.drawing
                || event.target.closest('input, textarea, select, dialog, [contenteditable]')) {
                return
            }

            const layer = layerShortcut(event)
            if (layer && this.selection.items.size && !this.crop && !this.selection.hasLocked) {
                event.preventDefault()
                this.moveSelection(layer.step, layer)
                return
            }

            if (event.altKey) {
                return
            }

            const key = event.key.toLowerCase()
            if (this.crop && (directions[event.key] || key === 'delete' || key === 'backspace'
                || ((event.metaKey || event.ctrlKey) && ['a', 'c', 'd', 'g', 'v', 'x', 'y', 'z'].includes(key)))) {
                this.finishCrop(true)
            }

            if (event.metaKey || event.ctrlKey) {
                if (key === 'a' && this.shapes.length) {
                    event.preventDefault()
                    this.selectAll()
                } else if (key === 'l' && event.shiftKey && this.selection.items.size) {
                    event.preventDefault()
                    if (!event.repeat) {
                        this.toggleLock()
                    }
                } else if (key === 'd' && this.selection.items.size) {
                    event.preventDefault()
                    if (!this.selection.hasLocked) {
                        this.duplicateSelection()
                    }
                }
            } else if (directions[event.key] && this.selection.items.size && !this.selection.hasLocked) {
                event.preventDefault()
                const [dx, dy] = directions[event.key]
                const step = event.shiftKey ? 10 : 1
                this.selection.startMove(0, 0)(dx * step, dy * step)
                this.showProperties()
            }
        })

        const remove = status => {
            if (status === 'down' && !this.optimizer.drawing && this.selection.items.size) {
                this.deleteSelection()
            }
        }

        this.optimizer.registerAction('Backspace', remove)
        this.optimizer.registerAction('Delete', remove)
        this.optimizer.registerAction('Escape', status => {
            if (status !== 'down') {
                return
            }

            if (this.crop) {
                this.scene.page.cancelGesture()
                this.finishCrop(false)
            } else if (this.optimizer.drawing) {
                this.scene.page.cancelGesture()
                if (this.singleUseTool) {
                    this.scene.page.exitTool()
                }
            } else {
                this.scene.page.exitTool()
            }
        })

        this.optimizer.registerAction('g', (status, event) => {
            if (status !== 'down' || this.optimizer.drawing || !(event.ctrlKey || event.metaKey) || !this.selection.items.size) {
                return
            }

            event.preventDefault()
            this.changeGrouping(!event.shiftKey)
        })
    }

    pointInShape(x, y, options = {}) {
        const hits = this.shapesAt(x, y, options)
        const top = hits.next().value
        return this.pickHit(top, hits, x, y, options)
    }

    pickHit(top, hits, x, y, {preferSelected, includeInterior}) {
        if (!top || top.locked || includeInterior) {
            return top ?? null
        }

        const selected = this.selection.items
        if (preferSelected && selected.has(top)) {
            return top
        }

        const point = localPoint(top, x, y)
        const precise = top.pointInShapeFrame(point.x, point.y, {precise: true})
        if (precise && !preferSelected) {
            return top
        }

        let next = null
        for (const candidate of hits) {
            if (!preferSelected || selected.has(candidate)) {
                return candidate
            }

            next ??= candidate
        }

        if (precise) {
            return top
        }

        return next ?? top
    }

    *shapesAt(x, y, {includeLocked = true, includeInterior = false} = {}) {
        for (const shape of this.shapes) {
            if ((!includeLocked && shape.locked) || shape.isDeleted() || shape.editing) {
                continue
            }

            const point = localPoint(shape, x, y)
            if (shape.pointInShapeFrame(point.x, point.y, {includeInterior})) {
                yield shape
            }
        }
    }

    addLayer(shape) {
        this.shapes.unshift(shape)
        if (shape.isIdle()) {
            this.refreshLayers()
        }
    }

    canMoveSelection(step) {
        return this.selection.layerOrder(step, false) !== this.shapes
    }

    moveSelection(step, {toEdge} = {}) {
        const order = this.selection.layerOrder(step, toEdge)
        if (order === this.shapes) {
            return
        }

        this.panel.shapes = order
        this.showProperties()
    }

    get shapes() {
        return this.panel.shapes
    }

    refreshLayers() {
        this.scene.syncWelcome()
        this.scene.getComponent('layers').buildWith()
        this.canvas.dispatchEvent(new Event('layerschange'))
        this.optimizer.requestDraw()
    }

    update() {
        if (this.cropSession && !this.crop) {
            this.cropSession = null
        }

        const removed = []
        for (let i = this.shapes.length - 1; i >= 0; i--) {
            const shape = this.shapes[i]
            if (shape.isIdle() && !this.optimizer.drawing) {
                shape.checkStatus()
            }

            if (shape.isDeleted()) {
                this.selection.items.delete(shape)
                this.shapes.splice(i, 1)
                removed.push(shape)
            } else {
                shape.update()
            }
        }

        if (removed.length) {
            pruneGroups(this.shapes, removed)
            if (this.selection.editingGroup && !this.shapes.some(shape => this.selection.contains(shape))) {
                this.selection.clear()
            }

            this.refreshLayers()
        }
    }

    canvasView() {
        const {canvas} = this
        const {x, y} = this.panel.view
        const pixel = 100 / config.zoom.value / this.ratio
        return {
            left: x - pixel,
            right: x + (canvas.width + 1) * pixel,
            top: y - pixel,
            bottom: y + (canvas.height + 1) * pixel,
        }
    }

    drawShape(source, origin) {
        const shape = origin ? relativeShape(source, origin) : source
        if (origin && source.editingLayout) {
            const layout = source.editingLayout
            shape.editingLayout = {...layout, x: layout.x - origin.x, y: layout.y - origin.y}
        }

        if (origin && source.candidate) {
            const {candidate} = source
            const target = relativeShape(candidate.binding.target, origin)
            const binding = {...candidate.binding, target}
            shape.candidate = {...candidate, binding, x: candidate.x - origin.x, y: candidate.y - origin.y}
        }

        const preview = this.colorPreview
        if (!preview || !this.selection.items.has(source) || shape[preview.property] == null) {
            shape.render()
            return
        }

        const {property, color} = preview
        const original = shape[property]
        try {
            shape[property] = color
            shape.render()
        } finally {
            shape[property] = original
        }
    }

    draw() {
        const crop = this.crop
        const shapes = this.single?.bindingChanged ? this.selection.bindingOrder(this.single) : this.shapes
        const view = this.canvasView()
        const origin = boardOrigin(this)
        if (origin) {
            this.context.save()
            setBoardTransform(this.context, this, origin)
        }

        for (let i = shapes.length - 1; i >= 0; i--) {
            const shape = shapes[i]
            if (this.eraser) {
                this.eraser.draw(shape, origin ? relativeShape(shape, origin) : shape)
            } else if (!shape.editing && shape !== crop?.shape && !shape.outside?.(view)) {
                this.drawShape(shape, origin)
            }
        }

        this.eraser?.drawTrail(origin)
        if (origin) {
            this.context.restore()
        }

        const lockedBounds = this.selection.hasLocked ? this.selection.bounds() : null
        this.scene.getComponent('unlock').refresh(lockedBounds)
        if (crop) {
            crop.draw(this.context)
            return
        }

        if (this.scene.tool === 'arrow') {
            drawTarget(this.context, this.hoverTarget)
        }

        if (this.selection.editingGroup) {
            const bounds = shapeBounds(this.shapes.filter(shape => this.selection.contains(shape)))
            if (bounds) {
                const gap = 600 / config.zoom.value
                this.context.save()
                this.context.setLineDash([gap, gap])
                this.drawBounds({x: bounds.x - gap, y: bounds.y - gap, w: bounds.w + gap * 2, h: bounds.h + gap * 2})
                this.context.restore()
            }
        }

        if (this.marquee) {
            this.drawBounds(this.marquee, {shade: true})
        }

        if (lockedBounds) {
            this.drawBounds(lockedBounds)
        } else if (this.single) {
            withRotation(this.context, this.single, () => this.single.drawSelection())
        } else if (this.selection.items.size && !this.rotation) {
            const bounds = this.selection.bounds()
            this.drawBounds(bounds)
            for (const handle of resizeHandles(bounds)) {
                handle.draw(this.context)
            }
        }

        if (!this.single?.dragHandle) {
            this.rotationHandle()?.draw(this.context, this.panel.view)
        }

        if (this.guides?.length) {
            drawGuides(this.context, this.guides, config.zoom.value / 100)
        }
    }

    drawBounds({x, y, w, h}, {shade} = {}) {
        const {context} = this
        context.save()
        context.strokeStyle = '#245dd1'
        context.lineWidth = 1 / (config.zoom.value / 100)
        if (!shade && this.selection.hasLocked) {
            context.strokeStyle = '#767b88'
            context.setLineDash([4, 3])
        }

        if (shade) {
            context.fillStyle = '#245dd10d'
            context.fillRect(x, y, w, h)
        }

        context.strokeRect(x, y, w, h)
        context.restore()
    }
}
