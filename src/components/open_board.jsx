import {openDialog} from './dialog'
import {icon} from './icons'

export function confirmOpenBoard(signal, chooseFile, saveCopy) {
    openDialog('Open board', 'Open board', chooseFile, {
        signal,
        compact: true,
        destructive: true,
        children: <>
            <p>Opening a board will <strong>replace your current drawing</strong>. You can save a copy first.</p>
            <button className="save-copy" type="button" onClick={saveCopy}>{icon('save')}Save a copy</button>
        </>,
    }).show()
}
