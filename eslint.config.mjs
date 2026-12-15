import stylistic from '@stylistic/eslint-plugin'
import globals from 'globals'

import {invertedPredicates, namedBooleanArguments} from './lint/booleans.mjs'
import {readableCalls} from './lint/calls.mjs'
import {separateDeclarations} from './lint/declarations.mjs'
import {groupedImports} from './lint/imports.mjs'
import {testMatrix} from './lint/test-matrix.mjs'

const simpleTernary = {
    meta: {
        type: 'suggestion',
        messages: {
            branch: 'Keep a ternary to one simple line of at most 90 characters. Use an if statement or extract a named condition.',
        },
    },
    create(context) {
        const reported = new WeakSet()
        function report(node) {
            if (!reported.has(node)) {
                reported.add(node)
                context.report({node, messageId: 'branch'})
            }
        }

        return {
            ConditionalExpression(node) {
                const {start, end} = node.loc
                if (start.line !== end.line || end.column - start.column > 90) {
                    report(node)
                }
            },
            'ConditionalExpression ConditionalExpression': report,
            'ConditionalExpression:has(.test BinaryExpression)': report,
            'ConditionalExpression:has(:matches(LogicalExpression, AssignmentExpression, UpdateExpression, SequenceExpression))': report,
        }
    },
}

export default [
    {ignores: ['.cache/**', 'dist/**', 'src/public/**']},
    {
        files: ['**/*.{js,jsx,cjs,mjs}'],
        plugins: {
            '@stylistic': stylistic,
            inktack: {
                rules: {
                    'test-matrix': testMatrix,
                    'simple-ternary': simpleTernary,
                    'readable-calls': readableCalls,
                    'named-boolean-arguments': namedBooleanArguments,
                    'inverted-predicates': invertedPredicates,
                    'grouped-imports': groupedImports,
                    'separate-declarations': separateDeclarations,
                },
            },
        },
        rules: {
            'inktack/simple-ternary': 'error',
            'no-unsafe-optional-chaining': 'error',
            'no-constant-binary-expression': 'error',
            'no-unneeded-ternary': 'error',
            curly: ['error', 'all'],
            'no-debugger': 'error',
            'no-empty': 'error',
            'no-duplicate-imports': 'error',
            'no-undef': 'error',
            'no-dupe-keys': 'error',
            'no-unreachable': 'error',
            'use-isnan': 'error',
            'no-unused-vars': ['error', {args: 'all', argsIgnorePattern: '^_', caughtErrors: 'none', ignoreRestSiblings: true}],
            'no-unused-private-class-members': 'error',
            'no-useless-assignment': 'error',
            'no-useless-catch': 'error',
            'preserve-caught-error': 'error',
            'no-throw-literal': 'error',
            'no-var': 'error',
            'prefer-const': ['error', {destructuring: 'all'}],
            'no-dupe-else-if': 'error',
            'no-else-return': 'error',
            '@stylistic/no-multiple-empty-lines': ['error', {max: 1, maxBOF: 0, maxEOF: 0}],
            '@stylistic/lines-between-class-members': ['error', 'always', {exceptAfterSingleLine: true}],
            '@stylistic/dot-location': ['error', 'property'],
            '@stylistic/quotes': ['error', 'single', {avoidEscape: true}],
            '@stylistic/jsx-quotes': ['error', 'prefer-double'],
            '@stylistic/list-style': ['error', {
                overrides: {
                    '()': 'off',
                    '[]': 'off',
                    '<>': 'off',
                    '{}': {singleLine: {spacing: 'never'}},
                },
            }],
            '@stylistic/comma-dangle': ['error', {objects: 'always-multiline', arrays: 'always-multiline'}],
            '@stylistic/no-mixed-operators': ['error', {groups: [['&&', '||']]}],
            '@stylistic/indent': ['error', 4, {SwitchCase: 1}],
            '@stylistic/arrow-spacing': 'error',
            '@stylistic/brace-style': ['error', '1tbs'],
            '@stylistic/key-spacing': 'error',
            '@stylistic/space-infix-ops': 'error',
            '@stylistic/no-trailing-spaces': 'error',
            '@stylistic/eol-last': ['error', 'always'],
            '@stylistic/padding-line-between-statements': ['error', {
                blankLine: 'always',
                prev: ['if', 'try', 'multiline-block-like', 'multiline-expression', 'multiline-const', 'multiline-let', 'multiline-var'],
                next: '*',
            }],
            '@stylistic/comma-spacing': 'error',
            '@stylistic/keyword-spacing': 'error',
            '@stylistic/space-before-blocks': 'error',
            '@stylistic/semi': ['error', 'never'],
        },
    },
    {
        files: ['src/**/*.{js,jsx}', 'packages/**/*.js'],
        rules: {
            'no-console': 'error',
            'max-depth': ['error', 4],
            'inktack/readable-calls': 'error',
            'inktack/named-boolean-arguments': 'error',
            'inktack/grouped-imports': 'error',
            'inktack/separate-declarations': 'error',
        },
        languageOptions: {globals: globals.browser, parserOptions: {ecmaFeatures: {jsx: true}}},
    },
    {
        files: ['src/components/**/*.{js,jsx}', 'src/**/*.jsx'],
        rules: {
            'no-restricted-syntax': ['error', {
                selector: 'AssignmentExpression[left.property.name=/^(innerHTML|outerHTML|onclick)$/]',
                message: 'Use JSX children and event props.',
            }, {
                selector: 'CallExpression[callee.property.name=/^(createElement|createElementNS|insertAdjacentHTML)$/]',
                message: 'Render JSX with GenOptimizer.',
            }],
        },
    },
    {
        files: ['**/*.mjs'],
        languageOptions: {globals: globals.node},
    },
    {
        files: ['webpack.*.js', '**/*.cjs'],
        rules: {'inktack/test-matrix': 'error'},
        languageOptions: {sourceType: 'commonjs', globals: {...globals.node, ...globals.browser}},
    },
]
