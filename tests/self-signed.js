const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

/** Throwaway key and certificate for a local https server. */
module.exports = function selfSigned() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sidekick-cert-'));
  try {
    execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '2', '-subj', '/CN=localhost',
      '-keyout', path.join(dir, 'key'), '-out', path.join(dir, 'cert')], { stdio: 'ignore' });
    return { key: fs.readFileSync(path.join(dir, 'key')), cert: fs.readFileSync(path.join(dir, 'cert')) };
  } finally {
    fs.rmSync(dir, { recursive: true });
  }
};
