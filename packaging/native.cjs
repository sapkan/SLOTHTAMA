// get-windows ships build debris for other platforms. The macOS runtime
// uses only the universal helper named "main". Windows uses one N-API file.
const { createHash } = require('node:crypto');
const { execFileSync } = require('node:child_process');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const root = path.resolve(__dirname, '../node_modules/get-windows');
const pkg = path.join(root, 'package.json');
assert.equal(require(pkg).version, '10.0.0');
const bindingRoot = path.join(root, 'lib', 'binding');
const archive = 'napi-9-win32-unknown-x64.tar.gz';

async function prepare() {
  const win = process.platform === 'win32';
  if (win) {
    assert.equal(process.arch, 'x64');
    const download = await fetch(
      'https://github.com/sindresorhus/get-windows/releases/download/v10.0.0/' + archive,
      { signal: AbortSignal.timeout(60000) }
    );
    if (!download.ok) throw Error('Cannot load the published Windows binding: ' + download.status);
    const bytes = Buffer.from(await download.arrayBuffer());
    assert.equal(
      createHash('sha256').update(bytes).digest('hex'),
      '9c8a6e96ac285bad3d1f1c02b1a5b6b1777a753129ed86b09dc63e1bb1a32d5a'
    );
    const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'slothy-binding-'));
    try {
      const file = path.join(temp, archive);
      fs.writeFileSync(file, bytes);
      fs.mkdirSync(bindingRoot, { recursive: true });
      execFileSync('tar', [
        '-xzf',
        file,
        '-C',
        bindingRoot,
        'napi-9-win32-unknown-x64/node-get-windows.node',
      ]);
      const addon = require(require('@mapbox/node-pre-gyp').find(pkg));
      assert.equal(typeof addon.getOpenWindows, 'function');
    } finally {
      fs.rmSync(temp, { recursive: true, force: true });
    }
  }
  if (process.platform === 'darwin') fs.accessSync(path.join(root, 'main'), fs.constants.X_OK);
  // Only trim the disposable install in the packaging workflow.
  if (process.env.GITHUB_ACTIONS === 'true') {
    fs.rmSync(path.join(root, 'build-tmp-napi-v9'), { recursive: true, force: true });
    if (fs.existsSync(bindingRoot))
      for (const dir of fs.readdirSync(bindingRoot)) {
        if (!win || dir !== 'napi-9-win32-unknown-x64')
          fs.rmSync(path.join(bindingRoot, dir), { recursive: true, force: true });
      }
  }
  console.log('Checked get-windows for ' + process.platform + '-' + process.arch);
}
prepare().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
