// Ad-hoc signs the app after packing. With no signature at all, Apple Silicon Macs say
// "ThorSport is damaged and can't be opened". Ad-hoc signed, it opens after System Settings → Privacy & Security → Open Anyway (macOS 15+).
const { execFileSync } = require('child_process');
const path = require('path');
exports.default = async (ctx) => {
  if (ctx.electronPlatformName !== 'darwin') return;
  const app = path.join(ctx.appOutDir, ctx.packager.appInfo.productFilename + '.app');
  execFileSync('codesign', ['--force', '--deep', '--sign', '-', app], { stdio: 'inherit' });
  execFileSync('codesign', ['--verify', '--deep', '--strict', '--verbose=2', app], { stdio: 'inherit' });
};
