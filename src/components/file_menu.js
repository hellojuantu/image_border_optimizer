import '../public/css/file_menu.css'

export function setupFileMenu() {
    const trigger = document.querySelector('.menu-trigger')
    const menu = document.getElementById(trigger.getAttribute('aria-controls'))
    const commands = Array.from(menu.querySelectorAll('button.command'))

    function open(index = 0) {
        menu.hidden = false
        trigger.setAttribute('aria-expanded', 'true')
        commands.at(index).focus()
    }

    function close() {
        menu.hidden = true
        trigger.setAttribute('aria-expanded', 'false')
    }

    function returnToTrigger() {
        close()
        trigger.focus({preventScroll: true})
    }

    trigger.addEventListener('click', () => {
        if (menu.hidden) {
            open()
        } else {
            close()
        }
    })

    trigger.addEventListener('keydown', event => {
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault()
            event.stopPropagation()
            open(event.key === 'ArrowUp' ? -1 : 0)
        } else if (event.key === 'Escape' && !menu.hidden) {
            event.stopPropagation()
            returnToTrigger()
        }
    })

    menu.addEventListener('keydown', event => {
        event.stopPropagation()
        const index = commands.indexOf(event.target)
        const positions = {ArrowUp: index - 1, ArrowDown: (index + 1) % commands.length, Home: 0, End: -1}
        if (event.key === 'Escape') {
            event.preventDefault()
            returnToTrigger()
        } else if (Object.hasOwn(positions, event.key)) {
            event.preventDefault()
            commands.at(positions[event.key]).focus()
        }
    })

    menu.addEventListener('click', event => {
        if (event.target.closest('button.command')) {
            returnToTrigger()
        }
    }, true)

    function dismissOutside(event) {
        if (!menu.hidden && !trigger.contains(event.target) && !menu.contains(event.target)) {
            close()
        }
    }

    document.addEventListener('pointerdown', dismissOutside, true)
    document.addEventListener('focusin', dismissOutside)
    window.addEventListener('blur', close)
    window.addEventListener('resize', close)
}
