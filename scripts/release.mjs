import { createHash, createPrivateKey, createPublicKey, sign, verify } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rmdir,
  unlink,
  writeFile,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import semver from 'semver';
import { officialPluginKeyId, officialPluginPublicKey } from './official-plugin-key.mjs';

export const catalogFile = 'official-plugins.json';
export const locales = ['zh-CN', 'en'];
export const changeKeys = ['added', 'fixed', 'other'];
const root = fileURLToPath(new URL('../', import.meta.url));
const cli = join(root, 'packages/plugin-cli/src/cli.mjs');
const maxPackageSize = 64 * 1024 * 1024;
const maxManifestSize = 1024 * 1024;
const stableVersion = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;

export function requireCondition(condition, message) {
  if (!condition) throw new Error(message);
}

export const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');
const jsonBytes = (object) => Buffer.from(JSON.stringify(object, null, 2) + '\n');
const json = async (path) => JSON.parse(await readFile(path, 'utf8'));
const isStable = (value) =>
  typeof value === 'string' && stableVersion.test(value) && semver.valid(value) === value;
const isText = (value, limit) =>
  typeof value === 'string' &&
  value.length > 0 &&
  value.trim() === value &&
  Buffer.byteLength(value) <= limit &&
  !/[\p{Cc}]/u.test(value);

const manifestSchema = await json(
  join(root, 'packages/plugin-protocol/schemas/manifest.schema.json'),
);
const supportedSystems = manifestSchema.properties.systemVersion.enum;
function validPlatforms(platforms) {
  return (
    platforms === undefined ||
    (Array.isArray(platforms) &&
      platforms.length > 0 &&
      platforms.length <= 2 &&
      new Set(platforms).size === platforms.length &&
      platforms.every((target) => target === 'desktop' || target === 'mobile'))
  );
}

// The package may omit both default targets. Compare the actual supported devices
// when reusing a release, even if the old catalog listed them in a different order.
export function samePackageTarget(first, second) {
  const targets = (item) => [...(item.platforms ?? ['desktop', 'mobile'])].sort().join(',');
  return (
    first !== undefined &&
    first.id === second.id &&
    first.version === second.version &&
    first.systemVersion === second.systemVersion &&
    validPlatforms(first.platforms) &&
    validPlatforms(second.platforms) &&
    targets(first) === targets(second)
  );
}
const currentCatalog = await json(join(root, catalogFile));
export const pluginIds = [...validateCatalog(currentCatalog, currentCatalog.releaseTag).keys()];

export function batchTag(date) {
  const parsed = new Date(date + 'T00:00:00Z');
  requireCondition(
    typeof date === 'string' &&
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      !date.startsWith('0000') &&
      Number.isFinite(parsed.getTime()) &&
      parsed.toISOString().slice(0, 10) === date,
    'Choose a real release date in YYYY-MM-DD format.',
  );
  return 'plugins-' + date;
}

export function validateCatalog(catalog, expectedTag) {
  requireCondition(
    catalog?.schemaVersion === 1 &&
      catalog.releaseTag === expectedTag &&
      Array.isArray(catalog.plugins) &&
      catalog.plugins.length > 0 &&
      catalog.plugins.every(
        (item) => typeof item?.id === 'string' && /^official\.[a-z][a-z0-9-]*$/.test(item.id),
      ) &&
      new Set(catalog.plugins.map((item) => item.id)).size === catalog.plugins.length &&
      catalog.plugins.every(
        (item) =>
          isText(item.name, 300) &&
          isText(item.nameEn, 300) &&
          isText(item.description, 4000) &&
          (item.systemVersion === undefined || supportedSystems.includes(item.systemVersion)) &&
          validPlatforms(item.platforms) &&
          isStable(item.version) &&
          isStable(item.minimumHostVersion),
      ),
    'The official catalog must describe unique plugins with stable versions and the matching batch tag.',
  );
  return new Map(catalog.plugins.map((item) => [item.id, item]));
}

export function validateBatch(batch, catalog, date, previousCatalog) {
  const tag = batchTag(date);
  const entries = validateCatalog(catalog, tag);
  requireCondition(
    [...entries.values()].every((entry) => supportedSystems.includes(entry.systemVersion)),
    'Every released package must declare the supported systemVersion.',
  );
  requireCondition(
    batch?.schemaVersion === 2 &&
      batch.version === tag &&
      batch.beta === false &&
      batch.releaseDate === date &&
      Array.isArray(batch.plugins) &&
      batch.plugins.length > 0,
    'The source manifest must describe a dated official plugin batch.',
  );
  const changed = new Set();
  for (const item of batch.plugins) {
    requireCondition(
      entries.has(item?.id) &&
        !changed.has(item.id) &&
        item.version === entries.get(item.id).version,
      'Each changed plugin must appear once and match the official catalog version.',
    );
    changed.add(item.id);
    requireCondition(
      item.changes &&
        Object.keys(item.changes).length === locales.length &&
        locales.every((locale) => {
          const notes = item.changes[locale];
          return (
            notes &&
            Object.keys(notes).length === changeKeys.length &&
            changeKeys.every(
              (key) =>
                Array.isArray(notes[key]) &&
                notes[key].length <= 100 &&
                notes[key].every((line) => isText(line, 4000)),
            ) &&
            changeKeys.some((key) => notes[key].length > 0)
          );
        }),
      'Every changed plugin needs localized added, fixed, and other entries in zh-CN and en.',
    );
  }
  if (previousCatalog) {
    const previousTag = previousCatalog.releaseTag;
    const previous = validateCatalog(previousCatalog, previousTag);
    if (previousTag === null) {
      requireCondition(
        changed.size === entries.size,
        'The first release must include all official plugins.',
      );
    } else {
      requireCondition(
        typeof previousTag === 'string' &&
          previousTag.startsWith('plugins-') &&
          previousTag === batchTag(previousTag.slice('plugins-'.length)) &&
          previousTag < tag,
        'The new batch must be later than the previous release date.',
      );
      for (const [id, entry] of entries) {
        if (!previous.has(id)) {
          requireCondition(
            changed.has(id),
            id + ' is new and must be listed in the release manifest.',
          );
          continue;
        }
        const prior = previous.get(id);
        const order = semver.compare(entry.version, prior.version);
        requireCondition(
          changed.has(id) ? order > 0 : samePackageTarget(prior, entry),
          id + ' must increase its version exactly when listed in the release manifest.',
        );
      }
    }
  }
  return { entries, changed };
}

export function pluginFile(id, version) {
  return id + '-' + version + '.islune-plugin';
}

function pluginDirectory(id) {
  return join(root, 'plugins/official', id.slice('official.'.length));
}

function run(...args) {
  execFileSync(process.execPath, [cli, ...args], {
    cwd: root,
    stdio: 'inherit',
    windowsHide: true,
  });
}

async function releaseInputs(date) {
  batchTag(date);
  const catalogBytes = await readFile(join(root, catalogFile));
  const catalog = JSON.parse(catalogBytes);
  const batch = await json(join(root, 'releases', date, 'manifest.json'));
  const { entries, changed } = validateBatch(batch, catalog, date);
  return { batch, catalogBytes, entries, changed };
}

async function build(ids) {
  for (const id of ids) run('build', pluginDirectory(id));
}

async function buildBatch(date) {
  const { changed } = await releaseInputs(date);
  await build(changed);
}

async function readSigningKey() {
  const configured = process.env.ISLUNE_PLUGIN_SIGNING_KEY;
  delete process.env.ISLUNE_PLUGIN_SIGNING_KEY;
  const signingKeyFile = process.env.ISLUNE_PLUGIN_SIGNING_KEY_FILE;
  delete process.env.ISLUNE_PLUGIN_SIGNING_KEY_FILE;
  requireCondition(configured || signingKeyFile, 'Configure the official plugin signing key.');
  let key;
  try {
    key = createPrivateKey(configured || (await readFile(resolve(signingKeyFile))));
  } catch {
    throw new Error('The plugin signing key could not be read.');
  }
  requireCondition(key.asymmetricKeyType === 'ed25519', 'Use an Ed25519 signing key.');
  const publicKey = createPublicKey(key);
  requireCondition(
    publicKey.equals(officialPluginPublicKey),
    'The signing key must match the public key pinned by Islune.',
  );
  return { key, publicKey };
}

async function previousEntries(directory, previousTag, publicKey, nextTag) {
  if (!directory) return new Map();
  requireCondition(
    typeof previousTag === 'string' &&
      previousTag.startsWith('plugins-') &&
      previousTag === batchTag(previousTag.slice('plugins-'.length)) &&
      previousTag < nextTag,
    'The reusable package batch must have an earlier date.',
  );
  const bytes = await readFile(join(directory, 'manifest.json'));
  const signature = (await readFile(join(directory, 'manifest.json.sig'), 'utf8')).trim();
  requireCondition(
    bytes.length <= maxManifestSize &&
      verify(null, bytes, publicKey, Buffer.from(signature, 'base64')),
    'The previous release manifest signature is invalid.',
  );
  const previous = JSON.parse(bytes);
  const { schemaVersion, plugins } = previous;
  requireCondition(
    schemaVersion === 2 &&
      previous.version === previousTag &&
      Array.isArray(plugins) &&
      new Set(plugins.map(({ id }) => id)).size === plugins.length,
    'The previous release manifest does not match its tag.',
  );
  return new Map(plugins.map((item) => [item.id, item]));
}

async function archiveBytes(path) {
  const bytes = await readFile(path);
  requireCondition(
    bytes.length > 0 && bytes.length <= maxPackageSize,
    'Invalid plugin archive size: ' + path,
  );
  return bytes;
}

async function stage(date, directory, previousTag) {
  const { batch, catalogBytes, entries, changed } = await releaseInputs(date);
  const { key, publicKey } = await readSigningKey();
  const previous = await previousEntries(directory, previousTag, publicKey, batch.version);
  const notes = new Map(batch.plugins.map((item) => [item.id, item.changes]));
  const dist = join(root, 'dist');
  await mkdir(dist, { recursive: true });
  const temp = await mkdtemp(join(tmpdir(), 'islune-plugin-sign-'));
  const keyPath = join(temp, 'signing.pem');
  let staging;
  try {
    staging = await mkdtemp(join(dist, '.plugin-release-'));
    await writeFile(keyPath, key.export({ format: 'pem', type: 'pkcs8' }), {
      mode: 0o600,
    });
    const plugins = [];
    for (const entry of entries.values()) {
      const { id, version } = entry;
      const asset = pluginFile(id, version);
      const target = join(staging, asset);
      let bytes;
      if (changed.has(id)) {
        const source = pluginDirectory(id);
        const manifest = await json(join(source, 'manifest.json'));
        const pkg = await json(join(source, 'package.json'));
        requireCondition(
          pkg.version === version && samePackageTarget(manifest, entry),
          id +
            ' source manifest, platforms, systemVersion and package.json must match the official catalog before releasing.',
        );
        run(
          'pack',
          source,
          '--out',
          target,
          '--sign-key',
          keyPath,
          '--key-id',
          officialPluginKeyId,
        );
        bytes = await archiveBytes(target);
      } else {
        const prior = previous.get(id);
        requireCondition(
          samePackageTarget(prior, entry) && prior.asset === asset,
          'The previous release does not contain the requested archive for ' + id + '.',
        );
        bytes = await archiveBytes(join(directory, asset));
        requireCondition(
          prior.size === bytes.length && prior.sha256 === sha256(bytes),
          'The previous release archive failed SHA-256 verification: ' + asset,
        );
        await writeFile(target, bytes);
      }
      plugins.push({
        ...entry,
        asset,
        size: bytes.length,
        sha256: sha256(bytes),
        changes: notes.get(id) ?? previous.get(id)?.changes ?? null,
      });
    }
    const manifest = jsonBytes({
      schemaVersion: 2,
      version: batch.version,
      beta: false,
      releaseDate: batch.releaseDate,
      officialCatalogSha256: sha256(catalogBytes),
      plugins,
    });
    requireCondition(
      manifest.length <= maxManifestSize,
      'The release manifest exceeds the desktop size limit.',
    );
    await writeFile(join(staging, catalogFile), catalogBytes);
    await writeFile(join(staging, 'manifest.json'), manifest);
    await writeFile(
      join(staging, 'manifest.json.sig'),
      sign(null, manifest, key).toString('base64') + '\n',
    );
    await rename(staging, join(dist, 'release-' + date));
    staging = undefined;
  } finally {
    await unlink(keyPath).catch((error) => {
      if (error.code !== 'ENOENT') throw error;
    });
    await rmdir(temp);
    if (staging) {
      for (const file of await readdir(staging)) await unlink(join(staging, file));
      await rmdir(staging);
    }
  }
}

const copy = {
  'zh-CN': { heading: '简体中文', groups: ['新增', '修复', '其他'] },
  en: { heading: 'English', groups: ['Added', 'Fixed', 'Other'] },
};
const markdownText = (text) =>
  text
    .replace(/[&<>]/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[character])
    .replace(/[\\\x60*_{}\[\]()#!|]/g, '\\$&');

export function releaseNotes(batch, entries) {
  return (
    [
      '发布日期 / Release date · ' + batch.releaseDate,
      ...locales.flatMap((locale) => [
        '## ' + copy[locale].heading,
        ...batch.plugins.flatMap(({ id, version, changes }) => {
          const plugin = entries.get(id);
          const name = locale === 'en' ? plugin.nameEn : plugin.name;
          return [
            '### ' + markdownText(name) + ' · v' + version,
            ...changeKeys.flatMap((key, index) => {
              const lines = changes[locale][key];
              return lines.length
                ? [
                    '#### ' +
                      copy[locale].groups[index] +
                      '\n\n' +
                      lines.map((line) => '- ' + markdownText(line)).join('\n'),
                  ]
                : [];
            }),
          ];
        }),
      ]),
    ].join('\n\n') + '\n'
  );
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [command, date, directory, previousTag] = process.argv.slice(2);
  if (command === 'build' && !date) await build(pluginIds);
  else if (command === 'build') await buildBatch(date);
  else if (command === 'stage') await stage(date, directory, previousTag);
  else if (command === 'notes') {
    const { batch, entries } = await releaseInputs(date);
    const notes = releaseNotes(batch, entries);
    if (directory) await writeFile(directory, notes);
    else process.stdout.write(notes);
  } else {
    throw new Error(
      'Use build [YYYY-MM-DD], stage YYYY-MM-DD [previous-directory previous-tag], or notes YYYY-MM-DD.',
    );
  }
}
