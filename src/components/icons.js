const paths = {
    select: 'M4 3l16 10-7 1.5-3 6.5z',
    pen: 'M4 20l4.2-1 12-12a2.8 2.8 0 0 0-4-4l-12 12L3 21z M14 5l5 5',
    text: 'M4 8V4h16v4M12 4v16m-4 0h8',
    rect: 'M3 5h18v14H3z',
    arrow: 'M4 20L20 4M8 4h12v12',
    circle: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
    line: 'M4 20L20 4',
    open: 'M3 19V5h7l2 3h8v3M3 19l3-8h16l-3 8H3z',
    plus: 'M4 12h16M12 4v16',
    paste: 'M8 5H5v16h14V5h-3M8 3h8v4H8zM9 12h6M9 16h4',
    clear: 'M3 14L14 3l7 7-10 10H9zM8 9l7 7M9 20h12',
    settings: 'M3 7h3m6 0h9M3 17h9m6 0h3M6 7a3 3 0 1 1 6 0 3 3 0 1 1-6 0M12 17a3 3 0 1 1 6 0 3 3 0 1 1-6 0',
    download: 'M12 3v12m-5-5 5 5 5-5M4 16v4h16v-4',
    copy: 'M8 8h12v13H8zM4 16V3h12',
    delete: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
    image: 'M3 4h18v16H3zM3 16l5-5 6 6 3-3 4 4M15 9h1',
    grip: 'M9 6h.1M15 6h.1M9 12h.1M15 12h.1M9 18h.1M15 18h.1',
    up: 'M6 15l6-6 6 6',
    down: 'M6 9l6 6 6-6',
}

export function icon(name) {
    return `<svg class="icon" aria-hidden="true" viewBox="0 0 24 24"><path d="${paths[name]}"/></svg>`
}
