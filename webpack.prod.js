const { merge } = require('webpack-merge');
const TerserPlugin = require('terser-webpack-plugin');
const common = require('./webpack.common.js');

module.exports = merge(common, {
  mode: 'production',
  optimization: {
    minimize: true,
    minimizer: [
      new TerserPlugin({
        terserOptions: {
          // Classic script injection can decode extension files with a
          // non-UTF-8 fallback. Keep bundles ASCII-only so lodash/MUI
          // unicode cannot become "Invalid or unexpected token".
          format: {
            ascii_only: true,
          },
        },
      }),
    ],
  },
});
