const {existsSync, readdirSync} = require('node:fs')
const {execFileSync} = require('node:child_process')

const groups = {
    welcome: ['welcome', 'welcome_layout', 'examples'],
    canvases: ['editor', 'keyed_layers', 'board_file', 'draft_tabs', 'startup', 'activity', 'teardown'],
    history: ['history', 'history_navigation', 'width_commit', 'pending_paste', 'commit'],
    navigation: ['viewport', 'minimap', 'zoom_menu', 'edges', 'find', 'focus', 'file_menu', 'pending_paste'],
    drawing: ['drawing', 'tool_lifecycle', 'canvas_frames', 'eraser', 'alt_drag', 'transform'],
    guides: ['smart_guides', 'guide_drag', 'arrow_gestures', 'arrow_modifier', 'connectors'],
    text: ['text_editing', 'typography', 'text_alignment', 'shape_label', 'arrow_labels', 'arrow_label_gap'],
    properties: ['selection_style', 'style_clipboard', 'color_focus', 'width_commit', 'board'],
    layers: ['keyed_layers', 'lock', 'alignment', 'group_editing', 'group_resize', 'nested_groups', 'context_menu', 'pending_paste'],
    rotation: ['rotation', 'rotation_storage', 'rotated_hits', 'rotated_bindings'],
    import: ['image_entry', 'clipboard', 'pending_paste', 'context_menu', 'editor'],
    images: ['image_board', 'image_properties', 'mirrored_image', 'crop'],
    settings: ['choice', 'theme', 'file_menu', 'editor', 'context_menu', 'board'],
    mobile: ['mobile', 'touch', 'crop', 'welcome_layout'],
    export: ['export_image', 'export_batch', 'commit', 'editor', 'find', 'context_menu'],
    svg: ['export_svg', 'export_svg_image', 'export_svg_paths', 'svg_text_fidelity'],
}

function suites() {
    const all = Object.fromEntries(Object.entries(groups).map(([name, tests]) =>
        [name, tests.map(test => 'test/' + test + '.test.cjs')]))
    const skill = '.agent/skills/verify-inktack/'
    all.layout = ['.agent/skills/editor-ui/layout.test.cjs']
    all.gallery = [skill + 'gallery.test.cjs']
    all.workflows = [skill + 'workflows.test.cjs', skill + 'crop.test.cjs']
    const mapped = new Set(Object.values(all).flat())
    const missing = ['test/', skill, '.agent/skills/editor-ui/'].flatMap(dir =>
        readdirSync(dir).filter(file => file.endsWith('.test.cjs')).map(file => dir + file))
        .filter(file => !file.startsWith('test/gen_') && file !== 'test/block_spacing.test.cjs' && !mapped.has(file))
    if (missing.length) {
        throw new Error('Add the unmapped editor suites to suites.cjs and the feature map: ' + missing.join(', '))
    }

    const stale = [...mapped].filter(file => !existsSync(file))
    if (stale.length) {
        throw new Error('Update missing paths in suites.cjs: ' + stale.join(', '))
    }

    return all
}

function run(names) {
    const all = suites()
    names ??= Object.keys(all)
    if (!names.length || names.some(name => !Object.hasOwn(all, name))) {
        throw new Error('Choose one or more groups from check.cjs list: ' + Object.keys(all).join(', '))
    }

    const files = new Set(names.flatMap(name => all[name]))
    execFileSync(process.execPath, ['--test', '--test-concurrency=2', ...files], {stdio: 'inherit'})
}

module.exports = {suites, run}
