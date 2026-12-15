const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, editor, drag, mouseInput} = require('../test-support/editor.cjs')

const pressed = async (page, tool) => {
    const button = page.locator('.tools').getByRole('button', {name: tool, exact: true})
    assert.equal(await button.getAttribute('aria-pressed'), 'true')
}

const selected = page => page.locator('.canvas-objects button[aria-pressed=true]').allInnerTexts()

test('fast toolbar drags use the release point even when Chrome skips the last move', async t => {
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

    for (const name of ['Rectangle', 'Diamond', 'Ellipse', 'Arrow', 'Line', 'Pen']) {
        await page.locator('.tools').getByRole('button', {name, exact: true}).click()
        await send('mousePressed', 340, 200)
        const moveY = name === 'Ellipse' ? 200 : 295
        const moves = name === 'Rectangle' ? [] : [[450, moveY]]
        for (const [x, y] of moves) {
            await send('mouseMoved', x, y)
        }

        await send('mouseReleased', 530, 355)
        assert.deepEqual(await page.evaluate(() => window.moves.splice(0)), moves)
        await pressed(page, name === 'Pen' ? 'Pen' : 'Select')
        assert.deepEqual(await selected(page), name === 'Pen' ? [] : [name])
        const {layers} = await boardPanel(page)
        assert.equal(layers.length, 1)
        const layer = layers[0]
        if (name === 'Arrow' || name === 'Line') {
            assert.deepEqual([layer.fromX, layer.fromY, layer.toX, layer.toY], [340, 200, 530, 355])
        } else {
            assert.deepEqual([layer.x, layer.y, layer.w, layer.h], [340, 200, 190, 155])
        }

        await page.keyboard.press('Control+z')
        assert.equal(await page.locator('.canvas-objects button').count(), 0)
        assert.ok(await page.getByTitle('Undo', {exact: true}).isDisabled())
    }
})

test('a visible preview survives a blocked pointerup when Chrome still delivers mouseup', async t => {
    const page = await editor(t, () => {
        window.addEventListener('pointerup', event => event.stopImmediatePropagation(), true)
    })

    await page.keyboard.press('r')
    await page.mouse.move(340, 200)
    await page.mouse.down()
    await page.mouse.move(530, 355)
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
    assert.equal((await boardPanel(page)).layers[0].w, 190)
})

test('capture loss on release over Properties preserves canvas coordinates', async t => {
    const page = await editor(t, () => {
        window.addEventListener('pointerup', event => {
            window.overProperties = !!event.target.closest('.attr-container')
        }, true)
    })

    const send = await mouseInput(page)
    await page.keyboard.press('r')
    await send('mousePressed', 340, 200)
    await send('mouseMoved', 530, 355)
    await page.locator('#id-canvas').evaluate(canvas => canvas.releasePointerCapture(1))
    await send('mouseReleased', 1100, 250)
    assert.equal(await page.evaluate(() => window.overProperties), true)
    assert.deepEqual(await selected(page), ['Rectangle'])
    const [rect] = (await boardPanel(page)).layers
    assert.deepEqual([rect.x, rect.y, rect.w, rect.h], [340, 200, 760, 50])
})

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

test('a wider release cannot collapse a rectangle preview to one pixel high', async t => {
    const page = await editor(t)
    const send = await mouseInput(page)
    await page.keyboard.press('r')
    await send('mousePressed', 300, 150)
    await send('mouseMoved', 800, 250)
    await send('mouseReleased', 850, 151)
    const [box] = (await boardPanel(page)).layers
    assert.deepEqual([box.x, box.y, box.w, box.h], [300, 150, 500, 100])
})

test('a fast release can expand a shallow preview across the starting horizontal', async t => {
    const page = await editor(t)
    const send = await mouseInput(page)
    await page.keyboard.press('r')
    await send('mousePressed', 300, 250)
    await send('mouseMoved', 310, 251)
    await send('mouseReleased', 750, 160)
    const [box] = (await boardPanel(page)).layers
    assert.deepEqual([box.x, box.y, box.w, box.h], [300, 160, 450, 90])
})

test('a Shift square can change its longer axis on release without flipping across the origin', async t => {
    const page = await editor(t)
    const shift = 8
    const send = await mouseInput(page, shift)
    await page.keyboard.press('r')
    await send('mousePressed', 350, 200)
    await send('mouseMoved', 550, 200)
    await send('mouseReleased', 540, 500)
    await page.keyboard.press('r')
    await send('mousePressed', 600, 350)
    await send('mouseMoved', 700, 450)
    await send('mouseReleased', 480, 230)
    const {layers} = await boardPanel(page)
    assert.deepEqual(layers.map(({x, y, w, h}) => [x, y, w, h]), [[600, 350, 100, 100], [350, 200, 300, 300]])
})

test('releasing Shift without moving keeps the previewed line angle', async t => {
    const page = await editor(t)
    await page.keyboard.press('l')
    await page.mouse.move(340, 200)
    await page.mouse.down()
    await page.keyboard.down('Shift')
    await page.mouse.move(530, 220)
    await page.keyboard.up('Shift')
    await page.mouse.up()
    const [line] = (await boardPanel(page)).layers
    assert.deepEqual([line.toX, line.toY], [530, 200])
})

test('one drag selects each new shape for immediate repositioning', async t => {
    const page = await editor(t)
    const tools = {r: 'Rectangle', d: 'Diamond', o: 'Ellipse', a: 'Arrow', l: 'Line'}
    for (const [key, name] of Object.entries(tools)) {
        await page.keyboard.press(key)
        await pressed(page, name)
        await drag(page, [340, 170], [480, 250])
        await pressed(page, 'Select')
        assert.deepEqual(await selected(page), [name])
        await drag(page, [410, 210], [440, 255])
        const layer = (await boardPanel(page)).layers[0]
        if (name === 'Arrow' || name === 'Line') {
            assert.deepEqual([layer.fromX, layer.fromY, layer.toX, layer.toY], [370, 215, 510, 295])
        } else {
            assert.deepEqual([layer.x, layer.y, layer.w, layer.h], [370, 215, 140, 80])
        }

        assert.deepEqual(await selected(page), [name])
        await page.keyboard.press('Delete')
        await page.locator('.canvas-objects button').waitFor({state: 'detached'})
    }
})

test('locked tools create repeated shapes without selecting or resizing the previous one', async t => {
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
    await drag(page, [320, 140], [420, 200])
    await drag(page, [420, 200], [530, 280])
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
    assert.equal((await boardPanel(page)).layers[2].w, 100)
})

test('a zero-size click and a cancelled drag keep the tool and leave no undo step', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    await page.keyboard.press('r')
    await canvas.click({position: {x: 340, y: 170}})
    await pressed(page, 'Rectangle')
    assert.ok(await page.getByRole('button', {name: '4 px'}).isVisible())
    await page.locator('.canvas-objects button').waitFor({state: 'detached'})
    const box = await canvas.boundingBox()
    await page.mouse.move(box.x + 340, box.y + 170)
    await page.mouse.down()
    await page.mouse.move(box.x + 480, box.y + 240)
    await canvas.dispatchEvent('pointercancel', {pointerId: 1, isPrimary: true, pointerType: 'mouse'})
    await page.mouse.up()
    await pressed(page, 'Rectangle')
    await page.locator('.canvas-objects button').waitFor({state: 'detached'})
    assert.ok(await page.getByTitle('Undo', {exact: true}).isDisabled())
    await drag(page, [340, 170], [480, 240])
    assert.deepEqual(await selected(page), ['Rectangle'])
})

test('pen and eraser keep working across consecutive strokes without a tool lock', async t => {
    const page = await editor(t)
    await page.keyboard.press('p')
    await drag(page, [340, 170], [440, 170])
    await drag(page, [340, 260], [440, 260])
    await pressed(page, 'Pen')
    assert.deepEqual(await selected(page), [])
    await page.keyboard.press('e')
    const canvas = page.locator('#id-canvas')
    await canvas.click({position: {x: 390, y: 170}})
    await canvas.click({position: {x: 390, y: 260}})
    await pressed(page, 'Eraser')
    await page.locator('.canvas-objects button').waitFor({state: 'detached'})
})

test('holding Shift during an arrow drag snaps to the nearest fifteen degrees', async t => {
    const page = await editor(t)
    const canvas = page.locator('#id-canvas')
    await page.keyboard.press('5')
    const box = await canvas.boundingBox()
    await page.mouse.move(box.x + 330, box.y + 135)
    await page.mouse.down()
    await page.keyboard.down('Shift')
    await page.mouse.move(box.x + 550, box.y + 176)
    await page.mouse.up()
    await page.keyboard.up('Shift')
    await pressed(page, 'Select')
    await page.keyboard.press('Escape')
    await canvas.click({position: {x: 505, y: 182}})
    assert.deepEqual(await selected(page), ['Arrow'])
})

test('a locked text tool leaves no resize handles after editing a label', async t => {
    const page = await editor(t)
    await page.keyboard.press('r')
    await drag(page, [320, 200], [420, 300])
    await page.keyboard.press('q')
    await page.keyboard.press('t')
    await page.mouse.click(370, 250)
    await page.locator('#id-text').fill('First')
    await page.keyboard.press('Escape')
    await pressed(page, 'Text')
    assert.deepEqual(await selected(page), [])
    await drag(page, [420, 300], [610, 380])
    await page.locator('#id-text').fill('Second')
    await page.keyboard.press('Escape')
    await page.keyboard.press('v')
    await page.mouse.click(350, 230)
    assert.deepEqual(await selected(page), ['First'])
    assert.equal((await boardPanel(page)).layers.at(-1).w, 100)
})

test('a mouse release alone cannot pull a shape or a marquee back across its preview', async t => {
    const page = await editor(t, null, {colorScheme: 'dark', deviceScaleFactor: 2})
    const send = await mouseInput(page)
    await page.keyboard.press('r')
    await send('mousePressed', 300, 150)
    await send('mouseMoved', 500, 460)
    await send('mouseReleased', 480, 325)
    const [box] = (await boardPanel(page)).layers
    assert.deepEqual([box.x, box.y, box.w, box.h], [300, 150, 200, 310])
    await page.keyboard.press('o')
    await drag(page, [630, 155], [840, 415])
    await page.keyboard.press('a')
    await drag(page, [400, 290], [638, 260])
    const all = ['Arrow', 'Ellipse', 'Rectangle']
    for (const [x, y] of [[900, 440], [267, 140], [970, 440], [780, 711]]) {
        await page.keyboard.press('Escape')
        await send('mousePressed', 250, 115)
        await send('mouseMoved', 900, 510)
        assert.deepEqual(await selected(page), all)
        await send('mouseReleased', x, y)
        assert.deepEqual(await selected(page), all)
    }

    await page.keyboard.press('Escape')
    await send('mousePressed', 250, 115)
    await send('mouseMoved', 900, 510)
    await send('mouseMoved', 900, 440)
    await send('mouseReleased', 900, 440)
    assert.deepEqual(await selected(page), ['Arrow', 'Ellipse'])
})

test('a released mouse keeps the last preview when both up events are intercepted', async t => {
    const page = await editor(t, () => {
        for (const type of ['pointerup', 'mouseup']) {
            window.addEventListener(type, event => event.stopImmediatePropagation(), true)
        }
    })

    await page.keyboard.press('r')
    await drag(page, [300, 150], [500, 460])
    const layer = page.locator('.canvas-objects button[aria-pressed=true]')
    await layer.waitFor({state: 'attached'})
    await page.keyboard.press('Escape')
    await drag(page, [250, 115], [600, 510])
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
    assert.deepEqual(await selected(page), ['Rectangle'])
    await page.keyboard.press('Control+z')
    assert.equal(await page.locator('.canvas-objects button').count(), 0)
})

test('a fast reverse drag uses a real move to shrink and accepts a release after a flat preview', async t => {
    const page = await editor(t)
    const send = await mouseInput(page)
    await page.keyboard.press('d')
    await send('mousePressed', 600, 400)
    await send('mouseMoved', 300, 400)
    await send('mouseReleased', 350, 200)
    await page.keyboard.press('o')
    await send('mousePressed', 600, 400)
    await send('mouseMoved', 300, 150)
    await send('mouseMoved', 400, 250)
    await send('mouseReleased', 420, 270)
    const {layers} = await boardPanel(page)
    assert.deepEqual(layers.map(({x, y, w, h}) => [x, y, w, h]), [[400, 250, 200, 150], [350, 200, 250, 200]])
})

test('a flat sample cannot replace the last visible box as the release reference', async t => {
    const page = await editor(t)
    const send = await mouseInput(page)
    for (const key of ['r', 'o', 'd']) {
        await page.keyboard.press(key)
        await send('mousePressed', 340, 200)
        await send('mouseMoved', 530, 355)
        await send('mouseMoved', 340, 200)
        await send('mouseReleased', 345, 205)
        const [box] = (await boardPanel(page)).layers
        assert.deepEqual([box.x, box.y, box.w, box.h], [340, 200, 190, 155])
        await page.keyboard.press('Delete')
    }
})

test('pen release records the final vertex even when another pointer taps Hand mid-stroke', async t => {
    const page = await editor(t, null, {hasTouch: true})
    await page.keyboard.press('p')
    const send = await mouseInput(page)
    await send('mousePressed', 300, 150)
    await send('mouseMoved', 500, 450)
    await page.getByTitle('Hand', {exact: true}).tap()
    await send('mouseReleased', 350, 300)
    const [stroke] = (await boardPanel(page)).layers
    assert.deepEqual(stroke.vertices.at(-1), [0.25, 0.5])
})

test('release over Properties before the first captured move finishes the correct gesture', async t => {
    const page = await editor(t)
    const send = await mouseInput(page)
    await page.keyboard.press('r')
    await page.locator('#id-canvas').evaluate(canvas => {
        canvas.addEventListener('pointerdown', event => canvas.releasePointerCapture(event.pointerId), {once: true})
    })

    await send('mousePressed', 340, 200)
    await send('mouseReleased', 1100, 250)
    assert.deepEqual(await selected(page), ['Rectangle'])
    await page.keyboard.press('p')
    await drag(page, [595, 455], [650, 490])
    const {layers} = await boardPanel(page)
    assert.deepEqual(layers.map(({x, y, w, h}) => [x, y, w, h]), [[595, 455, 55, 35], [340, 200, 760, 50]])
})
