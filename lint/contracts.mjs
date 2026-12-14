import {resolve} from 'node:path'
import ts from 'typescript'

const options = {
    allowJs: true,
    strictNullChecks: true,
    noUncheckedIndexedAccess: true,
    target: ts.ScriptTarget.ESNext,
    module: ts.ModuleKind.ESNext,
    moduleResolution: ts.ModuleResolutionKind.Bundler,
    jsx: ts.JsxEmit.ReactJSX,
    jsxImportSource: '@inktack/gen-optimizer',
    types: [],
}

function recordOf(checker, expression) {
    return checker.getTypeAtLocation(expression).getNonNullableType().getSymbol()?.valueDeclaration
}

const conversions = new Set(['Boolean', 'String', 'Number'])

function trackWrites(checker, node, writes) {
    if (ts.isCallExpression(node) || ts.isNewExpression(node)) {
        if (ts.isIdentifier(node.expression) && conversions.has(node.expression.text)) {
            return
        }

        for (const argument of node.arguments ?? []) {
            if (ts.isIdentifier(argument) || ts.isPropertyAccessExpression(argument)) {
                writes.add(recordOf(checker, argument))
            }
        }

        return
    }

    if (!ts.isElementAccessExpression(node) && !ts.isPropertyAccessExpression(node)) {
        return
    }

    if (!ts.isAssignmentTarget(node) && !ts.isDeleteExpression(node.parent)) {
        return
    }

    if (ts.isElementAccessExpression(node) && !ts.isStringLiteral(node.argumentExpression)) {
        writes.add(recordOf(checker, node.expression))
    } else {
        const name = ts.isPropertyAccessExpression(node) ? node.name : node.argumentExpression
        writes.add(checker.getSymbolAtLocation(name)?.valueDeclaration)
    }
}

function definitelyPresent(checker, expression, writes) {
    const type = checker.getTypeAtLocation(expression)
    if (type.flags & (ts.TypeFlags.Any | ts.TypeFlags.Unknown | ts.TypeFlags.Never) || type !== type.getNonNullableType()) {
        return false
    }

    let symbol = checker.getSymbolAtLocation(expression)
    if (symbol && symbol.flags & ts.SymbolFlags.Alias) {
        symbol = checker.getAliasedSymbol(symbol)
    }

    const declaration = symbol?.valueDeclaration
    if (!declaration || declaration.getSourceFile().isDeclarationFile || writes.has(declaration)) {
        return false
    }

    if (ts.isPropertyAssignment(declaration) && ts.isPropertyAccessExpression(expression)) {
        if (writes.has(declaration.parent) || !definitelyPresent(checker, expression.expression, writes)) {
            return false
        }
    } else if (!ts.isVariableDeclaration(declaration) || !(declaration.parent.flags & ts.NodeFlags.Const)) {
        return false
    }

    const value = declaration.initializer
    if (!value) {
        return false
    }

    return ts.isObjectLiteralExpression(value) || ts.isArrayLiteralExpression(value) || ts.isLiteralExpression(value)
        || ts.isArrowFunction(value) || ts.isFunctionExpression(value)
        || value.kind === ts.SyntaxKind.TrueKeyword || value.kind === ts.SyntaxKind.FalseKeyword
}

function isReference(checker, node) {
    while (ts.isPropertyAccessExpression(node)) {
        if (checker.getSymbolAtLocation(node)?.declarations?.some(ts.isGetAccessorDeclaration)) {
            return false
        }

        node = node.expression
    }

    return ts.isIdentifier(node) || node.kind === ts.SyntaxKind.ThisKeyword
}

function checkDuplicates(checker, node, report) {
    const operator = node.operatorToken.kind
    let {parent} = node
    while (ts.isParenthesizedExpression(parent)) {
        parent = parent.parent
    }

    if (ts.isBinaryExpression(parent) && parent.operatorToken.kind === operator) {
        return
    }

    const seen = new Set()
    function inspect(part) {
        if (ts.isParenthesizedExpression(part)) {
            inspect(part.expression)
        } else if (ts.isBinaryExpression(part) && part.operatorToken.kind === operator) {
            inspect(part.left)
            inspect(part.right)
        } else if (isReference(checker, part)) {
            const key = part.getText()
            if (seen.has(key)) {
                report(part, 'Repeated fallback ' + key)
            }

            seen.add(key)
        } else {
            seen.clear()
        }
    }

    inspect(node)
}

function trackField(checker, name, fields) {
    const node = name.parent
    const type = checker.getTypeAtLocation(node.expression).getNonNullableType()
    const record = type.getSymbol()?.valueDeclaration
    if (!record || !ts.isObjectLiteralExpression(record) || !record.properties.length || type.getStringIndexType()) {
        return
    }

    const key = name.text
    const dynamic = record.properties.some(field => !field.name || ts.isComputedPropertyName(field.name))
    if (dynamic || checker.getPropertyOfType(type, key)) {
        return
    }

    if (!fields.has(record)) {
        fields.set(record, new Map())
    }

    const missing = fields.get(record)
    if (ts.isAssignmentTarget(node)) {
        missing.set(key, null)
    } else if (!missing.has(key)) {
        missing.set(key, name)
    }
}

export function checkContracts(files) {
    const program = ts.createProgram(files, options)
    const checker = program.getTypeChecker()
    const writes = new Set()
    const fields = new Map()
    const errors = []

    function report(node, message) {
        const file = node.getSourceFile()
        const {line, character} = file.getLineAndCharacterOfPosition(node.getStart())
        errors.push(`${file.fileName}:${line + 1}:${character + 1} ${message}`)
    }

    function scanWrites(node) {
        trackWrites(checker, node, writes)
        ts.forEachChild(node, scanWrites)
    }

    function visit(node) {
        if (ts.isPropertyAccessExpression(node)) {
            trackField(checker, node.name, fields)
        } else if (ts.isElementAccessExpression(node) && ts.isStringLiteral(node.argumentExpression)) {
            trackField(checker, node.argumentExpression, fields)
        }

        if (node.questionDotToken && definitelyPresent(checker, node.expression, writes)) {
            report(node.questionDotToken, 'Unnecessary optional chain')
        }

        if (ts.isBinaryExpression(node)) {
            const operator = node.operatorToken.kind
            if (operator === ts.SyntaxKind.QuestionQuestionToken && definitelyPresent(checker, node.left, writes)) {
                report(node.operatorToken, 'Unreachable nullish fallback')
            }

            if (operator === ts.SyntaxKind.QuestionQuestionToken || operator === ts.SyntaxKind.BarBarToken) {
                checkDuplicates(checker, node, report)
            }
        }

        ts.forEachChild(node, visit)
    }

    const sources = files.map(file => program.getSourceFile(file))
    sources.forEach(scanWrites)
    sources.forEach(visit)

    for (const [record, missing] of fields) {
        if (writes.has(record)) {
            continue
        }

        for (const [key, node] of missing) {
            if (node) {
                report(node, 'Undeclared object field ' + key)
            }
        }
    }

    return errors
}

if (process.argv[1] && import.meta.filename === resolve(process.argv[1])) {
    const root = resolve(import.meta.dirname, '..')
    const files = ts.sys.readDirectory(root, ['.js', '.jsx', '.mjs', '.cjs'], undefined, ['src/**/*', 'packages/**/*'])
    const errors = checkContracts(files)
    if (errors.length) {
        console.error(errors.join('\n'))
        process.exitCode = 1
    }
}
