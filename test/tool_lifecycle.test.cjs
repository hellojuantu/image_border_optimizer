const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, editor, drag, mouseInput} = require('../test-support/editor.cjs')

const pressed = async (page, tool) => {
    const button = page.locator('.tools').getByRole('button', {name: tool, exact: true})
    assert.equal(await button.getAttribute('aria-pressed'), 'true')
}

const boxTools = Object.entries({r: 'Rectangle', d: 'Diamond', o: 'Ellipse'})
const shapeTools = [...boxTools, ['a', 'Arrow'], ['l', 'Line']]

const selected = page => page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts()

for (const {name, releaseY} of cartesian({
    name: ['Rectangle', 'Diamond', 'Ellipse', 'Arrow', 'Line', 'Pen'],
    releaseY: [355, 295],
})) {
    test(`fast toolbar drags use the release point even when Chrome skips the last move [${name}, y=${releaseY}]`, async t => {
        const page = await editor(t, null, {colorScheme: 'dark', deviceScaleFactor: 2})
        const send = await mouseInput(page)
        await page.locator('#id-canvas').evaluate(canvas => {
            window.moves = []
            canvas.addEventListener('pointermove', event => {
                if (event.buttons === 1) {
                    window.moves.push([event.clientX, event.clientY])
                }
            })
        })

        await page.locator('.tools').getByRole('button', {name, exact: true}).click()
        await send('mousePressed', 340, 200)
        const moveY = name === 'Ellipse' ? 200 : 295
        const moves = name === 'Rectangle' ? [] : [[450, moveY]]
        for (const [x, y] of moves) {
            await send('mouseMoved', x, y)
        }

        await send('mouseReleased', 530, releaseY)
        assert.deepEqual(await page.evaluate(() => window.moves.splice(0)), moves)
        const pen = name === 'Pen'
        await pressed(page, pen ? 'Pen' : 'Select')
        assert.deepEqual(await selected(page), pen ? [] : [name])
        const {layers} = await boardPanel(page)
        assert.equal(layers.length, 1)
        const layer = layers[0]
        if (name === 'Arrow' || name === 'Line') {
            assert.deepEqual([layer.fromX, layer.fromY, layer.toX, layer.toY], [340, 200, 530, releaseY])
        } else {
            assert.deepEqual([layer.x, layer.y, layer.w, layer.h], [340, 200, 190, releaseY - 200])
        }

        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
        assert.ok(await page.getByTitle('Undo', {exact: true}).isDisabled())
    })
}

for (const {width, height} of cartesian({
    width: [190, 45],
    height: [155, 96],
})) {
    test(`a visible preview survives a blocked pointerup when Chrome still delivers mouseup [${width}×${height}]`, async t => {
        const page = await editor(t, () => {
            window.addEventListener('pointerup', event => event.stopImmediatePropagation(), true)
        })

        await page.keyboard.press('r')
        await page.mouse.move(340, 200)
        await page.mouse.down()
        await page.mouse.move(340 + width, 200 + height)
        await page.locator('#id-canvas').evaluate(async canvas => {
            await new Promise(requestAnimationFrame)
            if (!canvas.getContext('2d').getImageData(340, 280, 1, 1).data[3]) {
                throw new Error('Missing rectangle preview')
            }
        })

        await page.mouse.up()
        await pressed(page, 'Select')
        assert.deepEqual(await selected(page), ['Rectangle'])
        await page.reload()
        await page.locator('.canvas-objects button').waitFor()
        const [rect] = (await boardPanel(page)).layers
        assert.deepEqual([rect.w, rect.h], [width, height])
    })
}

for (const {previewX, releaseX} of cartesian({
    previewX: [530, 585],
    releaseX: [1100, 1200],
})) {
    test(`capture loss on release over Properties preserves canvas coordinates [preview=${previewX}, release=${releaseX}]`, async t => {
        const page = await editor(t, () => {
            window.addEventListener('pointerup', event => {
                window.overProperties = !!event.target.closest('.attr-container')
            }, true)
        })

        const send = await mouseInput(page)
        await page.keyboard.press('r')
        await send('mousePressed', 340, 200)
        await send('mouseMoved', previewX, 355)
        await page.locator('#id-canvas').evaluate(canvas => canvas.releasePointerCapture(1))
        await send('mouseReleased', releaseX, 250)
        assert.equal(await page.evaluate(() => window.overProperties), true)
        assert.deepEqual(await selected(page), ['Rectangle'])
        const [rect] = (await boardPanel(page)).layers
        assert.deepEqual([rect.x, rect.y, rect.w, rect.h], [340, 200, releaseX - 340, 50])
    })
}

for (const {key, axis} of cartesian({
    key: ['r', 'd', 'o'],
    axis: ['horizontal', 'vertical'],
})) {
    test(`returning to the starting ${axis} axis keeps the last nonempty box preview for ${key}`, async t => {
        const page = await editor(t)
        await page.keyboard.press(key)
        await page.mouse.move(340, 200)
        await page.mouse.down()
        await page.mouse.move(450, 295)
        const [x, y] = axis === 'horizontal' ? [530, 200] : [340, 355]
        await page.mouse.move(x, y)
        await page.mouse.up()
        await pressed(page, 'Select')
        const [box] = (await boardPanel(page)).layers
        assert.deepEqual([box.x, box.y, box.w, box.h], [340, 200, 110, 95])
        await page.keyboard.press('Delete')
    })
}

for (const {tool, axis} of cartesian({
    tool: boxTools,
    axis: [{preview: [540, 200], release: [541, 201]}, {preview: [341, 400], release: [341, 401]}],
})) {
    test(`release drift after lifting Shift cannot flatten a square [${tool[1]}, preview=${axis.preview}]`, async t => {
        const page = await editor(t)
        const send = await mouseInput(page, 8)
        await page.keyboard.press(tool[0])
        await page.keyboard.down('Shift')
        await send('mousePressed', 340, 200)
        await send('mouseMoved', ...axis.preview)
        await page.keyboard.up('Shift')
        await send('mouseReleased', ...axis.release, 0)
        const [box] = (await boardPanel(page)).layers
        assert.deepEqual([box.x, box.y, box.w, box.h], [340, 200, 200, 200])
    })
}

for (const {key, direction} of cartesian({key: ['r', 'o'], direction: [1, -1]})) {
    test(`a thin opposite drag after initial jitter uses the release [${key}, direction=${direction}]`, async t => {
        const page = await editor(t)
        const send = await mouseInput(page)
        await page.keyboard.press(key)
        await send('mousePressed', 550, 350)
        await send('mouseMoved', 550 + 6 * direction, 350 + 7 * direction)
        await send('mouseReleased', 550 - 40 * direction, 350 - direction)
        const [box] = (await boardPanel(page)).layers
        assert.deepEqual([box.x, box.y, box.w, box.h], [direction > 0 ? 510 : 550, direction > 0 ? 349 : 350, 40, 1])
    })
}

for (const {jitter, shift} of cartesian({
    jitter: [1, -1],
    shift: [false, true],
})) {
    test(`initial jitter cannot swallow a fast opposite release [jitter=${jitter}, Shift=${shift}]`, async t => {
        const page = await editor(t)
        const send = await mouseInput(page, shift ? 8 : 0)
        await page.keyboard.press('r')
        await send('mousePressed', 550, 350)
        await send('mouseMoved', 550 + jitter, 350 + jitter)
        await send('mouseReleased', 550 - jitter * 150, 350 - jitter * 100)
        const [box] = (await boardPanel(page)).layers
        const height = shift ? 150 : 100
        assert.deepEqual([box.x, box.y, box.w, box.h], [jitter > 0 ? 400 : 550, jitter > 0 ? 350 - height : 350, 150, height])
    })
}

for (const {height, releaseY} of cartesian({
    height: [100, 50],
    releaseY: [151, 149],
})) {
    test(`a wider release cannot collapse a rectangle preview to one pixel high [height=${height}, y=${releaseY}]`, async t => {
        const page = await editor(t)
        const send = await mouseInput(page)
        await page.keyboard.press('r')
        await send('mousePressed', 300, 150)
        await send('mouseMoved', 800, 150 + height)
        await send('mouseReleased', 850, releaseY)
        const [box] = (await boardPanel(page)).layers
        assert.deepEqual([box.x, box.y, box.w, box.h], [300, 150, 500, height])
    })
}

for (const {previewY, releaseY} of cartesian({
    previewY: [251, 255],
    releaseY: [160, 249],
})) {
    test(`a fast release can expand a shallow preview across the starting horizontal [preview=${previewY}, release=${releaseY}]`, async t => {
        const page = await editor(t)
        const send = await mouseInput(page)
        await page.keyboard.press('r')
        await send('mousePressed', 300, 250)
        await send('mouseMoved', 310, previewY)
        await send('mouseReleased', 750, releaseY)
        const [box] = (await boardPanel(page)).layers
        assert.deepEqual([box.x, box.y, box.w, box.h], [300, releaseY, 450, 250 - releaseY])
    })
}

for (const {side, flipX} of cartesian({
    side: [300, 200],
    flipX: [480, 720],
})) {
    test(`a Shift square can change its longer axis on release without flipping across the origin [side=${side}, flipped end x=${flipX}]`, async t => {
        const page = await editor(t)
        const shift = 8
        const send = await mouseInput(page, shift)
        await page.keyboard.press('r')
        await send('mousePressed', 350, 200)
        await send('mouseMoved', 550, 200)
        await send('mouseReleased', 540, 200 + side)
        await page.keyboard.press('r')
        await send('mousePressed', 600, 350)
        await send('mouseMoved', 700, 450)
        await send('mouseReleased', flipX, 230)
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.map(({x, y, w, h}) => [x, y, w, h]), [[600, 350, 100, 100], [350, 200, side, side]])
    })
}

for (const {key, axis} of cartesian({
    key: ['l', 'a'],
    axis: [
        {move: [530, 220], snapped: [530, 200]},
        {move: [360, 390], snapped: [340, 390]},
    ],
})) {
    test(`releasing Shift without moving keeps the previewed line angle [${key}, move=${axis.move}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press(key)
        await page.mouse.move(340, 200)
        await page.mouse.down()
        await page.keyboard.down('Shift')
        await page.mouse.move(...axis.move)
        await page.keyboard.up('Shift')
        await page.mouse.up()
        const [line] = (await boardPanel(page)).layers
        assert.deepEqual([line.toX, line.toY], axis.snapped)
    })
}

for (const {tool, offset} of cartesian({
    tool: shapeTools,
    offset: [[30, 45], [-30, -45]],
})) {
    test(`one drag selects each new shape for immediate repositioning [${tool[1]}, offset=${offset}]`, async t => {
        const page = await editor(t)
        const [key, name] = tool
        const [dx, dy] = offset
        await page.keyboard.press(key)
        await pressed(page, name)
        await drag(page, [340, 170], [480, 250])
        await pressed(page, 'Select')
        assert.deepEqual(await selected(page), [name])
        await drag(page, [410, 210], [410 + dx, 210 + dy])
        const layer = (await boardPanel(page)).layers[0]
        if (name === 'Arrow' || name === 'Line') {
            assert.deepEqual([layer.fromX, layer.fromY, layer.toX, layer.toY], [340 + dx, 170 + dy, 480 + dx, 250 + dy])
        } else {
            assert.deepEqual([layer.x, layer.y, layer.w, layer.h], [340 + dx, 170 + dy, 140, 80])
        }

        assert.deepEqual(await selected(page), [name])
        await page.keyboard.press('Delete')
        await page.locator('.canvas-objects button').waitFor({state: 'detached'})
    })
}

for (const {width, secondY} of cartesian({
    width: [100, 140],
    secondY: [280, 130],
})) {
    test(`locked tools create repeated shapes without selecting or resizing the previous one [width=${width}, second y=${secondY}]`, async t => {
        const page = await editor(t)
        const lock = page.locator('[data-lock]')
        await page.keyboard.press('d')
        await drag(page, [560, 140], [640, 210])
        const handleAlpha = () => page.locator('#id-canvas').evaluate(async canvas => {
            await new Promise(requestAnimationFrame)
            return canvas.getContext('2d').getImageData(558, 138, 1, 1).data[3]
        })

        assert.ok(await handleAlpha() > 0)
        await page.keyboard.press('q')
        assert.equal(await lock.getAttribute('aria-pressed'), 'true')
        await page.keyboard.press('r')
        await drag(page, [320, 140], [320 + width, 200])
        await drag(page, [320 + width, 200], [530, secondY])
        await pressed(page, 'Rectangle')
        assert.equal(await handleAlpha(), 0)
        assert.deepEqual(await selected(page), [])
        await page.keyboard.press('a')
        await drag(page, [580, 280], [650, 280])
        await pressed(page, 'Arrow')
        assert.deepEqual(await selected(page), [])
        assert.deepEqual(await page.locator('.canvas-objects button').allInnerTexts(), ['Arrow', 'Rectangle', 'Rectangle', 'Diamond'])
        await lock.click()
        assert.equal(await lock.getAttribute('aria-pressed'), 'false')
        await pressed(page, 'Select')
        await page.locator('#id-canvas').click({position: {x: 320, y: 165}})
        assert.equal(await page.locator('.canvas-objects button').nth(2).getAttribute('aria-pressed'), 'true')
        assert.equal((await boardPanel(page)).layers[2].w, width)
    })
}

for (const {tool, end} of cartesian({
    tool: boxTools,
    end: [[480, 240], [280, 120]],
})) {
    test(`a zero-size click and a cancelled drag keep the tool and leave no undo step [${tool[1]}, end=${end}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        const [key, name] = tool
        await page.keyboard.press(key)
        await canvas.click({position: {x: 340, y: 170}})
        await pressed(page, name)
        assert.ok(await page.getByRole('button', {name: '4 px'}).isVisible())
        await page.locator('.canvas-objects button').waitFor({state: 'detached'})
        const box = await canvas.boundingBox()
        await page.mouse.move(box.x + 340, box.y + 170)
        await page.mouse.down()
        await page.mouse.move(box.x + end[0], box.y + end[1])
        await canvas.dispatchEvent('pointercancel', {pointerId: 1, isPrimary: true, pointerType: 'mouse'})
        await page.mouse.up()
        await pressed(page, name)
        await page.locator('.canvas-objects button').waitFor({state: 'detached'})
        assert.ok(await page.getByTitle('Undo', {exact: true}).isDisabled())
        await drag(page, [340, 170], end)
        assert.deepEqual(await selected(page), [name])
    })
}

for (const {stroke, erase} of cartesian({
    stroke: [[340, 440], [440, 340]],
    erase: [[170, 260], [260, 170]],
})) {
    test(`pen and eraser keep working across consecutive strokes without a tool lock [stroke x=${stroke}, erase y=${erase}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('p')
        for (const y of [170, 260]) {
            await drag(page, [stroke[0], y], [stroke[1], y])
        }

        await pressed(page, 'Pen')
        assert.deepEqual(await selected(page), [])
        await page.keyboard.press('e')
        const canvas = page.locator('#id-canvas')
        for (const y of erase) {
            await canvas.click({position: {x: 390, y}})
        }

        await pressed(page, 'Eraser')
        await page.locator('.canvas-objects button').waitFor({state: 'detached'})
    })
}

for (const {snap, deviation} of cartesian({
    snap: [
        {degrees: 15, centerY: 194, hitY: 182},
        {degrees: 30, centerY: 262, hitY: 236},
    ],
    deviation: [-18, 18],
})) {
    test(`holding Shift during an arrow drag snaps to the nearest fifteen degrees [${snap.degrees}°, deviation=${deviation}]`, async t => {
        const page = await editor(t)
        const canvas = page.locator('#id-canvas')
        await page.keyboard.press('5')
        const box = await canvas.boundingBox()
        await page.mouse.move(box.x + 330, box.y + 135)
        await page.mouse.down()
        await page.keyboard.down('Shift')
        await page.mouse.move(box.x + 550, box.y + snap.centerY + deviation)
        await page.mouse.up()
        await page.keyboard.up('Shift')
        await pressed(page, 'Select')
        await page.keyboard.press('Escape')
        await canvas.click({position: {x: 505, y: snap.hitY}})
        assert.deepEqual(await selected(page), ['Arrow'])
    })
}

for (const {width, commit} of cartesian({
    width: [100, 160],
    commit: ['Escape', 'Control+Enter'],
})) {
    test(`a locked text tool leaves no resize handles after editing a label [width=${width}, ${commit}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [320, 200], [320 + width, 300])
        await page.keyboard.press('q')
        await page.keyboard.press('t')
        await page.mouse.click(320 + width / 2, 250)
        await page.locator('#id-text').fill('First')
        await page.keyboard.press(commit)
        await pressed(page, 'Text')
        assert.deepEqual(await selected(page), [])
        await drag(page, [320 + width, 300], [610, 380])
        await page.locator('#id-text').fill('Second')
        await page.keyboard.press(commit)
        await page.keyboard.press('v')
        await page.mouse.click(350, 230)
        assert.deepEqual(await selected(page), ['First'])
        assert.equal((await boardPanel(page)).layers.at(-1).w, width)
    })
}

for (const {releaseX, marquee} of cartesian({
    releaseX: [480, 510],
    marquee: [[900, 440], [267, 140], [970, 440], [780, 711]],
})) {
    test(`a mouse release alone cannot pull a shape or a marquee back across its preview [shape x=${releaseX}, marquee=${marquee}]`, async t => {
        const page = await editor(t, null, {colorScheme: 'dark', deviceScaleFactor: 2})
        const send = await mouseInput(page)
        await page.keyboard.press('r')
        await send('mousePressed', 300, 150)
        await send('mouseMoved', 500, 460)
        await send('mouseReleased', releaseX, 325)
        const [box] = (await boardPanel(page)).layers
        assert.deepEqual([box.x, box.y, box.w, box.h], [300, 150, 200, 310])
        await page.keyboard.press('o')
        await drag(page, [630, 155], [840, 415])
        await page.keyboard.press('a')
        await drag(page, [400, 290], [638, 260])
        const all = ['Arrow', 'Ellipse', 'Rectangle']
        await page.keyboard.press('Escape')
        await send('mousePressed', 250, 115)
        await send('mouseMoved', 900, 510)
        assert.deepEqual(await selected(page), all)
        await send('mouseReleased', ...marquee)
        assert.deepEqual(await selected(page), all)

        await page.keyboard.press('Escape')
        await send('mousePressed', 250, 115)
        await send('mouseMoved', 900, 510)
        await send('mouseMoved', 900, 440)
        await send('mouseReleased', 900, 440)
        assert.deepEqual(await selected(page), ['Arrow', 'Ellipse'])
    })
}

for (const {tool, marquee} of cartesian({
    tool: boxTools,
    marquee: [[[250, 115], [600, 510]], [[600, 510], [250, 115]]],
})) {
    test(`a released mouse keeps the last preview when both up events are intercepted [${tool[1]}, from=${marquee[0]}]`, async t => {
        const page = await editor(t, () => {
            for (const type of ['pointerup', 'mouseup']) {
                window.addEventListener(type, event => event.stopImmediatePropagation(), true)
            }
        })

        const [key, name] = tool
        await page.keyboard.press(key)
        await drag(page, [300, 150], [500, 460])
        const layer = page.locator('.canvas-objects button[aria-pressed=true]')
        await layer.waitFor({state: 'attached'})
        await page.keyboard.press('Escape')
        await drag(page, ...marquee)
        await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
        assert.deepEqual(await selected(page), [name])
        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
    })
}

for (const {flat, shrink} of cartesian({
    flat: [[300, 400], [600, 150]],
    shrink: [[400, 250], [340, 220]],
})) {
    test(`a fast reverse drag uses a real move to shrink and accepts a release after a flat preview [flat=${flat}, shrink=${shrink}]`, async t => {
        const page = await editor(t)
        const send = await mouseInput(page)
        await page.keyboard.press('d')
        await send('mousePressed', 600, 400)
        await send('mouseMoved', ...flat)
        await send('mouseReleased', 350, 200)
        await page.keyboard.press('o')
        await send('mousePressed', 600, 400)
        await send('mouseMoved', 300, 150)
        await send('mouseMoved', ...shrink)
        await send('mouseReleased', 420, 270)
        const {layers} = await boardPanel(page)
        const [left, top] = shrink
        assert.deepEqual(layers.map(({x, y, w, h}) => [x, y, w, h]), [
            [left, top, 600 - left, 400 - top],
            [350, 200, 250, 200],
        ])
    })
}

for (const {key, flat} of cartesian({
    key: ['r', 'o', 'd'],
    flat: [[340, 200], [530, 200], [340, 355]],
})) {
    test(`a flat sample cannot replace the last visible box as the release reference [${key}, flat=${flat}]`, async t => {
        const page = await editor(t)
        const send = await mouseInput(page)
        await page.keyboard.press(key)
        await send('mousePressed', 340, 200)
        await send('mouseMoved', 530, 355)
        await send('mouseMoved', ...flat)
        await send('mouseReleased', 345, 205)
        const [box] = (await boardPanel(page)).layers
        assert.deepEqual([box.x, box.y, box.w, box.h], [340, 200, 190, 155])
        await page.keyboard.press('Delete')
    })
}

for (const {x, y} of cartesian({
    x: [350, 500],
    y: [300, 150],
})) {
    test(`pen release records the final vertex even when another pointer taps Hand mid-stroke [end=${x},${y}]`, async t => {
        const page = await editor(t, null, {hasTouch: true})
        await page.keyboard.press('p')
        const send = await mouseInput(page)
        await send('mousePressed', 300, 150)
        await send('mouseMoved', 500, 450)
        await page.getByTitle('Hand', {exact: true}).tap()
        await send('mouseReleased', x, y)
        const [stroke] = (await boardPanel(page)).layers
        assert.deepEqual(stroke.vertices.at(-1), [(x - 300) / 200, (y - 150) / 300])
    })
}

for (const {startY, releaseX, blockPointerUp} of cartesian({
    startY: [200, 300],
    releaseX: [1100, 1200],
    blockPointerUp: [true, false],
})) {
    test(`release over Properties before the first captured move finishes the correct gesture [start y=${startY}, release x=${releaseX}, blocked=${blockPointerUp}]`, async t => {
        const intercept = () => {
            window.addEventListener('pointerup', event => event.stopImmediatePropagation(), {capture: true, once: true})
        }

        const page = await editor(t, blockPointerUp ? intercept : null)
        const send = await mouseInput(page)
        await page.keyboard.press('r')
        await page.locator('#id-canvas').evaluate(canvas => {
            canvas.addEventListener('pointerdown', event => canvas.releasePointerCapture(event.pointerId), {once: true})
        })

        await send('mousePressed', 340, startY)
        await send('mouseReleased', releaseX, 250)
        assert.deepEqual(await selected(page), ['Rectangle'])
        await page.keyboard.press('p')
        await drag(page, [595, 455], [650, 490])
        const {layers} = await boardPanel(page)
        assert.deepEqual(layers.map(({x, y, w, h}) => [x, y, w, h]), [
            [595, 455, 55, 35],
            [340, Math.min(startY, 250), releaseX - 340, 50],
        ])
    })
}
