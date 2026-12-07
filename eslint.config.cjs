const globals = require('globals');

module.exports = [
  { ignores: ['reports/**', 'coverage/**', '.nyc_output/**', '.stryker-tmp/**', 'tools-cache/**'] },
  {
    files: ['**/*.{cjs,js,mjs}'],
    languageOptions: { globals: { ...globals.node, ...globals.browser, ...globals.jasmine } },
    rules: {
      'no-undef': 'error',
      'no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'no-unreachable': 'error',
      'no-use-before-define': ['error', { functions: false }],
      'no-constant-binary-expression': 'error',
      'no-dupe-keys': 'error',
      'no-fallthrough': 'error',
      'no-async-promise-executor': 'error',
      'no-sparse-arrays': 'error',
      'no-unsafe-finally': 'error',
      eqeqeq: 'error'
    }
  }
];
