const {test} = require('node:test')
const assert = require('node:assert/strict')
const path = require('node:path')
const {cartesian} = require('../test-support/cartesian.cjs')
const {boardPanel, getBrowser, drag, zoomAction, editor} = require('../test-support/editor.cjs')

async function tabs(t, search = '') {
    const context = await getBrowser().newContext()
    const errors = []
    context.on('weberror', error => errors.push(error.error().message))
    t.after(async () => {
        await context.close()
        assert.deepEqual(errors, [])
    })

    context.setDefaultTimeout(5000)
    await context.route('**/*', route => {
        const url = new URL(route.request().url())
        if (url.origin !== 'https://editor.test') {
            return route.abort()
        }

        const file = url.pathname === '/' ? 'index.html' : url.pathname
        return route.fulfill({path: path.join(__dirname, '../dist', file)})
    })

    const pages = [await context.newPage(), await context.newPage()]
    for (const page of pages) {
        await page.goto('https://editor.test/' + search)
        await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    }

    return pages
}

async function draw(page, key) {
    await page.keyboard.press(key)
    await drag(page, [350, 180], [460, 260])
}

async function reload(page) {
    await page.reload()
    await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
    return page.locator('.canvas-objects button').allInnerTexts()
}

for (const {draft, zoom} of cartesian({
    draft: ['empty', 'saved'],
    zoom: [{before: 'Zoom in', after: 'Zoom out'}, {before: 'Zoom out', after: 'Zoom in'}],
})) {
    test(`${draft} draft retains edits when another tab uses ${zoom.before} then ${zoom.after}`, async t => {
        const [active, other] = await tabs(t)
        const initial = []
        if (draft === 'saved') {
            await draw(active, 'd')
            initial.push('Diamond')
            assert.deepEqual(await reload(active), initial)
            assert.deepEqual(await reload(other), initial)
        }

        await zoomAction(other, zoom.before)
        await draw(active, 'r')
        await zoomAction(other, zoom.after)
        assert.deepEqual(await reload(active), ['Rectangle', ...initial])
        assert.equal(await other.getByRole('alert').count(), 0)
        assert.deepEqual(await reload(other), ['Rectangle', ...initial])
        await draw(other, 'o')
        await other.keyboard.press('Control+z')
        await other.keyboard.press('Control+y')
        assert.deepEqual(await reload(other), ['Ellipse', 'Rectangle', ...initial])
    })
}

for (const {first, second} of cartesian({
    first: [{key: 'r', name: 'Rectangle'}, {key: 'o', name: 'Ellipse'}],
    second: [{key: 'd', name: 'Diamond'}, {key: 'l', name: 'Line'}],
})) {
    test(`conflicting edits warn once, keep local undo and Save board, and leave the stored draft intact [${first.name}, ${second.name}]`, async t => {
        const [active, other] = await tabs(t)
        await draw(active, first.key)
        await other.clock.install()
        await draw(other, second.key)
        await other.getByRole('alert').filter({hasText: 'Save board'}).waitFor()
        await other.keyboard.press('Control+z')
        assert.equal(await other.locator('.canvas-objects button').count(), 0)
        await other.keyboard.press('Control+y')
        assert.equal(await other.getByRole('alert').count(), 1)
        await other.clock.fastForward(15000)
        const save = other.getByRole('alert').getByRole('button', {name: 'Save board'})
        assert.ok(await save.isVisible())
        const [board] = await Promise.all([other.waitForEvent('download'), save.click()])
        const fresh = await editor(t)
        await fresh.locator('#board-upload').setInputFiles(await board.path())
        await fresh.locator('.canvas-objects button').waitFor()
        assert.deepEqual(await fresh.locator('.canvas-objects button').allInnerTexts(), [second.name])
        assert.deepEqual(await reload(other), [first.name])
    })

    test(`draft saving and grouping also work when randomUUID is unavailable [${first.name}, ${second.name}]`, async t => {
        const page = await editor(t, () => Object.defineProperty(crypto, 'randomUUID', {value: undefined}))
        await draw(page, first.key)
        await draw(page, second.key)
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        await page.keyboard.press('Control+d')
        assert.deepEqual(await reload(page), [second.name, first.name, second.name, first.name])
        assert.equal((await boardPanel(page)).layers.filter(layer => layer.groupIds.length).length, 4)
    })
}

for (const {shape, keepImage} of cartesian({
    shape: [{key: 'r', name: 'Rectangle'}, {key: 'd', name: 'Diamond'}],
    keepImage: [true, false],
})) {
    test(`an unreadable draft image leaves recoverable layers and the original intact [${shape.name}, keep image=${keepImage}]`, async t => {
        const page = await editor(t, () => {
            if (sessionStorage.failOnce) {
                delete sessionStorage.failOnce
                const decode = HTMLImageElement.prototype.decode
                HTMLImageElement.prototype.decode = function () {
                    HTMLImageElement.prototype.decode = decode
                    return Promise.reject(new Error('Missing image'))
                }
            }
        })

        await draw(page, shape.key)
        const upload = page.locator('#layer-upload')
        const rows = page.locator('.canvas-objects button')
        if (keepImage) {
            await upload.setInputFiles('test/fixtures/tile.png')
            await rows.nth(1).waitFor()
        }

        await upload.setInputFiles('test/fixtures/tile.png')
        await rows.nth(keepImage ? 2 : 1).waitFor()
        await page.keyboard.press('Control+a')
        await page.keyboard.press('Control+g')
        const original = await rows.allInnerTexts()
        await page.evaluate(() => {
            sessionStorage.failOnce = 'yes'
        })

        assert.deepEqual(await reload(page), original.slice(1))
        assert.match(await page.getByRole('alert').innerText(), /image/i)
        const copy = await boardPanel(page)
        assert.equal(copy.layers.length, original.length - 1)
        assert.equal(copy.layers.at(-1).groupIds.length, keepImage ? 1 : 0)
        await draw(page, 'o')
        assert.deepEqual(await reload(page), original)
        assert.equal(await page.getByRole('alert').count(), 0)
    })
}

for (const {source, exit} of cartesian({
    source: ['', '?demo=release'],
    exit: ['discard', 'undo'],
})) {
    test(`a paused draft offers a copy before leaving for another board [${source || 'primary'}, ${exit}]`, async t => {
        const [active, other] = await tabs(t, source)
        await draw(active, 'r')
        await draw(other, 'o')
        await other.getByRole('alert').filter({hasText: 'Another tab'}).waitFor()
        const menu = other.getByRole('button', {name: 'Main menu'})
        const openMenu = async () => {
            await menu.click()
            if (!source) {
                await other.getByRole('link', {name: 'Examples', exact: true}).click()
            }
        }

        await openMenu()
        const target = other.getByRole('link', {name: source ? 'My board' : 'Release flow', exact: true})
        await target.click()
        const confirm = other.getByRole('dialog', {name: 'Leave board?'})
        const [download] = await Promise.all([
            other.waitForEvent('download'),
            confirm.getByRole('button', {name: 'Save a copy'}).click(),
        ])

        const fresh = await editor(t)
        await fresh.locator('#board-upload').setInputFiles(await download.path())
        await fresh.locator('.canvas-objects button').filter({hasText: 'Ellipse'}).first().waitFor()
        if (exit === 'discard') {
            await confirm.getByRole('button', {name: 'Leave board'}).click()
        } else {
            await confirm.getByRole('button', {name: 'Cancel'}).click()
            assert.equal(other.url(), 'https://editor.test/' + source)
            if (!source) {
                await other.keyboard.press('Escape')
            }

            await other.keyboard.press('Control+z')
            await openMenu()
            await target.click()
        }

        await other.waitForURL(source ? 'https://editor.test/?' : 'https://editor.test/?demo=release')
    })
}

async function holdDraftWrites(page) {
    await page.evaluate(() => new Promise((resolve, reject) => {
        const request = indexedDB.open('inktack')
        request.onerror = () => reject(request.error)
        request.onsuccess = () => {
            const db = request.result
            const transaction = db.transaction('workspace', 'readwrite')
            const store = transaction.objectStore('workspace')
            transaction.oncomplete = () => db.close()
            window.holdWrites = true
            function read() {
                if (window.holdWrites) {
                    store.get('unused').onsuccess = read
                }

                resolve()
            }

            store.get('unused').onsuccess = read
        }
    }))
}

for (const {conflict, exit} of cartesian({
    conflict: [true, false],
    exit: ['reload', 'example'],
})) {
    test(`queued draft edits survive a cancelled reload or wait for the write before navigation [conflict=${conflict}, ${exit}]`, async t => {
        const [active, other] = await tabs(t)
        if (conflict) {
            await draw(active, 'r')
        }

        await holdDraftWrites(active)
        await draw(other, 'd')
        const warnings = []
        other.on('dialog', async dialog => {
            warnings.push(dialog.type())
            await dialog.dismiss()
        })

        if (exit === 'reload') {
            const warning = other.waitForEvent('dialog')
            await other.evaluate(() => location.reload())
            await warning
            assert.deepEqual(warnings, ['beforeunload'])
            assert.deepEqual(await other.locator('.canvas-objects button').allInnerTexts(), ['Diamond'])
        } else {
            await other.getByRole('button', {name: 'Main menu'}).click()
            await other.getByRole('link', {name: 'Examples', exact: true}).click()
            await other.getByRole('link', {name: 'Release flow', exact: true}).click()
            assert.equal(other.url(), 'https://editor.test/')
            assert.equal(await other.getByRole('dialog', {name: 'Leave board?'}).count(), 0)
        }

        await active.evaluate(() => {
            window.holdWrites = false
        })

        if (conflict) {
            await other.getByRole('alert').filter({hasText: 'Another tab'}).waitFor()
            if (exit === 'example') {
                const confirm = other.getByRole('dialog', {name: 'Leave board?'})
                await confirm.getByRole('button', {name: 'Save a copy'}).waitFor()
                await confirm.getByRole('button', {name: 'Leave board'}).click()
            } else {
                await other.keyboard.press('Control+z')
            }
        }

        if (exit === 'example') {
            await other.waitForURL('https://editor.test/?demo=release')
            assert.deepEqual(warnings, [])
        } else {
            await other.waitForFunction(() => window.dispatchEvent(new Event('beforeunload', {cancelable: true})))
            assert.deepEqual(await reload(other), [conflict ? 'Rectangle' : 'Diamond'])
            assert.deepEqual(warnings, ['beforeunload'])
        }

        assert.deepEqual(await reload(active), [conflict ? 'Rectangle' : 'Diamond'])
    })
}

for (const {source, key} of cartesian({
    source: ['', '?demo=release'],
    key: ['d', 'o'],
})) {
    test(`slow storage lets the user cancel leaving and finish the pending draft [${source || 'primary'}, ${key}]`, async t => {
        const [active, other] = await tabs(t, source)
        await holdDraftWrites(active)
        await draw(other, key)
        const objects = other.locator('.canvas-objects button')
        const expected = await objects.allInnerTexts()
        await other.getByRole('button', {name: 'Main menu'}).click()
        if (!source) {
            await other.getByRole('link', {name: 'Examples', exact: true}).click()
        }

        const target = source ? 'My board' : 'Release flow'
        await other.getByRole('link', {name: target, exact: true}).click()
        const dialog = other.getByRole('dialog', {name: 'Leave board?'})
        await dialog.getByText(/Saving is taking longer/).waitFor()
        await dialog.getByRole('button', {name: 'Save a copy'}).waitFor()
        await other.keyboard.press('Escape')
        await dialog.waitFor({state: 'detached'})
        await active.evaluate(() => {
            window.holdWrites = false
        })

        await other.waitForFunction(() => window.dispatchEvent(new Event('beforeunload', {cancelable: true})))
        assert.equal(other.url(), 'https://editor.test/' + source)
        assert.deepEqual(await reload(other), expected)
    })
}

for (const {source, text} of cartesian({
    source: ['', '?demo=release'],
    text: ['Draft', '待确认'],
})) {
    test(`an immediate reload protects text while storage is blocked [${source || 'primary'}, ${text}]`, async t => {
        const [active, other] = await tabs(t, source)
        await holdDraftWrites(active)
        await other.keyboard.press('t')
        await other.locator('#id-canvas').click({position: {x: 455, y: 385}})
        const input = other.locator('#id-text')
        await input.fill(text)
        const warning = other.waitForEvent('dialog')
        const reloadAttempt = other.evaluate(() => location.reload())
        const dialog = await warning
        await dialog.dismiss()
        await reloadAttempt
        assert.equal(dialog.type(), 'beforeunload')
        assert.equal(await input.textContent(), text)
        await active.evaluate(() => {
            window.holdWrites = false
        })

        await other.waitForFunction(() => window.dispatchEvent(new Event('beforeunload', {cancelable: true})))
        assert.ok((await reload(other)).includes(text))
    })
}
