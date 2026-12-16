const path = require('node:path')
const {writeFile} = require('node:fs/promises')

const help = `drive ACTION...   Replay actions on a fresh editor. Files stay under .cache/verify.
  press KEY          Send a Playwright key chord, such as Control+f
  type TEXT          Type into the focused control
  click NAME         Click a button by exact accessible name
  activate ROLE NAME Click a named link, menu item, option or other control
  double X Y         Double-click a viewport point
  context X Y        Right-click a viewport point
  fill ROLE NAME VAL Replace the contents of a named input
  expect ROLE NAME   Wait for one visible control with that role and exact name
  see TEXT           Wait for one visible exact text match
  within ROLE NAME   Scope named controls, for example within group 'Canvas objects'
  root               Look up controls across the whole page again
  drag X Y X Y       Drag between viewport points
  down X Y           Start a left mouse drag at a viewport point
  move X Y           Move the held mouse to a new point
  up X Y             Release there without sending an extra move
  resize W H         Resize the window in CSS pixels
  reload             Interrupt any drag and reload the same profile
  snapshot           Save a screenshot and accessibility tree
  upload NAME PATH   Choose a local file through a named button
  download NAME      Click a save button and retain the downloaded file
Example: check.cjs drive press r drag 350 200 500 300 press Control+Shift+e expect dialog 'Export image' snapshot download 'Save PNG'`

async function drive(page, output, args) {
    const take = () => {
        if (!args.length) {
            throw new Error('Missing argument. See check.cjs --help')
        }

        return args.shift()
    }

    let scope = page
    const named = (role = take()) => scope.getByRole(role, {name: take(), exact: true})
    const button = () => named('button')
    const point = () => [take(), take()].map(value => {
        const coordinate = Number(value)
        if (!value.trim() || !Number.isFinite(coordinate)) {
            throw new Error('Invalid coordinate ' + value)
        }

        return coordinate
    })

    let mouse
    const detach = async () => {
        const session = mouse
        mouse = null
        await session?.detach()
    }

    const pointer = async type => {
        const [x, y] = point()
        const release = type === 'mouseReleased'
        if (type === 'mousePressed') {
            if (mouse) {
                throw new Error('Finish the previous drag with up X Y')
            }

            mouse = await page.context().newCDPSession(page)
        } else if (!mouse) {
            throw new Error('Start a drag with down X Y')
        }

        await mouse.send('Input.dispatchMouseEvent', {
            type,
            x,
            y,
            button: 'left',
            buttons: release ? 0 : 1,
            clickCount: 1,
        })

        if (release) {
            await detach()
        }
    }

    let index = 0
    const actions = {
        press: () => page.keyboard.press(take()),
        type: () => page.keyboard.type(take()),
        click: () => button().click(),
        activate: () => named().click(),
        double: () => page.mouse.dblclick(...point()),
        context: () => page.mouse.click(...point(), {button: 'right'}),
        fill: () => named().fill(take()),
        expect: () => named().waitFor(),
        see: () => scope.getByText(take(), {exact: true}).waitFor(),
        within: () => {
            scope = named()
            return scope.waitFor({state: 'attached'})
        },
        root: () => {
            scope = page
        },
        down: () => pointer('mousePressed'),
        move: () => pointer('mouseMoved'),
        up: () => pointer('mouseReleased'),
        drag: async () => {
            const start = point(), end = point()
            await page.mouse.move(...start)
            await page.mouse.down()
            await page.mouse.move(...end, {steps: 8})
            await page.mouse.up()
        },
        resize: () => page.setViewportSize({width: Number(take()), height: Number(take())}),
        reload: async () => {
            scope = page
            await detach()
            await page.reload()
            await page.locator('#app[aria-busy=false]').waitFor({state: 'attached'})
        },
        snapshot: async () => {
            const prefix = path.join(output, 'step-' + index)
            await page.screenshot({path: prefix + '.png', animations: 'disabled'})
            await writeFile(prefix + '.aria.txt', await page.locator('body').ariaSnapshot())
        },
        upload: async () => {
            const target = button()
            const file = take()
            const [picker] = await Promise.all([page.waitForEvent('filechooser'), target.click()])
            await picker.setFiles(file)
        },
        download: async () => {
            const target = button()
            const [file] = await Promise.all([page.waitForEvent('download'), target.click()])
            await file.saveAs(path.join(output, index + '-' + path.basename(file.suggestedFilename())))
        },
    }

    try {
        while (args.length) {
            const name = take()
            index++
            if (!Object.hasOwn(actions, name)) {
                throw new Error('Unknown action ' + name + '. See check.cjs --help')
            }

            console.log('Step', index, name)
            await actions[name]()
        }
    } catch (error) {
        await Promise.allSettled([detach(), actions.snapshot()])
        throw error
    }

    await Promise.all([detach(), actions.snapshot()])
}

module.exports = {drive, help}
