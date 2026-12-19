import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';

// GitHub Pages builds on push. This optional local preview uses the same engine.
const env = { ...process.env, PAGES_REPO_NWO: 'SevenTianyu/SevenTianyu.github.io', JEKYLL_ENV: 'production' };
const gem = spawnSync('github-pages', ['build', '--source', '.', '--destination', 'dist'], { env, stdio: 'inherit' });
if (gem.error?.code === 'ENOENT') {
  const image = 'ghcr.io/actions/jekyll-build-pages:v1.0.13';
  const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  const id = docker('create', '--network', 'none', '-v', process.cwd() + ':/site:ro',
    '-e', 'PAGES_REPO_NWO=' + env.PAGES_REPO_NWO, '-e', 'JEKYLL_ENV=production',
    '--entrypoint', 'github-pages', image, 'build', '--source', '/site', '--destination', '/output').trim();
  try {
    execFileSync('docker', ['start', '-a', id], { stdio: 'inherit' });
    rmSync('dist', { recursive: true, force: true });
    mkdirSync('dist');
    docker('cp', id + ':/output/.', 'dist');
  } finally {
    docker('rm', id);
  }
} else if (gem.error || gem.status !== 0) {
  throw gem.error || Error('The local GitHub Pages build failed.');
}
console.log('Open dist/index.html to preview the site.');
