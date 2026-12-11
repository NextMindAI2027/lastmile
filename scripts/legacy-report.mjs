import { readFileSync, readdirSync, statSync, unlinkSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import process from 'node:process';

const root = process.cwd();
const legacyRoot = join(root, 'src', 'legacy');
const srcRoot = join(root, 'src');
const strict = process.argv.includes('--strict');
const deleteOrphans = process.argv.includes('--delete-orphans');

function walk(directory) {
  return readdirSync(directory).flatMap(name => {
    const fullPath = join(directory, name);
    return statSync(fullPath).isDirectory() ? walk(fullPath) : [fullPath];
  });
}

const toPosix = value => value.split(sep).join('/');
const legacyFiles = walk(legacyRoot)
  .map(file => toPosix(relative(legacyRoot, file)))
  .filter(file => !file.toLowerCase().endsWith('.md'))
  .sort();
const legacyFileSet = new Set(legacyFiles);
const sourceFiles = walk(srcRoot)
  .filter(file => /\.(ts|tsx)$/.test(file))
  .sort();

function resolveAsset(specifier) {
  const candidates = [
    specifier,
    `${specifier}.ts`,
    `${specifier}.tsx`,
    `${specifier}.js`,
    `${specifier}.json`,
    `${specifier}.html`,
  ];
  return candidates.find(candidate => legacyFileSet.has(candidate)) ?? specifier;
}

const consumersByAsset = new Map();
for (const file of sourceFiles) {
  const content = readFileSync(file, 'utf8');
  const regex = /(?:from\s+|import\s*\()\s*['"]([^'"]+)['"]/g;
  for (const match of content.matchAll(regex)) {
    const specifier = match[1].split('?')[0];
    let asset = null;

    if (specifier.includes('legacy/')) {
      const marker = 'legacy/';
      const index = specifier.lastIndexOf(marker);
      asset = resolveAsset(specifier.slice(index + marker.length));
    } else if (toPosix(file).includes('/src/legacy/') && specifier.startsWith('.')) {
      const resolved = resolve(dirname(file), specifier);
      const relativeAsset = toPosix(relative(legacyRoot, resolved));
      if (!relativeAsset.startsWith('..')) {
        asset = resolveAsset(relativeAsset);
      }
    }

    if (!asset) continue;
    const consumer = toPosix(relative(root, file));
    const consumers = consumersByAsset.get(asset) ?? new Set();
    consumers.add(consumer);
    consumersByAsset.set(asset, consumers);
  }
}

const referenced = [];
const legacyOnly = [];
const orphans = [];
for (const asset of legacyFiles) {
  const consumers = [...(consumersByAsset.get(asset) ?? [])].sort();
  const reactConsumers = consumers.filter(consumer => !consumer.startsWith('src/legacy/'));
  const legacyConsumers = consumers.filter(consumer => consumer.startsWith('src/legacy/'));
  if (!consumers.length) {
    orphans.push(asset);
  } else {
    referenced.push({ asset, consumers, reactConsumers, legacyConsumers });
    if (!reactConsumers.length) legacyOnly.push(asset);
  }
}

console.log(`Inventario legacy: ${legacyFiles.length} archivos`);
console.log(`Con consumidores: ${referenced.length}`);
console.log(`Consumidos por React: ${referenced.length - legacyOnly.length}`);
console.log(`Solo usados por otros legacy: ${legacyOnly.length}`);
console.log(`Huérfanos: ${orphans.length}`);

if (legacyOnly.length) {
  console.log('\nSolo usados dentro de legacy:');
  for (const asset of legacyOnly) console.log(`- ${asset}`);
}

if (orphans.length) {
  console.log('\nSin consumidores:');
  for (const asset of orphans) console.log(`- ${asset}`);
}

if (deleteOrphans && orphans.length) {
  for (const asset of orphans) {
    unlinkSync(join(legacyRoot, asset));
  }
  console.log(`\nEliminados ${orphans.length} archivos legacy sin consumidores.`);
}

console.log('\nReferencias:');
for (const row of referenced) {
  console.log(`- ${row.asset}`);
  for (const consumer of row.consumers) console.log(`  <- ${consumer}`);
}

if (strict && orphans.length) {
  console.error('\nFallo: elimina los archivos legacy sin consumidores antes de continuar.');
  process.exitCode = 1;
}
