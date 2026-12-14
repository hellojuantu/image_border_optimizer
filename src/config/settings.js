import {persistedConfig} from './config'

export function loadSettings() {
    for (const [key, setting] of Object.entries(persistedConfig)) {
        try {
            const raw = localStorage.getItem(key)
            if (raw === null) {
                continue
            }

            const value = JSON.parse(raw)?.value
            if (typeof value === 'string' && Object.hasOwn(setting.choices, value)) {
                setting.value = value
            }
        } catch {
            continue
        }
    }
}

export function saveSettings(data) {
    for (const [key, field] of Object.entries(persistedConfig)) {
        const value = data.get(key)
        if (Object.hasOwn(field.choices, value) && value !== field.value) {
            localStorage.setItem(key, JSON.stringify({value}))
            field.value = value
        }
    }
}
