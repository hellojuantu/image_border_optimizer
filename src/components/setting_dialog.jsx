import {GenComponent} from '@inktack/gen-optimizer'

import {Choice} from './choice'
import {openDialog} from './dialog.jsx'
import {persistedConfig} from '../config/config'
import {saveSettings} from '../config/settings'

class SettingRow extends GenComponent {
    render({name, setting}) {
        const id = 'setting-' + name
        return (
            <div className="setting-row">
                <label htmlFor={id}>{setting.label}</label>
                <Choice id={id} label={setting.label} name={name} options={Object.entries(setting.choices)}
                    value={this.state.value ?? setting.value} onChange={value => this.setState({value})}/>
            </div>
        )
    }
}

export function showSettings(scene) {
    let error
    const save = form => {
        try {
            saveSettings(new FormData(form))
        } catch {
            error.textContent = 'Could not save settings. Check browser storage permissions.'
            error.scrollIntoView({block: 'nearest'})
            return false
        }

        scene.optimizer.applyResolution()
    }

    openDialog('Settings', 'Save', save, {
        signal: scene.lifetime.signal,
        children: <>
            {Object.entries(persistedConfig).map(([name, setting]) =>
                <SettingRow key={name} name={name} setting={setting}/>)}
            <p role="alert" ref={node => error = node}/>
        </>,
    }).show()
}
