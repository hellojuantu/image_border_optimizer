const {test} = require('node:test')
const assert = require('node:assert/strict')
const {cartesian} = require('../test-support/cartesian.cjs')
const {editor, drag} = require('../test-support/editor.cjs')

for (const {field, mixed, arrow} of cartesian({
    field: [
        {name: 'Stroke color', pick: 'Blue', Red: '#e03131', Clear: 'transparent'},
        {name: 'Fill', pick: 'Fill Mint', Red: '#ffc9c9', Clear: 'none'},
    ],
    mixed: [true, false],
    arrow: [
        {key: 'ArrowLeft', first: 'Red'},
        {key: 'ArrowRight', first: 'Clear'},
        {key: 'ArrowUp', first: 'Red'},
        {key: 'ArrowDown', first: 'Clear'},
    ],
})) {
    test(`${arrow.key} enters the palette from a ${mixed ? 'mixed' : 'custom'} color [${field.name}]`, async t => {
        const page = await editor(t)
        await page.keyboard.press('r')
        await drag(page, [340, 150], [460, 230])
        const trigger = page.getByRole('button', {name: field.name, exact: true})
        const hex = page.getByLabel('Hex color')
        if (mixed) {
            await page.keyboard.press('o')
            await drag(page, [550, 150], [670, 230])
            await page.getByRole('button', {name: field.pick, exact: true}).click()
            await page.keyboard.press('Control+a')
            assert.equal(await trigger.getAttribute('aria-description'), 'Mixed')
        } else {
            await trigger.click()
            await hex.fill('123456')
            await hex.press('Enter')
        }

        await trigger.click()
        const colors = page.getByRole('group', {name: 'Colors', exact: true})
        assert.equal(await colors.getByRole('button', {pressed: true}).count(), 0)
        assert.equal(await hex.inputValue(), mixed ? '' : '123456')
        await page.keyboard.press(arrow.key)
        assert.equal(await colors.locator('button[aria-pressed=true]:focus').getAttribute('aria-label'), arrow.first + ' color')
        assert.equal(await trigger.getAttribute('value'), field[arrow.first])
    })
}
