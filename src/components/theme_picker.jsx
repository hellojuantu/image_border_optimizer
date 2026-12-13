import {useId, useLayoutEffect, useState, useSyncExternalStore} from '@inktack/gen-optimizer'
import {applyTheme} from './theme'

const storageKey = 'image-border-optimizer.theme'
const system = matchMedia('(prefers-color-scheme: dark)')

function subscribe(notify) {
    system.addEventListener('change', notify)
    return () => system.removeEventListener('change', notify)
}

function savedTheme() {
    try {
        const saved = localStorage.getItem(storageKey)
        if (saved === 'light' || saved === 'dark') {
            return saved
        }
    } catch {
        // Private browsing may deny access.
    }

    return 'system'
}

export default function ThemePicker({scene}) {
    const labelId = useId()
    const [choice, setChoice] = useState(savedTheme)
    const systemTheme = useSyncExternalStore(subscribe, () => system.matches ? 'dark' : 'light')
    const theme = choice === 'system' ? systemTheme : choice
    useLayoutEffect(() => applyTheme(scene, theme), [scene, theme])

    function choose({target}) {
        setChoice(target.value)
        try {
            localStorage.setItem(storageKey, target.value)
        } catch {
            // Keep the in-memory choice even if storage is full.
        }
    }

    return (
        <div className="property-row theme-picker" role="radiogroup" aria-labelledby={labelId}>
            <span id={labelId}>Theme</span>
            <div className="theme-options" onChange={choose}>
                <label title="Light">
                    <input type="radio" name="theme" value="light" aria-label="Light" checked={choice === 'light'}/>
                    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                        <circle cx="12" cy="12" r="4"/>
                        <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>
                    </svg>
                </label>
                <label title="Dark">
                    <input type="radio" name="theme" value="dark" aria-label="Dark" checked={choice === 'dark'}/>
                    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M20.8 13.2A9 9 0 0 1 10.8 3.2a9 9 0 1 0 10 10z"/>
                    </svg>
                </label>
                <label title="System">
                    <input type="radio" name="theme" value="system" aria-label="System" checked={choice === 'system'}/>
                    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                        <rect x="3" y="4" width="18" height="13" rx="2"/>
                        <path d="M12 17v3M8 20h8"/>
                    </svg>
                </label>
            </div>
        </div>
    )
}
