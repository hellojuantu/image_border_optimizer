import {openDialog} from './dialog'
import {persistedConfig} from '../config/config'
import {saveSettings} from '../config/settings'

export function showSettings(scene) {
    const {form, fields, show} = openDialog('Settings', 'Save', () => {
        try {
            saveSettings(new FormData(form))
        } catch {
            error.textContent = 'Could not save settings. Check browser storage permissions.'
            return false
        }
        scene.message.success('Settings saved')
    })

    for (const [key, setting] of Object.entries(persistedConfig)) {
        const label = document.createElement('label')
        label.textContent = setting.label
        const input = document.createElement(setting.choices ? 'select' : 'input')
        if (setting.choices) {
            for (const [id, name] of Object.entries(setting.choices)) {
                input.add(new Option(name, id))
            }
        } else {
            input.type = 'password'
            input.autocomplete = 'off'
        }
        input.name = key
        input.value = setting.value
        input.className = 'gen-input'
        label.append(input)
        fields.append(label)
    }
    const {API_TYPE: compression, API_VALUE: key, HIDPI_CANVAS_ENABLED: resolution} = form.elements
    const privacy = document.createElement('p')
    privacy.innerHTML = 'Compression sends the PNG and <a href="https://tinypng.com/developers" target="_blank" rel="noopener">API key</a> to the compression server.'
    fields.append(privacy)
    compression.onchange = () => {
        const enabled = compression.value === 'tinyPng'
        key.parentElement.hidden = privacy.hidden = !enabled
        key.required = enabled
    }
    compression.onchange()
    const reload = document.createElement('p')
    reload.textContent = 'Reload the editor to apply the new resolution. Export your work first.'
    fields.append(reload)
    resolution.onchange = () => {
        reload.hidden = resolution.value === String(scene.optimizer.hiDPI)
    }
    resolution.onchange()
    const error = document.createElement('p')
    error.setAttribute('role', 'alert')
    fields.append(error)
    show()
}
