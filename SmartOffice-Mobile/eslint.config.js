const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');
module.exports = defineConfig([expoConfig, { ignores: ['dist/**', 'artifacts/**', 'test-results/**', 'playwright-report/**'] }, { files: ['**/*.js'], rules: { 'import/order': 'off' } }]);
