const {merge} = require('webpack-merge')
const common = require("./webpack.common.js")

module.exports = merge(common, {
  mode: 'production',
  // Default Terser minification currently produces a silent blank popup/history page.
  // Keep production mode (React production build) while leaving the bundles executable.
  optimization: {
    minimize: false,
  },
})