import release from './release'
import systems from './systems'
import planning from './planning'
import design from './design'
import data from './data'

const sections = {Planning: [release, ...planning], Design: design, Systems: systems, Data: data}
export const examples = Object.entries(sections).flatMap(([section, entries]) =>
    entries.map(entry => ({...entry, section})))
