/** The lite edition is tested as built, so build before the suite. */
module.exports = () => {
  require('child_process').execFileSync('node', [require('path').join(__dirname, '..', 'scripts', 'build.js')]);
};
