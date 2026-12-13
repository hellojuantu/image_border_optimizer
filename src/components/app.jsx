import {createContext, memo, useContext, useMemo} from '@inktack/gen-optimizer'
import ThemePicker from './theme_picker'
import CommandMenu from './command_menu'
import Find from './find'
import BoardSettings from './board_settings'
import MobilePanels, {compact} from './mobile'
import Footer from './footer'
import {UnlockButton} from './selection_bar'
import {icon} from './icons'
import {showSettings} from './setting_dialog'
import {showShortcuts} from './shortcuts'

const ToolContext = createContext(null)

const Tool = memo(function Tool({name, label, keys, shape, extra}) {
    const {page, active} = useContext(ToolContext)
    const selected = name === active
    return (
        <button type="button" title={label} aria-label={label} aria-keyshortcuts={keys} aria-pressed={selected}
            className={selected ? 'gen-switch-drawer shape-active' : 'gen-switch-drawer'}
            data-key={name === 'hand' ? null : keys[0]} data-icon={name}
            data-shape={shape ? name : null} data-extra={extra || null} onClick={() => page.chooseTool(name)}>
            {icon(name)}
        </button>
    )
})

class FileMenu extends CommandMenu {
    shouldComponentUpdate({panel}, state) {
        return panel !== this.props.panel || state !== this.state
    }

    render({page}) {
        const {board} = page.pickers
        return (
            <div className="file-actions">
                <button type="button" className="menu-trigger" data-icon="menu" aria-label="Main menu" title="Main menu" aria-controls="file-menu" {...this.triggerProps}>{icon('menu')}</button>
                <div className="file-menu" id="file-menu" role="group" aria-labelledby="file-menu-heading" {...this.menuProps}>
                    <div className="menu-heading" id="file-menu-heading"><span className="ink-logo">InkTack</span></div>
                    <button type="button" data-value="action.newBlank" onClick={() => page.newCanvas()} className="command" aria-label="New canvas" title="New canvas">
                        <i data-icon="plus">{icon('plus')}</i><span>New canvas</span>
                    </button>
                    <button type="button" data-value="action.loadFromClipboard" onClick={() => page.clipboard.pasteImage()} className="command" aria-label="Paste image" title="Paste image">
                        <i data-icon="paste">{icon('paste')}</i><span>Paste image</span>
                    </button>
                    <hr/>
                    <button type="button" className="command" data-open-board onClick={() => board.current.click()} aria-keyshortcuts="Control+O Meta+O">
                        <i data-icon="open">{icon('open')}</i><span>Open board</span>
                    </button>
                    <button type="button" className="command" data-save-board onClick={() => page.boardFiles.save()} aria-keyshortcuts="Control+S Meta+S">
                        <i data-icon="save">{icon('save')}</i><span>Save board</span>
                    </button>
                    <button type="button" className="command" onClick={() => page.boardFiles.exportImage()} aria-label="Export image" aria-keyshortcuts="Control+Shift+E Meta+Shift+E">
                        <i data-icon="download">{icon('download')}</i>Export image…
                    </button>
                    <a className="command" href="?examples"><i data-icon="examples">{icon('examples')}</i>Examples</a>
                    <a className="command" href="?" data-workspace hidden><i data-icon="home">{icon('home')}</i>My board</a>
                    <input type="file" id="board-upload" accept=".board" hidden ref={board}
                        onChange={({currentTarget}) => {
                            page.boardFiles.open(currentTarget.files[0])
                            currentTarget.value = ''
                        }}/>
                    <hr/>
                    <button type="button" className="command" popovertarget="canvas-find" aria-keyshortcuts="Control+F Meta+F">
                        <i data-icon="find">{icon('find')}</i>Find on canvas
                    </button>
                    <button type="button" className="command" onClick={showShortcuts} aria-label="Keyboard shortcuts" aria-keyshortcuts="?">
                        <i data-icon="help">{icon('help')}</i>Keyboard shortcuts
                    </button>
                    <button type="button" data-value="action.showSettings" onClick={() => showSettings(page.scene)} className="command" aria-label="Settings" title="Settings">
                        <i data-icon="settings">{icon('settings')}</i><span>Settings</span>
                    </button>
                    <button type="button" data-value="config.penClearButton" hidden={!page.panel.shapes.length && !page.textControl.inputOpen} onClick={() => page.clearCanvas()} className="command" aria-label="Clear" title="Clear">
                        <i data-icon="clear">{icon('clear')}</i><span>Clear</span>
                    </button>
                    <hr/>
                    <ThemePicker scene={page.scene}/>
                    <BoardSettings key={page.panel.paper} scene={page.scene}/>
                    <hr/>
                    <a href="https://github.com/hellojuantu/InkTack" className="command" target="_blank" rel="noopener noreferrer" aria-label="GitHub">
                        <i data-icon="external">{icon('external')}</i>GitHub
                    </a>
                </div>
            </div>
        )
    }
}

function Tools({page, open}) {
    const active = page.scene.tool
    const tools = useMemo(() => ({page, active}), [page, active])
    const lock = page.toolLocked ? 'lock' : 'unlock'
    const {images} = page.pickers
    return (
        <ToolContext.Provider value={tools}>
            <button type="button" data-extra data-lock data-icon={lock} onClick={() => page.toggleLock()} aria-label="Lock tool" title="Keep tool active (Q)" aria-keyshortcuts="Q" aria-pressed={page.toolLocked}>{icon(lock)}</button>
            <span aria-hidden="true"></span>
            <Tool name="hand" label="Hand" keys="H"/>
            <Tool name="select" label="Select" keys="V 1"/>
            <Tool name="rect" label="Rectangle" keys="R 2" shape extra={active === 'diamond' || active === 'circle'}/>
            <Tool name="diamond" label="Diamond" keys="D 3" shape extra={active !== 'diamond'}/>
            <Tool name="circle" label="Ellipse" keys="O 4" shape extra={active !== 'circle'}/>
            <Tool name="arrow" label="Arrow" keys="A 5" shape extra={active === 'line'}/>
            <Tool name="line" label="Line" keys="L 6" shape extra={active !== 'line'}/>
            <Tool name="pen" label="Pen" keys="P X 7"/>
            <Tool name="text" label="Text" keys="T 8"/>
            <button type="button" data-extra data-insert onClick={() => images.current.click()} data-icon="insert" aria-label="Insert image" title="Insert image" data-key="I" aria-keyshortcuts="I 9">{icon('insert')}</button>
            <input id="layer-upload" ref={images} onChange={({currentTarget}) => {
                if (currentTarget.files.length) {
                    page.importImages(currentTarget.files)
                }

                currentTarget.value = ''
            }} type="file" accept="image/*" multiple hidden/>
            <Tool name="eraser" label="Eraser" keys="E 0"/>
            <button type="button" data-panel="more" aria-expanded={open === 'more'} aria-label="More tools" title="More tools">
                <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 12h.1M12 12h.1M19 12h.1" style={{strokeWidth: 3.5}}/>
                </svg>
            </button>
        </ToolContext.Provider>
    )
}

export function App({surface}) {
    return (
        <>
            <header className="toolbar"/>
            <main>
                <section className="left" id="canvases">
                    <div className="canvas-panel">
                        <h2 className="title">Canvases</h2>
                        <div className="image-list" role="group" aria-label="Canvases"></div>
                        <section className="layers" aria-label="Layers" hidden>
                            <h2>Layers</h2>
                            <div className="layer-list"></div>
                        </section>
                    </div>
                </section>
                <section className="center">
                    <div className="content" id="id-canvas-area" ref={surface.area}>
                        <div id="id-canvas-wrapper" ref={surface.wrapper}>
                            <canvas ref={surface.canvas} tabIndex={0} aria-label="Drawing canvas" aria-haspopup="menu" className="editor edit canvas-area" id="id-canvas" width="1000" height="800"></canvas>
                            <div id="text-overlay"/>
                            <div id="selection-overlay"/>
                        </div>
                    </div>
                    <div id="onboarding"/>
                </section>
                <footer/>
                <section className="right" id="properties"/>
            </main>
        </>
    )
}

class Toolbar extends MobilePanels {
    get hasPanels() {
        return this.scene.panels.length > 1 || this.scene.panel.shapes.some(shape => shape.isIdle())
    }

    componentDidUpdate() {
        const {focused, open} = this.state
        if (!this.hasPanels && (focused || open === 'canvases')) {
            this.setState({focused: false, open: open === 'canvases' ? null : open})
        }
    }

    togglePanels = () => {
        this.setState(({focused}) => ({focused: !focused}))
    }

    render({page}) {
        const {open, focused} = this.state
        const guide = !compact.matches && this.scene.getComponent('welcome')
        const mode = focused ? 'focused' : guide ? 'welcome' : 'normal'

        return (
            <>
                <FileMenu page={page} panel={page.panel}/>
                <Find page={page} onOpen={this.closePanels}/>
                <div className="mobile-panels" role="group" aria-label="Panels">
                    <button type="button" data-panel="canvases" hidden={!this.hasPanels} aria-controls="canvases" aria-expanded={open === 'canvases'} aria-label="Canvases and layers" title="Canvases and layers">
                        <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                            <path d="M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>
                        </svg>
                    </button>
                    <button type="button" data-panel="properties" data-icon="settings" aria-controls="properties" aria-expanded={open === 'properties'} aria-label="Properties" title="Properties">{icon('settings')}</button>
                </div>
                <div className="tools" role="group" aria-label="Drawing tools">
                    <Tools page={page} open={open}/>
                </div>
                <div className="commands" role="group" aria-label="Workspace">
                    <button type="button" onClick={() => page.downloadImages()} data-value="action.downloadImagesButton" className="primary" aria-label="Export all" title="Export all">
                        <i data-icon="download">{icon('download')}</i><span>Export all</span>
                    </button>
                    <button type="button" data-focus-mode={mode} hidden={!this.hasPanels} onClick={this.togglePanels} data-icon="focus"
                        className="command" aria-label="Focus mode" title="Focus mode" aria-pressed={!!focused}>{icon('focus')}</button>
                </div>
            </>
        )
    }
}

export function mountControls(page) {
    page.scene.bindComponent('unlock', new UnlockButton(page.scene)).mount(document.getElementById('selection-overlay'))
    const toolbar = page.scene.bindComponent('mobile', new Toolbar(page.scene)).mount(document.querySelector('.toolbar'), {page})
    const footer = page.scene.bindComponent('footer', new Footer(page.scene)).mount(document.querySelector('footer'), {page})
    return {
        toolbar: () => toolbar.buildWith({page}),
        footer: () => footer.buildWith({page}),
    }
}
