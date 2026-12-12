import {persistedConfig} from './config'

export function loadSettings() {
    for (const [key, setting] of Object.entries(persistedConfig)) {
        try {
            const raw = localStorage.getItem(key)
            if (raw === null) {
                continue
            }

            const value = JSON.parse(raw)?.value
            if (typeof value === 'string' && (!setting.choices || Object.hasOwn(setting.choices, value))) {
                setting.value = value
            }
        } catch {
            continue
        }
    }
}

export function saveSettings(data) {
    const changes = []
    try {
        for (const [key, field] of Object.entries(persistedConfig)) {
            if (!data.has(key)) {
                continue
            }

            const value = data.get(key).trim()
            if (value === field.value) {
                continue
            }

            const previous = localStorage.getItem(key)
            localStorage.setItem(key, JSON.stringify({value}))
            changes.push({key, previous, field, value})
        }
    } catch (error) {
        for (const {key, previous} of changes.reverse()) {
            if (previous === null) {
                localStorage.removeItem(key)
            } else {
                localStorage.setItem(key, previous)
            }
        }

        throw error
    }

    for (const {field, value} of changes) {
        field.value = value
    }
}
