module.exports = {
  // The package specifier, not `require.resolve(...)`: an absolute path into
  // pnpm's store can no longer be attributed to @docusaurus/core by knip.
  // Babel resolves the specifier from this file's directory.
  presets: ['@docusaurus/core/lib/babel/preset'],
};
