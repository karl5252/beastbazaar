const globals = require('globals');

module.exports = {
    root: true,
    extends: 'eslint:recommended',
    env: {es2022: true},
    parserOptions: {ecmaVersion: 'latest', sourceType: 'module'},
    overrides: [
        {
            // Phaser 3.55 publishes itself as window.Phaser and several files rely on that
            // instead of importing it. Phaser 3.60+ does not: see docs/TASK001-assessment.md.
            files: ['src/**/*.js'],
            globals: {...globals.browser, Phaser: 'readonly'},
        },
        {
            // Unit tests use vitest globals; browser tests also contain code run inside the page.
            files: ['tests/**/*.js'],
            globals: {...globals.node, ...globals.browser, ...globals.vitest},
        },
        {
            files: ['scripts/**/*.mjs', '*.config.js'],
            globals: {...globals.node},
        },
        {
            files: ['.eslintrc.cjs'],
            globals: {...globals.node},
            parserOptions: {sourceType: 'script'},
        },
    ],
};
