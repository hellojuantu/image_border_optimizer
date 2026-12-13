const {test} = require('node:test')
const assert = require('node:assert/strict')
const {ESLint} = require('eslint')

test('multiline handlers are separated while adjacent single-line listeners stay together', async () => {
    const source = `this.listen(this.menu, 'keydown', event => {
    event.stopPropagation()
})
this.listen(this.menu, 'click', event => {
    this.returnToTrigger(event)
}, true)
const dismissOutside = event => {
    this.close(event)
}
this.listen(document, 'pointerdown', dismissOutside, true)
this.listen(document, 'focusin', dismissOutside)
`

    const options = {filePath: 'src/components/command_menu.js'}
    const [report] = await new ESLint().lintText(source, options)
    assert.deepEqual(report.messages.map(message => message.line), [4, 7, 10])
    const [fixed] = await new ESLint({fix: true}).lintText(source, options)
    assert.equal(fixed.output, source.replaceAll(/^(?:\}\)|\}, true\)|\})$/gm, '$&\n'))
    assert.deepEqual(fixed.messages, [])
})

test('editor templates use JSX instead of writing HTML or building nodes by hand', async () => {
    const eslint = new ESLint()
    const options = {filePath: 'src/components/dialog.jsx'}
    const [legacy] = await eslint.lintText(`const dialog = document.createElement('dialog')
dialog.innerHTML = '<form></form>'
dialog.insertAdjacentHTML('beforeend', '<footer></footer>')
`, options)

    assert.deepEqual(legacy.messages.map(message => message.ruleId), Array(3).fill('no-restricted-syntax'))
    const [component] = await eslint.lintText('export const Dialog = () => <dialog><form/></dialog>\n', options)
    assert.deepEqual(component.messages, [])
})
