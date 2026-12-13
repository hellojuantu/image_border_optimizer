// Usage: node test-support/canvas_benchmark.cjs /path/to/before/dist /path/to/after/dist
// Compare production builds. PROFILE=1 samples Chrome separately from reported runs.
const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const path = require('node:path')
const {chromium} = require('playwright-core')

function imageBoard(count) {
    const image = readFileSync(path.join(__dirname, '../test/fixtures/tile.png'))
    const source = {name: 'tile.png', file: {id: 0, size: image.length, type: 'image/png'}}
    const side = Math.sqrt(count)
    const layers = Array.from({length: count}, (_, i) => ({
        type: 'image', source, groupIds: [], w: 320, h: 180, border: 4, color: '#057b83',
        x: i % side * 480, y: Math.floor(i / side) * 320, rounded: true, angle: (i % 7 - 3) / 32,
    }))

    const frame = {imageOffset: 0, borderLength: 0, borderColor: '#000000', shadowOffset: 0,
        shadowColorAlpha: 0, shadowColor: '#000000', shadowBlur: 0}

    const panel = {source: {name: 'Sheet'}, frame, width: 1000, height: 800, paper: {color: '#ffffff', grid: false}, layers}
    const header = Buffer.from(JSON.stringify({format: 'image-border-optimizer', version: 2, panels: [panel], index: 0}))
    const size = Buffer.alloc(4)
    size.writeUInt32BE(header.length)
    return {name: 'Sheet.board', mimeType: 'application/octet-stream', buffer: Buffer.concat([size, header, image])}
}

async function setup(browser, dist, {pen, images}, errors) {
    const page = await browser.newPage({viewport: {width: 1280, height: 720}})
    page.on('pageerror', error => errors.push(error.message))
    await page.route('**/*', route => {
        const {origin, pathname} = new URL(route.request().url())
        return origin === 'https://bench.test'
            ? route.fulfill({path: path.join(dist, pathname === '/' ? 'index.html' : pathname)}) : route.abort()
    })

    await page.goto('https://bench.test/')
    await page.locator('#app[aria-busy=false], #id-loading-area.hide').waitFor({state: 'attached'})
    if (images) {
        await page.locator('#board-upload').setInputFiles(imageBoard(images))
        await page.locator('.layer-label').nth(images - 1).waitFor({state: 'attached'})
        await page.keyboard.press('Shift+0')
        assert.equal(await page.locator('[data-zoom-menu]').innerText(), '100%')
    } else {
        await page.keyboard.press('p')
    }

    await page.mouse.move(500, 350)
    await page.mouse.down({button: pen ? 'left' : 'middle'})
    await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve()))))
    return page
}

// Replay a captured gesture one move per frame, without waiting for vsync.
// The readback forces the browser to process drawing even on intermediate frames.
async function replay({pen, frames}) {
    const canvas = document.querySelector('#id-canvas')
    const target = pen ? canvas : document.querySelector('#id-canvas-area')
    const context = canvas.getContext('2d')
    const raf = window.requestAnimationFrame
    let callback
    window.requestAnimationFrame = fn => {
        if (callback) {
            throw new Error('Unexpected concurrent animation')
        }

        callback = fn
        return 1
    }

    const move = i => {
        const x = pen ? 630 + 240 * Math.sin(i / 113) : 500 + 4 * (i % 79)
        const y = pen ? 350 + 170 * Math.sin(i / 47) : 350 + 2 * (i % 61)
        target.dispatchEvent(new PointerEvent('pointermove', {
            pointerId: 1, pointerType: 'mouse', isPrimary: true, bubbles: true, clientX: x, clientY: y, buttons: pen ? 1 : 4,
        }))
    }

    const flush = () => {
        const fn = callback
        callback = null
        fn(performance.now())
    }

    if (pen && !window.moves) {
        for (let i = 0; i < pen; ++i) {
            move(i)
        }

        flush()
    }

    let checksum = 0, submitted = 0
    const offset = window.moves ?? (pen || 0)
    const start = performance.now()
    for (let i = 0; i < frames; ++i) {
        const at = performance.now()
        move(offset + i)
        flush()
        submitted += performance.now() - at
        checksum += context.getImageData(500, 350, 1, 1).data[3]
    }

    const ms = (performance.now() - start) / frames
    window.moves = offset + frames
    window.requestAnimationFrame = raf
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    if (!pixels.some(value => value)) {
        throw new Error('Blank canvas')
    }

    const digest = await crypto.subtle.digest('SHA-256', pixels)
    return {ms, submitted: submitted / frames, checksum, hash: Array.from(new Uint8Array(digest)).join('.')}
}

async function compare(browser, dirs, workload) {
    const errors = []
    const pages = []
    for (const dir of dirs) {
        pages.push(await setup(browser, dir, workload, errors))
    }

    const times = [[], []], commands = [[], []]
    const hashes = new Set()
    for (let run = 0; run <= (process.env.PROFILE ? 1 : 7); ++run) {
        const results = []
        for (const i of run % 2 ? [1, 0] : [0, 1]) {
            const page = pages[i]
            const profile = run && process.env.PROFILE && await page.context().newCDPSession(page)
            if (profile) {
                await profile.send('Profiler.enable')
                await profile.send('Profiler.start')
            }

            const {ms, submitted, ...result} = await page.evaluate(replay, {...workload, frames: run ? 60 : 10})
            if (profile) {
                const {profile: {nodes}} = await profile.send('Profiler.stop')
                console.log(nodes.sort((a, b) => b.hitCount - a.hitCount).slice(0, 8)
                    .map(({callFrame, hitCount}) => [callFrame.functionName, hitCount]))
            }

            results[i] = result
            if (run) {
                times[i].push(ms)
                commands[i].push(submitted)
            }
        }

        assert.deepEqual(errors, [])
        assert.deepEqual(results[0], results[1])
        assert.ok(!hashes.has(results[0].hash), 'Frame did not change')
        hashes.add(results[0].hash)
    }

    await Promise.all(pages.map(page => page.close()))
    console.log(workload, hashes.size, 'matched end-of-batch frame pairs, 0 errors')
    for (const [name, samples] of Object.entries({commands, times})) {
        for (const values of samples) {
            const sorted = values.toSorted((a, b) => a - b)
            console.log(name, 'ms/frame', sorted.map(n => n.toFixed(4)).join(' '), 'median', sorted[Math.floor(sorted.length / 2)])
        }
    }
}

async function main() {
    const dirs = process.argv.slice(2)
    assert.equal(dirs.length, 2)
    const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || 'chrome'})
    try {
        console.log(browser.version())
        for (const workload of [{images: 4096}, {images: 1024}, {images: 16}, {pen: 4096}, {pen: 64}]) {
            await compare(browser, dirs, workload)
        }
    } finally {
        await browser.close()
    }
}

main().catch(error => {
    console.error(error)
    process.exitCode = 1
})
