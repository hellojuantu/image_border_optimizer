import {createChoice} from './choice'
import {openDialog} from './dialog'
import {persistedConfig} from '../config/config'
import {saveSettings} from '../config/settings'

export function showSettings(scene) {
    const {form, fields, show} = openDialog('Settings', 'Save', () => {
        try {
            saveSettings(new FormData(form))
        } catch {
            error.textContent = 'Could not save settings. Check browser storage permissions.'
            error.scrollIntoView({block: 'nearest'})
            return false
        }

        scene.optimizer.applyResolution()
    })

    for (const [key, setting] of Object.entries(persistedConfig)) {
        const row = document.createElement('div')
        row.className = 'setting-row'
        const label = document.createElement('label')
        label.textContent = setting.label
        label.htmlFor = 'setting-' + key
        const choice = createChoice({
            label: setting.label,
            name: key,
            options: Object.entries(setting.choices),
            value: setting.value,
        })

        choice.querySelector('button').id = label.htmlFor
        row.append(label, choice)
        fields.append(row)
    }

    const error = document.createElement('p')
    error.setAttribute('role', 'alert')
    fields.append(error)
    show()
}
