import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import semver from 'semver';

const root = fileURLToPath(new URL('../', import.meta.url));
const command = process.argv[2];
const date = process.argv[3];
const cli = join(root, 'packages/plugin-cli/src/cli.mjs');
const signingKey = process.env.ISLUNE_PLUGIN_SIGNING_KEY_FILE;
const plugins = join(root, 'plugins/official');

function run(...args) {
  const result = spawnSync(process.execPath, [cli, ...args], { cwd: root, stdio: 'inherit', windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error('Plugin CLI failed: '+args.join(' '));
}

async function json(file) {
  return JSON.parse(await readFile(file, 'utf8'));
}

export function releaseTitle(date) {
  return date+' · Islune 官方插件更新';
}

export function releaseBody(entries) {
  const plugins = entries.map(({ name, version, changes }) => {
    const sections = [
      ['新增', changes.added],
      ['修复', changes.fixed],
      ['其他', changes.other],
    ]
      .filter(([, lines]) => lines?.length)
      .map(([label, lines]) => [`### ${label}`, ...lines.map((line) => `- ${line}`)].join('\n'));
    return [`## ${name} v${version}`, ...sections].join('\n\n');
  });
  return plugins.join('\n\n') + '\n';
}

async function build(batch) {
  const selected = batch ? batch.plugins : Object.fromEntries((await readdir(plugins)).sort().map((name) => [name, null]));
  if (!Object.keys(selected).length) throw new Error('The release contains no plugin changes.');
  for (const slug of Object.keys(selected)) {
    if (!/^[a-z][a-z0-9-]*$/.test(slug)) throw new Error('Invalid plugin directory: '+slug);
    run('build', join(plugins, slug));
  }
  return selected;
}

async function publishAssets() {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') || new Date(date).toISOString().slice(0,10) !== date)
    throw new Error('Choose a real release date in YYYY-MM-DD format.');
  if (!signingKey) throw new Error('Set ISLUNE_PLUGIN_SIGNING_KEY_FILE to an Ed25519 key file.');
  const privateKey = createPrivateKey(await readFile(signingKey));
  if (privateKey.asymmetricKeyType !== 'ed25519') throw new Error('Use an Ed25519 signing key.');
  const publicKey = createPublicKey(privateKey).export({ type: 'spki', format: 'der' }).subarray(-32);
  const expectedKey = Buffer.from((await readFile(join(root, 'keys/official-release.pub'), 'utf8')).trim(), 'base64');
  if (!publicKey.equals(expectedKey)) throw new Error('The signing key does not match the public key pinned by Islune.');
  const batch = await json(join(root, 'changes', date+'.json'));
  const selected = await build(batch);
  const output = join(root, 'dist', 'release-'+date);
  await mkdir(output,{recursive:true});
  const entries = [];
  for (const [slug, change] of Object.entries(selected)) {
    const dir = join(plugins, slug);
    const { id, name, version } = await json(join(dir, 'manifest.json'));
    const pkg = await json(join(dir, 'package.json'));
    if (id !== 'official.'+slug || !semver.valid(version) || semver.prerelease(version) || version !== pkg.version)
      throw new Error('Invalid release version or identity: '+slug);
    if (!semver.validRange(change.hostVersionRange?.replaceAll(',', ' ')) || !change.hostVersionRange.trim()) throw new Error('Invalid host range: '+slug);
    const changes = {};
    for (const group of ['added','fixed','other']) {
      const lines = change[group] === undefined ? [] : change[group];
      if (!Array.isArray(lines) || lines.length > 100 || lines.some((line) => typeof line!=='string' || !line.trim() || line.length>1000 || /[\r\n]/.test(line)))
        throw new Error('Invalid changelog group '+group+' for '+slug);
      changes[group] = lines;
    }
    if (!Object.values(changes).some((lines) => lines.length)) throw new Error('No changelog for '+slug);
    const asset = id+'-'+version+'.islune-plugin';
    const target = join(output, asset);
    run('pack', dir, '--out', target, '--sign-key', resolve(signingKey), '--key-id', 'islune-official-1');
    const bytes = await readFile(target);
    if (!bytes.length || bytes.length > 64 * 1024 * 1024) throw new Error('Plugin archive exceeds the host limit: '+slug);
    entries.push({ id, name, version, hostVersionRange:change.hostVersionRange, asset,
      size:bytes.length, sha256:createHash('sha256').update(bytes).digest('hex'), changes });
  }
  const manifest = Buffer.from(JSON.stringify({schemaVersion:1,releaseTag:'plugins-'+date,date,plugins:entries},null,2)+'\n');
  await Promise.all([
    writeFile(join(output,'manifest.json'),manifest),
    writeFile(join(output,'manifest.json.sig'),sign(null,manifest,privateKey).toString('base64')+'\n'),
    writeFile(join(output,'release-title.txt'),releaseTitle(date)+'\n'),
    writeFile(join(output,'release-notes.md'),releaseBody(entries)),
  ]);
  console.log(output);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (command === 'build') await build();
  else if (command === 'prepare') await publishAssets();
  else throw new Error('Run pnpm release prepare YYYY-MM-DD');
}
