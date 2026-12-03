/**
 * Build config for electron renderer process
 */
const path = require('path');
const { merge } = require('webpack-merge');
const MiniCssExtractPlugin = require('mini-css-extract-plugin');
const baseConfig = require('./webpack.config.base');
const styleRules = require('./webpack.config.styles');

module.exports = merge(baseConfig, {
  devtool: 'source-map',
  mode: 'production',
  target: 'electron-renderer',
  entry: './app/index',

  output: {
    path: path.join(__dirname, 'app/dist'),
    publicPath: './',
    filename: 'renderer.prod.js',
    assetModuleFilename: '[name].[contenthash:8][ext]'
  },

  module: {
    rules: styleRules(MiniCssExtractPlugin.loader)
  },

  performance: { hints: false },

  plugins: [new MiniCssExtractPlugin({ filename: 'style.css' })]
});
