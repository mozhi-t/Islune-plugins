import { createHash, createPrivateKey, createPublicKey, sign } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import semver from 'semver';

const root = fileURLToPath(new URL('../', import.meta.url));
const command = process.argv[2];
const date = process.argv[3];
const inputFile = process.argv[4];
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

function releaseOutput(date) {
  const parsed = new Date(date);
  if (
    !/^\d{4}-\d{2}-\d{2}$/.test(date ?? '') ||
    !Number.isFinite(parsed.getTime()) ||
    parsed.toISOString().slice(0, 10) !== date
  ) {
    throw new Error('Choose a real release date in YYYY-MM-DD format.');
  }
  return join(root, 'dist', `release-${date}`);
}

export async function readPackagingInput(file) {
  if (!file) throw new Error('Run pnpm release prepare YYYY-MM-DD <package-input.json>');
  const batch = await json(resolve(file));
  if (
    !batch?.plugins ||
    typeof batch.plugins !== 'object' ||
    Array.isArray(batch.plugins) ||
    !Object.keys(batch.plugins).length
  ) {
    throw new Error('The packaging input must list the plugins to build.');
  }
  return Object.fromEntries(
    Object.entries(batch.plugins).map(([slug, entry]) => {
      const range = entry?.hostVersionRange;
      if (
        typeof range !== 'string' ||
        !range.trim() ||
        !semver.validRange(range.replaceAll(',', ' '))
      ) {
        throw new Error('Invalid host range: ' + slug);
      }
      const changes = {};
      for (const group of ['added', 'fixed', 'other']) {
        const lines = entry[group] === undefined ? [] : entry[group];
        if (
          !Array.isArray(lines) ||
          lines.length > 100 ||
          lines.some(
            (line) =>
              typeof line !== 'string' || !line.trim() || line.length > 1000 || /[\r\n]/.test(line),
          )
        ) {
          throw new Error('Invalid changelog group ' + group + ' for ' + slug);
        }
        changes[group] = lines;
      }
      return [slug, { hostVersionRange: range, changes }];
    }),
  );
}

async function build(slugs) {
  const selected = slugs ?? (await readdir(plugins)).sort();
  if (!selected.length) throw new Error('The packaging input contains no plugins.');
  for (const slug of selected) {
    if (!/^[a-z][a-z0-9-]*$/.test(slug)) throw new Error('Invalid plugin directory: '+slug);
    run('build', join(plugins, slug));
  }
}

async function preparePackages(date, inputFile) {
  const output = releaseOutput(date);
  const selected = await readPackagingInput(inputFile);
  if (!signingKey) throw new Error('Set ISLUNE_PLUGIN_SIGNING_KEY_FILE to an Ed25519 key file.');
  const privateKey = createPrivateKey(await readFile(signingKey));
  if (privateKey.asymmetricKeyType !== 'ed25519') throw new Error('Use an Ed25519 signing key.');
  const publicKey = createPublicKey(privateKey).export({ type: 'spki', format: 'der' }).subarray(-32);
  const expectedKey = Buffer.from((await readFile(join(root, 'keys/official-release.pub'), 'utf8')).trim(), 'base64');
  if (!publicKey.equals(expectedKey)) throw new Error('The signing key does not match the public key pinned by Islune.');
  await build(Object.keys(selected));
  await mkdir(output,{recursive:true});
  const entries = [];
  for (const [slug, { hostVersionRange, changes }] of Object.entries(selected)) {
    const dir = join(plugins, slug);
    const { id, name, version } = await json(join(dir, 'manifest.json'));
    const pkg = await json(join(dir, 'package.json'));
    if (id !== 'official.'+slug || !semver.valid(version) || semver.prerelease(version) || version !== pkg.version)
      throw new Error('Invalid release version or identity: '+slug);
    const asset = id+'-'+version+'.islune-plugin';
    const target = join(output, asset);
    run('pack', dir, '--out', target, '--sign-key', resolve(signingKey), '--key-id', 'islune-official-1');
    const bytes = await readFile(target);
    if (!bytes.length || bytes.length > 64 * 1024 * 1024) throw new Error('Plugin archive exceeds the host limit: '+slug);
    entries.push({ id, name, version, hostVersionRange, asset,
      size:bytes.length, sha256:createHash('sha256').update(bytes).digest('hex'), changes });
  }
  const manifest = Buffer.from(JSON.stringify({schemaVersion:1,releaseTag:'plugins-'+date,date,plugins:entries},null,2)+'\n');
  await Promise.all([
    writeFile(join(output,'manifest.json'),manifest),
    writeFile(join(output,'manifest.json.sig'),sign(null,manifest,privateKey).toString('base64')+'\n'),
  ]);
  console.log(output);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (command === 'build') await build();
  else if (command === 'prepare') await preparePackages(date, inputFile);
  else throw new Error('Run pnpm release prepare YYYY-MM-DD <package-input.json>');
}
