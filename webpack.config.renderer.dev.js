/**
 * Dev config for the electron renderer process. `pnpm dev` serves the renderer
 * bundle from webpack-dev-server (live reload) and starts the main process
 * against it once the server is listening.
 */
const { spawn } = require('child_process');
const { merge } = require('webpack-merge');
const baseConfig = require('./webpack.config.base');
const styleRules = require('./webpack.config.styles');

const port = process.env.PORT || 1212;

module.exports = merge(baseConfig, {
  devtool: 'inline-source-map',
  mode: 'development',
  target: 'electron-renderer',
  entry: './app/index',

  output: {
    publicPath: `http://localhost:${port}/dist/`,
    filename: 'renderer.dev.js'
  },

  module: {
    rules: styleRules('style-loader')
  },

  node: {
    __dirname: false,
    __filename: false
  },

  devServer: {
    port,
    hot: false,
    liveReload: true,
    compress: true,
    headers: { 'Access-Control-Allow-Origin': '*' },
    static: false,
    devMiddleware: { stats: 'errors-only' },
    client: { overlay: false },
    onListening() {
      if (process.env.START_HOT) {
        console.log('Starting Main Process...');
        spawn('pnpm', ['start-main-dev'], {
          shell: true,
          env: process.env,
          stdio: 'inherit'
        })
          .on('close', code => process.exit(code))
          .on('error', spawnError => console.error(spawnError));
      }
    }
  }
});
