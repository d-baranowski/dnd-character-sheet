module.exports = api => {
  const isDev = api.env('development');
  return {
    presets: [
      ['@babel/preset-env', { targets: { node: '20' }, modules: 'commonjs' }],
      ['@babel/preset-react', { development: isDev }],
      '@babel/preset-flow'
    ],
    plugins: ['add-module-exports']
  };
};
