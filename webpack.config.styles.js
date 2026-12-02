/**
 * Style and asset rules shared by the renderer configs.
 * `*.global.(s)css` is global CSS; every other .css/.scss file is a CSS module.
 */
const cssLoader = modules => ({
  loader: 'css-loader',
  options: {
    importLoaders: 1,
    // Leave root-relative and remote url()s alone, as css-loader 0.28 did
    url: { filter: url => !/^(\/|https?:|data:)/.test(url) },
    modules: modules
      ? {
          namedExport: false,
          exportLocalsConvention: 'as-is',
          localIdentName: '[name]__[local]__[hash:base64:5]'
        }
      : false
  }
});

const sassLoader = {
  loader: 'sass-loader',
  options: {
    sassOptions: { quietDeps: true, silenceDeprecations: ['import'] }
  }
};

module.exports = styleLoader => [
  { test: /\.global\.css$/, use: [styleLoader, cssLoader(false)] },
  { test: /^((?!\.global).)*\.css$/, use: [styleLoader, cssLoader(true)] },
  {
    test: /\.global\.(scss|sass)$/,
    use: [styleLoader, cssLoader(false), sassLoader]
  },
  {
    test: /^((?!\.global).)*\.(scss|sass)$/,
    use: [styleLoader, cssLoader(true), sassLoader]
  },
  {
    test: /\.(woff2?|ttf|eot|otf|svg|ico|gif|png|jpe?g|webp)(\?.*)?$/,
    type: 'asset',
    parser: { dataUrlCondition: { maxSize: 10000 } }
  }
];
