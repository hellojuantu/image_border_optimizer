import GenComponent from "../gen_optimizer/gen_component";
import {appendHtml, e, isBlank, sel} from "../gen_optimizer/gen_utils";
import GenPersistConfigManager from "../gen_optimizer/gen_persisit_config_manager";
import DataTable from "../public/js/datatable.min";
import SettingPopTips from "./setting_pop_tips";
import {persistedConfig} from "../config/config";

export default class SettingDialog extends GenComponent {
    constructor(scene) {
        super(scene);
        scene.registerPageClass({
            "dialog": 'dialog',
            "dialogFooter": "dialog-footer",
            "dialogClose": "dialog-close",
            "dialogContent": "dialog-content",
        })

        this.popTips = SettingPopTips.new(scene, 'New value')
    }

    setupEvents() {
        super.setupEvents()

        let settingData = []
        for (let key in persistedConfig) {
            let config = persistedConfig[key]
            settingData.push({
                key: key,
                defaultValue: config.defaultValue || '',
                value: config.value || '',
                originValue: config.value || '',
                updated: false,
                desc: config.desc || '',
                range: config.range || [],
            })
        }
        let settingTable = new DataTable(e("#my-table"), {
            identify: 'key',
            data: settingData,
            lineFormat: function (id, data) {
                let res = document.createElement('tr')
                for (let key in data) {
                    if (key === 'updated' || key === 'originValue' || key === 'range') {
                        continue
                    }
                    let td = document.createElement('td')
                    let value = data[key]
                    const setting = persistedConfig[data.key]
                    if (key === 'value' && setting.choices) {
                        const select = document.createElement('select')
                        select.setAttribute('aria-label', setting.label)
                        for (const [id, label] of Object.entries(setting.choices)) {
                            select.add(new Option(label, id, false, id === value))
                        }
                        select.onchange = () => {
                            data.value = select.value
                            data.updated = data.value !== data.originValue
                        }
                        td.appendChild(select)
                    } else if (key === 'value') {
                        if (isBlank(value)) {
                            value = '-'
                        }
                        td.style = 'width: 170px; '
                        td.innerHTML = `
                            <div class="gen-table-cell">
                                <span style="display: flex;justify-content: space-between;align-items: center;flex-direction: row;">
                                    <span style="margin-right: 16px;display: inline-block;max-width: 120px; overflow-wrap: anywhere;"></span>
                                    ${data.updated ? `<i data-value="action.restore" data-param="${data.key}" class="gen-table-action-icon el-icon-refresh-left" style="cursor:pointer;"></i>` : `<i data-value="action.showPopTip" data-param="${data.key}" class="gen-table-action-icon el-icon-edit-outline" style="cursor:pointer;"></i>`}                               
                                </span>
                            </div>`
                        td.querySelector('span > span').textContent = data.key === 'API_VALUE' && data.value ? '••••••' : value
                    } else if (key === 'defaultValue') {
                        if (isBlank(value)) {
                            value = '-'
                        }
                        td.textContent = setting.choices?.[value] ?? value
                    } else if (key === 'key') {
                        td.textContent = persistedConfig[value].label
                    } else {
                        td.innerHTML = value
                    }
                    res.appendChild(td)

                }
                return res
            }
        })

        let self = this
        let sc = self.scene
        sc.registerGlobalEvents([
            {
                eventName: 'click',
                className: sc.pageClass.dialog,
                after: function (bindVar, target, event) {
                    if (bindVar !== 'action.showPopTip' && self.popTips.show === true) {
                        self.popTips.close()
                    }
                },
                configToEvents: {
                    "action.cancel": function (target) {
                        if (self.popTips.show) {
                            return
                        }
                        self.close()
                    },
                    "action.confirm": function (target) {
                        let lines = settingTable.all();
                        for (let line of lines) {
                            if (!line.updated) {
                                continue
                            }
                            let key = `${line.key}.value`
                            GenPersistConfigManager.new().savePersistConfig(key, line.value)
                        }
                        if (self.popTips.show) {
                            return
                        }
                        sc.message.success('Settings saved')
                        self.close()
                    },
                    "action.close": function (target) {
                        if (self.popTips.show) {
                            return
                        }
                        self.close()
                    },
                    "action.showPopTip": function (target, event) {
                        if (self.popTips.show) {
                            self.popTips.close()
                        }
                        let param = target.dataset.param
                        self.popTips.buildWith(target, function (updatedVal) {
                            updatedVal = updatedVal.trim()
                            let row = settingTable.row(param)
                            if (row.range.length > 0 && !row.range.includes(updatedVal)) {
                                sc.message.error(`Choose one of ${row.range.join(', ')}.`, 4000)
                                return
                            }
                            if (row.value !== updatedVal) {
                                settingTable.updateRow(param, {value: updatedVal, updated: true})
                            }
                        })
                    },
                    "action.restore": function (target) {
                        let param = target.dataset.param
                        let row = settingTable.row(param);
                        settingTable.updateRow(param, {value: row.originValue, updated: false})
                    }
                },
            },
        ])
    }

    template() {
        this.title = 'Settings'

        return `
        <div class="dialog" data-value="dialog.area">
            <div class="dialog-main" data-value="dialog.area">
                <div class="dialog-header" data-value="dialog.area">
                    <p class="el-dialog__title">${this.title}</p>                    
                    <button type="button" aria-label="Close" class="el-message-box__headerbtn dialog-close">
                        <i data-value="action.close" class="el-message-box__close el-icon-close"></i>
                    </button>
                </div>
                <div class="dialog-content" data-value="dialog.area">                    
                    <table id="my-table" class="table table-bordered">
                        <thead>
                            <tr>
                                <th>Setting</th>
                                <th>Default</th>
                                <th>Current</th>
                                <th>Options</th>
                            </tr>
                        </thead>
                        <tbody></tbody>
                    </table>                                        
                </div>
                <div class="dialog-footer" data-value="dialog.area">
                    <button data-value="action.cancel" class="dialog-button el-button el-button--default is-plain el-button--small">Cancel</button>
                    <button data-value="action.confirm" class="dialog-button el-button el-button--primary el-button--small">Save</button>
                </div>
            </div>
        </div>
        `
    }

    builder() {
        appendHtml(e('body'), this.template())
        this.show()
    }

    buildWith(...datas) {
        this.builder(...datas)
        this.setupEvents()
    }

    show() {
        let self = this
        let sc = self.scene
        const dialog = e(sel(sc.pageClass.dialog))
        dialog.classList.add('dialog-show')
        setTimeout(() => dialog.classList.add('dialog-appear'))
    }

    close() {
        let self = this
        let sc = self.scene
        const dialog = e(sel(sc.pageClass.dialog))
        dialog.classList.remove('dialog-appear')
        setTimeout(() => {
            dialog.classList.remove('dialog-show')
            dialog.remove()
        }, 400)
    }
}