const assert = require('node:assert/strict')
const {readFileSync} = require('node:fs')
const {join} = require('node:path')
const {gzipSync} = require('node:zlib')
const {chromium} = require('playwright-core')

async function measure(browser, directory) {
    const page = await browser.newPage()
    const errors = []
    const scripts = []
    page.on('pageerror', error => errors.push(error.message))
    page.on('requestfailed', request => errors.push(request.url()))
    await page.route('**/*', route => {
        const {hostname, pathname} = new URL(route.request().url())
        const runtime = hostname === 'runtime.test'
        if (runtime && pathname === '/') {
            return route.fulfill({contentType: 'text/html', body: '<main></main>'})
        }

        const file = join(directory, runtime ? 'packages/gen-optimizer' : 'dist', pathname === '/' ? 'index.html' : pathname)
        if (!runtime && file.endsWith('.js')) {
            scripts.push(file)
        }

        return route.fulfill({path: file})
    })

    await page.addInitScript(() => {
        const observer = new MutationObserver(() => {
            if (document.querySelector('#app[aria-busy=false], #id-loading-area.hide') && document.querySelector('.welcome')) {
                window.readyTime = performance.now()
                observer.disconnect()
            }
        })

        observer.observe(document, {childList: true, attributes: true, subtree: true})
    })

    await page.goto('https://editor.test/')
    await page.waitForFunction(() => window.readyTime > 0, null, {timeout: 5000})
    const ready = await page.evaluate(() => window.readyTime)
    await page.getByRole('button', {name: 'Main menu'}).click({timeout: 3000})
    assert.ok(await page.locator('#file-menu').isVisible())
    await page.goto('https://runtime.test/')
    const updates = await page.evaluate(async () => {
        const {h, createRoot} = await import('/index.js')
        const host = document.querySelector('main')
        const root = createRoot(host)
        const list = () => h('ol', null, Array.from({length: 250}, (_, i) =>
            h('li', {key: i}, h('button', {title: String(i)}, 'Layer ', i))))

        const rows = list()
        const measure = (rebuild, count) => {
            const update = i => root.render(h('div', null, h('output', null, i), rebuild ? list() : rows))
            for (let i = 0; i < 12; i++) {
                update(i)
            }

            const last = host.querySelector('li:last-child')
            const start = performance.now()
            for (let i = 1; i <= count; i++) {
                update(i)
            }

            const elapsed = performance.now() - start
            if (host.querySelector('output').textContent !== String(count) || host.querySelectorAll('li').length !== 250
                || host.querySelector('li:last-child') !== last || last.textContent !== 'Layer 249') {
                throw new Error('Invalid render')
            }

            return elapsed / count
        }

        const reused = measure(false, 2500)
        const rebuilt = measure(true, 200)
        root.unmount()
        return {reused, rebuilt}
    })

    await page.close()
    assert.deepEqual(errors, [])
    const bytes = scripts.reduce((sum, path) => sum + gzipSync(readFileSync(path)).length, 0)
    return {ready, bytes, ...updates}
}

async function run() {
    const browser = await chromium.launch({channel: process.env.BROWSER_CHANNEL || 'chrome'})
    const paths = process.argv.slice(2)
    if (!paths.length) {
        paths.push('.')
    }

    try {
        console.log(JSON.stringify({chrome: browser.version(), paths}))
        for (let i = 0; i < 10; i++) {
            for (const path of i % 2 ? [...paths].reverse() : paths) {
                const result = await measure(browser, path)
                if (i) {
                    console.log(JSON.stringify({path, ...result}))
                }
            }
        }
    } finally {
        await browser.close()
    }
}

run().catch(error => {
    console.error(error)
    process.exitCode = 1
})
