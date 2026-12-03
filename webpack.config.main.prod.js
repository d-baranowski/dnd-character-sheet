/**
 * Webpack config for production electron main process
 */
const path = require('path');
const webpack = require('webpack');
const { merge } = require('webpack-merge');
const baseConfig = require('./webpack.config.base');

module.exports = merge(baseConfig, {
  devtool: 'source-map',
  mode: 'production',
  target: 'electron-main',
  entry: './app/main.dev',

  output: {
    path: path.join(__dirname, 'app'),
    filename: 'main.prod.js'
  },

  optimization: {
    minimize: false
  },

  plugins: [
    new webpack.EnvironmentPlugin({
      NODE_ENV: 'production',
      DEBUG_PROD: 'false'
    })
  ],

  /**
   * Disables webpack processing of __dirname and __filename.
   * If you run the bundle in node.js it falls back to these values of node.js.
   */
  node: {
    __dirname: false,
    __filename: false
  }
});
