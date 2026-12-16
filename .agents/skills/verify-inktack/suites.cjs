const {existsSync, readdirSync} = require('node:fs')
const {execFileSync} = require('node:child_process')

const groups = {
    welcome: ['welcome', 'welcome_layout', 'examples'],
    board: ['editor', 'keyed_layers', 'board_file', 'draft_tabs', 'startup', 'activity', 'teardown'],
    history: ['history', 'history_navigation', 'width_commit', 'pending_paste', 'commit'],
    navigation: ['viewport', 'minimap', 'zoom_menu', 'edges', 'find', 'focus', 'file_menu', 'pending_paste'],
    drawing: ['drawing', 'tool_lifecycle', 'canvas_frames', 'line_caps', 'eraser', 'alt_drag', 'transform',
        'selection_click', 'shift_marquee', 'shift_recompute', 'visible_ink', 'round_outline', 'mirror_resize'],
    guides: ['smart_guides', 'guide_drag', 'arrow_gestures', 'arrow_modifier', 'arrow_anchors', 'diamond_contact', 'arrow_route', 'connectors',
        'same_target_route', 'arrow_stacking', 'binding_occlusion', 'selection_route', 'group_arrow_order', 'round_outline'],
    text: ['text_editing', 'text_next_drag', 'typography', 'text_alignment', 'shape_label', 'arrow_labels', 'arrow_label_gap'],
    properties: ['selection_style', 'selection_route', 'style_clipboard', 'color_focus', 'color_navigation', 'width_commit', 'board'],
    layers: ['keyed_layers', 'lock', 'alignment', 'group_editing', 'group_resize', 'nested_groups', 'context_menu', 'pending_paste',
        'selection_click', 'shift_marquee', 'group_arrow_order', 'arrow_stacking', 'layer_output', 'overlap_menu'],
    rotation: ['rotation', 'rotation_axis', 'rotation_storage', 'rotated_hits', 'rotated_bindings', 'round_outline', 'mirror_resize', 'shift_recompute'],
    import: ['image_entry', 'clipboard', 'pending_paste', 'context_menu', 'editor'],
    images: ['image_board', 'image_properties', 'mirrored_image', 'mirror_resize', 'crop'],
    settings: ['choice', 'dialog_lifecycle', 'theme', 'file_menu', 'editor', 'context_menu', 'board'],
    mobile: ['mobile', 'compact_controls', 'touch', 'touch_transition', 'text_next_drag', 'crop', 'welcome_layout'],
    export: ['export_image', 'layer_output', 'commit', 'editor', 'find', 'context_menu'],
    svg: ['export_svg', 'layer_output', 'export_svg_image', 'export_svg_paths', 'svg_text_fidelity', 'visible_ink'],
}

const journeys = {
    gallery: ['gallery'],
    workflows: ['workflows', 'crop', 'drive'],
    board: ['open-board', 'draft-recovery'],
    history: ['history-limit'],
    guides: ['geometry', 'label-position'],
    drawing: ['geometry'],
    text: ['label-position'],
    layers: ['menu-target'],
    navigation: ['find-visibility'],
    settings: ['shortcut-focus'],
    properties: ['style-transfer'],
    import: ['import-crop', 'menu-target'],
    images: ['import-crop'],
    mobile: ['touch-properties', 'crop'],
}

function suites() {
    const all = Object.fromEntries(Object.entries(groups).map(([name, tests]) =>
        [name, tests.map(test => 'test/' + test + '.test.cjs')]))

    const skill = '.agents/skills/verify-inktack/'
    const readme = '.agents/skills/editor-ui/readme.test.cjs'
    all.layout = ['.agents/skills/editor-ui/layout.test.cjs', readme]
    for (const [group, tests] of Object.entries(journeys)) {
        all[group] = [...(all[group] ?? []), ...tests.map(name => skill + name + '.test.cjs')]
    }

    all.gallery.push(readme)

    const mapped = new Set(Object.values(all).flat())
    const missing = ['test/', skill, '.agents/skills/editor-ui/'].flatMap(dir =>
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
