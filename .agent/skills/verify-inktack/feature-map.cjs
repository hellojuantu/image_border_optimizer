const {existsSync, readFileSync, readdirSync} = require('node:fs')
const {join, relative, resolve} = require('node:path')
const assert = require('node:assert/strict')

function featureMap(skill, suites) {
    const dir = relative(process.cwd(), join(skill, 'features'))
    const read = name => {
        const path = join(dir, name)
        const source = readFileSync(path, 'utf8')
        for (const [, link] of source.matchAll(/\]\(([^)]+)\)/g)) {
            if (/^https?:/.test(link)) {
                continue
            }

            const [file, anchor] = link.split('#')
            const target = file ? join(dir, file) : path
            assert.ok(existsSync(target), path + ' has a broken link to ' + link)
            if (anchor) {
                const headings = readFileSync(target, 'utf8').matchAll(/^#+ (.+)$/gm)
                const ids = Array.from(headings, ([, title]) => title.toLowerCase().replaceAll(' ', '-'))
                assert.ok(ids.includes(anchor), path + ' has a missing heading in ' + link)
            }
        }

        return source
    }

    const index = read('README.md')
    const missing = new Set(suites.map(file => resolve(file)))
    const pages = readdirSync(dir).filter(name => name.endsWith('.md') && name !== 'README.md').map(name => {
        const path = join(dir, name)
        assert.equal(index.split('](' + name + ')').length, 2, 'Link ' + path + ' once in the feature index')
        const source = read(name)
        const headings = Array.from(source.matchAll(/^## (.+)$/gm), match => match[1])
        assert.deepEqual(headings, ['Sub-features', 'How to get to it', 'Driving it', 'Gotchas'], path)
        const commands = Array.from(source.matchAll(/^```sh\n([\s\S]*?)^```$/gm), m => m[1].trim().split('\n')).flat()
        assert.ok(commands.length, 'Add a focused command in ' + path)
        for (const command of commands) {
            if (command.startsWith('node --test ')) {
                const args = command.replace(/^node --test (?:--test-name-pattern='[^']+' )?/, '')
                const tests = args.trim().split(/\s+/)
                for (const test of tests) {
                    assert.ok(test.endsWith('.test.cjs') && existsSync(test), path + ' references a missing test ' + test)
                    missing.delete(resolve(test))
                }
            } else {
                assert.ok(existsSync(command.split(' ')[0]), path + ' has an unknown command ' + command)
            }
        }

        return {path, commands}
    })

    assert.equal(missing.size, 0, 'Add focused commands for ' + [...missing].join(', '))
    return pages
}

if (require.main === module) {
    const [dir, ...files] = process.argv.slice(2)
    console.log(JSON.stringify(featureMap(dir, files), null, 2))
}

module.exports = {featureMap}
