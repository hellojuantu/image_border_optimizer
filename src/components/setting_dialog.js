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
        row.append(label)
        if (setting.choices) {
            const choice = createChoice({
                label: setting.label,
                name: key,
                options: Object.entries(setting.choices),
                value: setting.value,
            })

            choice.querySelector('button').id = label.htmlFor
            row.append(choice)
        } else {
            const input = document.createElement('input')
            input.type = 'password'
            input.id = label.htmlFor
            input.autocomplete = 'off'
            input.name = key
            input.value = setting.value
            input.className = 'gen-input'
            row.append(input)
        }

        fields.append(row)
    }

    const {API_TYPE: compression, API_VALUE: key} = form.elements
    const privacy = document.createElement('p')
    privacy.id = 'compression-info'
    privacy.innerHTML = 'The compression server receives your PNG and API key. <a href="https://tinypng.com/developers" target="_blank" rel="noopener">Get a TinyPNG key</a>'
    key.setAttribute('aria-describedby', privacy.id)
    key.required = true
    key.pattern = '.*\\S.*'
    fields.append(privacy)
    compression.onchange = () => {
        const enabled = compression.value === 'tinyPng'
        key.disabled = key.parentElement.hidden = privacy.hidden = !enabled
    }

    compression.onchange()

    const error = document.createElement('p')
    error.setAttribute('role', 'alert')
    fields.append(error)
    show()
}
