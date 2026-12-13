import CommandMenu from './command_menu'
import BoardSettings from './board_settings'
import {compact} from './mobile'
import {createRoot} from '@inktack/gen-optimizer'
import {config} from '../config/config'
import {icon} from './icons'
import {showSettings} from './setting_dialog'
import {showShortcuts} from './shortcuts'

function Tool({page, name, label, keys, shape, extra}) {
    const selected = name === page.scene.tool
    return (
        <button type="button" title={label} aria-label={label} aria-keyshortcuts={keys} aria-pressed={selected}
            className={selected ? 'gen-switch-drawer shape-active' : 'gen-switch-drawer'}
            data-key={name === 'hand' ? null : keys[0]} data-icon={name}
            data-shape={shape ? name : null} data-extra={extra || null} onClick={() => page.chooseTool(name)}>
            {icon(name)}
        </button>
    )
}

class FileMenu extends CommandMenu {
    render({page}) {
        let images
        let board
        return (
            <>
                <button type="button" className="menu-trigger" data-icon="menu" aria-label="Main menu" title="Main menu" aria-controls="file-menu" {...this.triggerProps}>{icon('menu')}</button>
                <div className="file-menu" id="file-menu" role="group" aria-labelledby="file-menu-heading" {...this.menuProps}>
                    <div className="menu-heading" id="file-menu-heading"><span className="ink-logo">InkTack</span></div>
                    <button type="button" data-value="action.uploadImageButton" onClick={() => images.click()} className="command" aria-label="Open images" title="Open images">
                        <i data-icon="open">{icon('open')}</i><span>Open images</span>
                    </button>
                    <button type="button" data-value="action.newBlank" onClick={() => page.newCanvas()} className="command" aria-label="New canvas" title="New canvas">
                        <i data-icon="plus">{icon('plus')}</i><span>New canvas</span>
                    </button>
                    <button type="button" data-value="action.loadFromClipboard" onClick={() => page.pasteImage()} className="command" aria-label="Paste image" title="Paste image">
                        <i data-icon="paste">{icon('paste')}</i><span>Paste image</span>
                    </button>
                    <hr/>
                    <button type="button" className="command" data-open-board onClick={() => board.click()} aria-keyshortcuts="Control+O Meta+O">
                        <i data-icon="open">{icon('open')}</i><span>Open board</span>
                    </button>
                    <button type="button" className="command" data-save-board onClick={() => page.boardFiles.save()} aria-keyshortcuts="Control+S Meta+S">
                        <i data-icon="save">{icon('save')}</i><span>Save board</span>
                    </button>
                    <a className="command" href="?examples"><i data-icon="examples">{icon('examples')}</i>Examples</a>
                    <a className="command" href="?" data-workspace hidden><i data-icon="home">{icon('home')}</i>My board</a>
                    <input type="file" id="board-upload" accept=".board" hidden ref={node => board = node}
                        onChange={() => {
                            page.boardFiles.open(board.files[0])
                            board.value = ''
                        }}/>
                    <hr/>
                    <button type="button" className="command" data-shortcuts onClick={showShortcuts} aria-label="Keyboard shortcuts" aria-keyshortcuts="?">
                        <i data-icon="help">{icon('help')}</i>Keyboard shortcuts<kbd aria-hidden="true">?</kbd>
                    </button>
                    <button type="button" data-value="action.showSettings" onClick={() => showSettings(page.scene)} className="command" aria-label="Settings" title="Settings">
                        <i data-icon="settings">{icon('settings')}</i><span>Settings</span>
                    </button>
                    <button type="button" data-value="config.penClearButton" hidden={!page.panel.shapes.length && !page.textControl.inputOpen} onClick={() => page.clearCanvas()} className="command" aria-label="Clear" title="Clear">
                        <i data-icon="clear">{icon('clear')}</i><span>Clear</span>
                    </button>
                    <hr/>
                    <div className="theme-picker" role="radiogroup" aria-labelledby="theme-label">
                        <span id="theme-label">Theme</span>
                        <div className="theme-options">
                            <label title="Light">
                                <input type="radio" name="theme" value="light" aria-label="Light"/>
                                <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                                    <circle cx="12" cy="12" r="4"/>
                                    <path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>
                                </svg>
                            </label>
                            <label title="Dark">
                                <input type="radio" name="theme" value="dark" aria-label="Dark"/>
                                <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                                    <path d="M20.8 13.2A9 9 0 0 1 10.8 3.2a9 9 0 1 0 10 10z"/>
                                </svg>
                            </label>
                            <label title="System">
                                <input type="radio" name="theme" value="system" aria-label="System" defaultChecked/>
                                <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                                    <rect x="3" y="4" width="18" height="13" rx="2"/>
                                    <path d="M12 17v3M8 20h8"/>
                                </svg>
                            </label>
                        </div>
                    </div>
                    {!page.panel.image.file && <BoardSettings key={page.panel.paper} scene={page.scene}/>}
                    <hr/>
                    <a href="https://github.com/hellojuantu/InkTack" className="command" target="_blank" rel="noopener noreferrer" aria-label="GitHub">
                        <i data-icon="external">{icon('external')}</i>GitHub
                    </a>
                    <input type="file" id="image-upload-input" ref={node => images = node} onChange={event => page.upload(event.target)} accept="image/*" multiple hidden/>
                </div>
            </>
        )
    }
}

function Tools({page}) {
    const lock = page.toolLocked ? 'lock' : 'unlock'
    let picker
    return (
        <>
            <button type="button" data-extra data-lock data-icon={lock} onClick={() => page.toggleLock()} aria-label="Lock tool" title="Keep tool active (Q)" aria-keyshortcuts="Q" aria-pressed={page.toolLocked}>{icon(lock)}</button>
            <span aria-hidden="true"></span>
            <Tool page={page} name="hand" label="Hand" keys="H"/>
            <Tool page={page} name="select" label="Select" keys="V 1"/>
            <Tool page={page} name="rect" label="Rectangle" keys="R 2" shape/>
            <Tool page={page} name="diamond" label="Diamond" keys="D 3" shape extra/>
            <Tool page={page} name="circle" label="Ellipse" keys="O 4" shape extra/>
            <Tool page={page} name="arrow" label="Arrow" keys="A 5" shape/>
            <Tool page={page} name="line" label="Line" keys="L 6" shape extra/>
            <Tool page={page} name="pen" label="Pen" keys="P X 7"/>
            <Tool page={page} name="text" label="Text" keys="T 8"/>
            <button type="button" data-extra data-insert onClick={() => picker.click()} data-icon="insert" aria-label="Insert image" title="Insert image" data-key="I" aria-keyshortcuts="I 9">{icon('insert')}</button>
            <input id="layer-upload" ref={node => picker = node} onChange={() => page.upload(picker, {center: true})} type="file" accept="image/*" hidden/>
            <Tool page={page} name="eraser" label="Eraser" keys="E 0"/>
            <button type="button" data-panel="more" aria-expanded="false" aria-label="More tools" title="More tools">
                <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                    <path d="M5 12h.1M12 12h.1M19 12h.1" style={{strokeWidth: 3.5}}/>
                </svg>
            </button>
        </>
    )
}

function Footer() {
    return (
        <footer>
            <div className="view-controls">
                <aside className="minimap" id="minimap" aria-label="Canvas overview" hidden/>
                <div className="canvas-zoom" role="group" aria-label="Zoom"/>
                <div className="history" role="group" aria-label="History"/>
            </div>
            <div className="canvas-hw" hidden/>
        </footer>
    )
}

export function App() {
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
                    <div className="content" id="id-canvas-area">
                        <div id="id-canvas-wrapper">
                            <canvas tabIndex={0} aria-label="Drawing canvas" aria-haspopup="menu" className="editor edit canvas-area" id="id-canvas" width="1000" height="800"></canvas>
                            <div id="text-overlay"/>
                        </div>
                    </div>
                    <div id="onboarding"/>
                </section>
                <Footer/>
                <section className="right" id="properties">
                    <div className="attr-container"/>
                </section>
            </main>
        </>
    )
}

function Toolbar({page}) {
    return (
        <>
            <div className="file-actions"/>
            <div className="mobile-panels" role="group" aria-label="Panels">
                <button type="button" data-panel="canvases" aria-controls="canvases" aria-expanded="false" aria-label="Canvases and layers" title="Canvases and layers">
                    <svg className="icon" viewBox="0 0 24 24" aria-hidden="true">
                        <path d="M2 7l10-5 10 5-10 5zM2 12l10 5 10-5M2 17l10 5 10-5"/>
                    </svg>
                </button>
                <button type="button" data-panel="properties" data-icon="settings" aria-controls="properties" aria-expanded="false" aria-label="Properties" title="Properties">{icon('settings')}</button>
            </div>
            <div className="tools" role="group" aria-label="Drawing tools"/>
            <div className="commands" role="group" aria-label="Workspace">
                <button type="button" onClick={() => page.downloadImages()} data-value="action.downloadImagesButton" className="primary" aria-label="Export all" title="Export all">
                    <i data-icon="download">{icon('download')}</i><span>Export all</span>
                </button>
                <button type="button" data-focus-mode onClick={event => page.toggleFocus(event.currentTarget)} data-icon="focus" className="command" aria-label="Focus mode" title="Focus mode" aria-pressed="false">{icon('focus')}</button>
            </div>
        </>
    )
}

class ZoomMenu extends CommandMenu {
    inline = compact

    render({page}) {
        return (
            <>
                <button type="button" data-zoom-menu aria-controls="zoom-options" title="Zoom" {...this.triggerProps}>{Math.round(config.zoom.value)}%</button>
                <section id="zoom-options" role="group" aria-label="Zoom controls" {...this.menuProps}>
                    <ZoomOptions page={page}/>
                </section>
                <button type="button" data-minimap data-icon="map" aria-label="Minimap" aria-pressed="false" title="Minimap">{icon('map')}</button>
            </>
        )
    }
}

function ZoomOptions({page}) {
    const change = ({target}) => {
        if (target.valueAsNumber >= 1) {
            page.viewport.zoomAt(target.valueAsNumber)
        }
    }

    return (
        <>
            <button type="button" className="command" data-zoom="out" onClick={() => page.viewport.step(.8)} title="Zoom out" aria-label="Zoom out"><i data-icon="minus">{icon('minus')}</i><span>Zoom out</span></button>
            <label><input value={config.zoom.value} min="1" max="1600" aria-label="Zoom percentage" className="zoom-input" type="number" onInput={change} onChange={event => event.target.value = config.zoom.value}/>%</label>
            <button type="button" className="command" data-zoom="in" onClick={() => page.viewport.step(1.25)} title="Zoom in" aria-label="Zoom in"><i data-icon="plus">{icon('plus')}</i><span>Zoom in</span></button>
            <button type="button" className="command" data-value="action.fit" onClick={() => page.viewport.fit()} aria-keyshortcuts="Shift+1">Fit<kbd aria-hidden="true">⇧1</kbd></button>
            <button type="button" className="command" data-zoom-selection disabled={!page.shapeControl.selection.items.size} onClick={() => page.viewport.fit(true)} aria-keyshortcuts="Shift+2">Zoom to selection<kbd aria-hidden="true">⇧2</kbd></button>
            <button type="button" className="command" data-zoom-reset onClick={() => page.viewport.zoomAt(100)} aria-keyshortcuts="Shift+0">Reset zoom<kbd aria-hidden="true">⇧0</kbd></button>
        </>
    )
}

function CanvasSize({page}) {
    const resize = ({target}) => {
        if (Number.isFinite(target.valueAsNumber) && target.validity.valid) {
            page.panel[target.dataset.prop] = target.valueAsNumber
            page.optimizer.requestDraw()
        }
    }

    const reset = ({target}) => target.value = page.panel[target.dataset.prop]
    return (
        <>
            Size
            <input className="canvas-hw-input" type="number" min="1" aria-label="Canvas width" data-prop="width" onInput={resize} onChange={reset}/> ×
            <input className="canvas-hw-input" type="number" min="1" aria-label="Canvas height" data-prop="height" onInput={resize} onChange={reset}/> px
        </>
    )
}

export function mountControls(page) {
    const mount = (name, selector, view) => {
        const root = createRoot(document.querySelector(selector))
        page.scene.bindComponent(name, root)
        root.render(view)
        return root
    }

    mount('toolbar', '.toolbar', <Toolbar page={page}/>)
    const menu = page.scene.bindComponent('menu', new FileMenu()).mount(document.querySelector('.file-actions'), {page})
    const zoom = page.scene.bindComponent('zoom', new ZoomMenu()).mount(document.querySelector('.canvas-zoom'), {page})
    mount('canvasSize', '.canvas-hw', <CanvasSize page={page}/>)
    const tools = mount('tools', '.tools', <Tools page={page}/>)
    return {
        tools: () => tools.render(<Tools page={page}/>),
        menu: () => menu.buildWith({page}),
        zoom: () => zoom.buildWith({page}),
    }
}
