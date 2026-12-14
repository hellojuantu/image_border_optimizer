const paths = {
    find: 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0Zm-2 5 6 6',
    help: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M9 9a3 3 0 1 1 4.5 2.6Q12 12.5 12 14m0 3v.1',
    examples: 'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
    home: 'M3 10l9-7 9 7v11h-7v-7h-4v7H3z',
    external: 'M14 4h6v6m0-6L10 14m0-9H5a1 1 0 0 0-1 1v13a1 1 0 0 0 1 1h13a1 1 0 0 0 1-1v-5',
    map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15',
    menu: 'M4 6h16M4 12h16M4 18h16',
    lock: 'M7 10h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM8 10V7a4 4 0 0 1 8 0v3m-4 5v1',
    unlock: 'M7 10h10a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2ZM8 10V7a4 4 0 0 1 8 0m-4 8v1',
    insert: 'M5 4h14a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2ZM3 17l5-5 5 5 3-3 5 5M16 9a1.5 1.5 0 1 1-3 0 1.5 1.5 0 1 1 3 0',
    hand: 'M7.5 13V6a1.5 1.5 0 0 1 3 0v5-7a1.5 1.5 0 0 1 3 0v7-6a1.5 1.5 0 0 1 3 0v7-4a1.5 1.5 0 0 1 3 0v6.5a7 7 0 0 1-7 7h-.3a7 7 0 0 1-5.7-3L3 13a1.8 1.8 0 0 1 3-2.1L7.5 13Z',
    diamond: 'M10.6 3.4a2 2 0 0 1 2.8 0l7.2 7.2a2 2 0 0 1 0 2.8l-7.2 7.2a2 2 0 0 1-2.8 0l-7.2-7.2a2 2 0 0 1 0-2.8Z',
    select: 'M5 4l14 6-6 2-2 6zM13 12l6 7',
    pen: 'M4 20l1-5L16 4a2.8 2.8 0 0 1 4 4L9 19zM14 6l4 4',
    text: 'M4 8V4h16v4M12 4v16m-4 0h8',
    rect: 'M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2Z',
    arrow: 'M3 12h18m-7-6 7 6-7 6',
    circle: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
    line: 'M4 12h16',
    open: 'M3 19V5h7l2 3h8v3M3 19l3-8h16l-3 8H3z',
    plus: 'M4 12h16M12 4v16',
    paste: 'M8 5H5v16h14V5h-3M8 3h8v4H8zM9 12h6M9 16h4',
    clear: 'M3 4h18v16H3z M9 9l6 6M15 9l-6 6',
    undo: 'M9 5 3 11l6 6M3 11h11a7 7 0 0 1 7 7',
    redo: 'M15 5l6 6-6 6m6-6H10a7 7 0 0 0-7 7',
    infinity: 'M12 12C10 9 8.5 7 6 7a5 5 0 0 0 0 10c5 0 7-10 12-10a5 5 0 0 1 0 10c-2.5 0-4-2-6-5z',
    fit: 'M3 8V5a2 2 0 0 1 2-2h3m7 0h3a2 2 0 0 1 2 2v3M3 15v3a2 2 0 0 0 2 2h3M17 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-1 3 5 5',
    selection: 'M3 6V4a1 1 0 0 1 1-1h2m4 0h2m4 0h2a1 1 0 0 1 1 1v2M3 10v2m0 4v2a1 1 0 0 0 1 1h2M17 13a4 4 0 1 1-8 0 4 4 0 0 1 8 0Zm-1 3 5 5',
    reset: 'M3 4v5h5M3 9a7.5 7.5 0 1 1 1.3 6M16 16l5 5',
    minus: 'M4 12h16',
    eraser: 'M4 16a2 2 0 0 1 0-3L13 4a2 2 0 0 1 3 0l4 4a2 2 0 0 1 0 3l-9 9H8zM8 9l7 7M9 20h12',
    settings: 'M3 7h3m6 0h9M3 17h9m6 0h3M6 7a3 3 0 1 1 6 0 3 3 0 1 1-6 0M12 17a3 3 0 1 1 6 0 3 3 0 1 1-6 0',
    save: 'M4 3h12l5 5v13H3V3zM8 3v6h8V3M7 21v-8h10v8',
    download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
    copy: 'M8 8h12v13H8zM4 16V3h12',
    group: 'M3 3h5v5H3zM16 3h5v5h-5zM3 16h5v5H3zM16 16h5v5h-5zM8 5.5h8M8 18.5h8M5.5 8v8M18.5 8v8',
    ungroup: 'M3 3h11v11H3zM10 17v4h11V10h-4',
    dropper: 'm14 5 5 5M16 7l3-3a1.5 1.5 0 0 1 2 2l-3 3M14 6 4 16l-1 5 5-1 10-10',
    sharp: 'M5 19V5h14M19 9v1m0 4v1m0 4h-1m-4 0h-1m-4 0H8',
    round: 'M5 19v-3A11 11 0 0 1 16 5h3M19 9v1m0 4v1m0 4h-1m-4 0h-1m-4 0H8',
    back: 'M12 3v13m-5-5 5 5 5-5M4 21h16',
    backward: 'M12 4v16m-6-6 6 6 6-6',
    forward: 'M12 20V4m-6 6 6-6 6 6',
    front: 'M12 21V8m-5 5 5-5 5 5M4 3h16',
    link: 'M10 14l4-4M7 11l-2 2a4.24 4.24 0 0 0 6 6l2-2M17 13l2-2a4.24 4.24 0 0 0-6-6l-2 2',
    unlink: 'M7 11l-2 2a4.24 4.24 0 0 0 6 6l2-2M17 13l2-2a4.24 4.24 0 0 0-6-6l-2 2M3 3l18 18',
    crop: 'M6 3v13a2 2 0 0 0 2 2h13M3 6h13a2 2 0 0 1 2 2v13',
    delete: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    image: 'M3 4h18v16H3zM3 16l5-5 6 6 3-3 4 4M15 9h1',
    grip: 'M9 6h.1M15 6h.1M9 12h.1M15 12h.1M9 18h.1M15 18h.1',
    up: 'M6 15l6-6 6 6',
    down: 'M6 9l6 6 6-6',
}

const icons = new Map()

export function icon(name) {
    if (!icons.has(name)) {
        icons.set(name, <svg className="icon" aria-hidden="true" viewBox="0 0 24 24"><path d={paths[name]}/></svg>)
    }

    return icons.get(name)
}
