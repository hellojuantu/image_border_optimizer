const {test} = require('node:test')
const assert = require('node:assert/strict')
const {getBrowser} = require('../test-support/editor.cjs')

test('a standalone canvas handles pointer and keyboard input, then releases the scene', async t => {
    const page = await getBrowser().newPage()
    t.after(() => page.close())
    const errors = []
    page.on('pageerror', error => errors.push(error.message))
    await page.route('https://runtime.test/**', route => {
        const name = new URL(route.request().url()).pathname.slice(1)
        if (!name) {
            return route.fulfill({contentType: 'text/html', body: '<canvas width="240" height="140"></canvas><button>Stop</button><output></output>'})
        }

        if (!['gen_optimizer', 'gen_scene', 'gen_message', 'gen_utils', 'gen_component'].includes(name)) {
            return route.abort()
        }

        return route.fulfill({contentType: 'text/javascript', path: 'src/gen_optimizer/' + name + '.js'})
    })
    await page.goto('https://runtime.test/')
    await page.evaluate(async () => {
        const {default: GenOptimizer} = await import('/gen_optimizer')
        const {default: GenScene} = await import('/gen_scene')
        const {default: GenComponent} = await import('/gen_component')
        const engine = new GenOptimizer(document.querySelector('canvas'))
        const scene = new GenScene(engine)
        const output = document.querySelector('output')
        class Status extends GenComponent {
            setupEvents() {
                this.onCleanup(() => output.append('unmounted'))
            }
        }
        scene.bindComponent('status', new Status(scene)).buildWith()
        engine.registerPointer((event, action, {x, y}) => {
            if (action === 'down') {
                output.append(x + ',' + y + ' ')
            }
        })
        engine.registerAction('k', status => output.append(status + ' '))
        document.querySelector('button').onclick = () => engine.destroy()
        await engine.runWithScene(scene)
    })
    const canvas = page.locator('canvas')
    const click = () => canvas.click({position: {x: 50, y: 40}})
    await click()
    await page.keyboard.press('k')
    await page.getByRole('button').click()
    await click()
    await page.keyboard.press('k')
    assert.equal(await page.locator('output').textContent(), '50,40 down up unmounted')
    assert.equal(await page.locator('.messages').count(), 0)
    assert.deepEqual(errors, [])
})
