const assert = require('node:assert/strict')
const {getBrowser} = require('./editor.cjs')

async function openRuntime(t, body = '<canvas width="240" height="140"></canvas><button>Stop</button><output></output>') {
    const page = await getBrowser().newPage()
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    t.after(async () => {
        await page.close()
        assert.deepEqual(errors, [])
    })

    await page.route('https://runtime.test/**', route => {
        const name = new URL(route.request().url()).pathname.slice(1)
        if (!name) {
            return route.fulfill({contentType: 'text/html', body})
        }

        if (!/^[a-z_-]+\.js$/.test(name)) {
            return route.abort()
        }

        return route.fulfill({contentType: 'text/javascript', path: 'packages/gen-optimizer/' + name})
    })

    await page.goto('https://runtime.test/')
    return page
}

module.exports = {openRuntime}
