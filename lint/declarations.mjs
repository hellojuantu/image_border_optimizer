const dimensionPairs = new Set(['u,v', 'w,h', 'width,height', 'left,top', 'right,bottom'])

function coordinatePair([first, second]) {
    const x = first.id.name
    const y = second.id.name
    if (dimensionPairs.has([x, y].join(','))) {
        return true
    }

    const axis = x?.match(/^([a-z]?)x(\d*)$/) || x?.match(/^(.*)X(\d*)$/)
    if (!axis) {
        return false
    }

    const [, prefix, index] = axis
    return y === prefix + 'y' + index || y === prefix + 'Y' + index
}

function simpleValue(node) {
    if (!node) {
        return false
    }

    switch (node.type) {
        case 'Identifier':
        case 'Literal':
        case 'ThisExpression':
            return true
        case 'MemberExpression':
            return !node.computed && simpleValue(node.object)
        case 'UnaryExpression':
            return ['+', '-'].includes(node.operator) && simpleValue(node.argument)
        case 'BinaryExpression':
            return ['+', '-', '*', '/'].includes(node.operator) && simpleValue(node.left) && simpleValue(node.right)
        default:
            return false
    }
}

export const separateDeclarations = {
    meta: {
        type: 'layout',
        messages: {
            split: 'Declare each variable separately. Only simple coordinate pairs can share a line.',
        },
    },
    create(context) {
        return {
            VariableDeclaration(node) {
                const {declarations, loc, parent} = node
                if (declarations.length < 2 || parent.type === 'ForStatement') {
                    return
                }

                const short = loc.start.line === loc.end.line && loc.end.column - loc.start.column <= 80
                if (short && declarations.length === 2 && coordinatePair(declarations) && declarations.every(d => simpleValue(d.init))) {
                    return
                }

                context.report({node, messageId: 'split'})
            },
        }
    },
}
