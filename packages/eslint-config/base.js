module.exports = {
  root: false,
  env: {
    es2022: true,
    node: true,
  },
  rules: {
    'no-console': ['warn', { allow: ['warn', 'error'] }],
    'no-unused-vars': 'off',
  },
};
