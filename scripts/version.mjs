#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const versionFile = path.join(projectDir, 'version.json');
const packageFile = path.join(projectDir, 'package.json');
const packageLockFile = path.join(projectDir, 'package-lock.json');
const TIME_ZONE = 'America/Bogota';
const SEMVER_PATTERN = /^(\d+)\.(\d+)\.(\d+)$/;
const BUILD_DATE_PATTERN = /^\d{4}\.\d{2}\.\d{2}$/;

function currentBuildDate() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date());
  const value = Object.fromEntries(parts.map(part => [part.type, part.value]));
  return `${value.year}.${value.month}.${value.day}`;
}

function fail(message) {
  console.error(`Error de versión: ${message}`);
  process.exit(1);
}

function readState() {
  if (!fs.existsSync(versionFile)) {
    fail('no existe version.json en la raíz del proyecto');
  }
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(versionFile, 'utf8'));
  } catch (error) {
    fail(`version.json no contiene JSON válido: ${error.message}`);
  }
  const semanticVersion = String(raw.semantic_version || '').trim();
  const buildDate = String(raw.build_date || '').trim();
  if (!SEMVER_PATTERN.test(semanticVersion)) {
    fail(`semantic_version inválida "${semanticVersion}". Usa X.Y.Z`);
  }
  if (!BUILD_DATE_PATTERN.test(buildDate)) {
    fail(`build_date inválida "${buildDate}". Usa YYYY.MM.DD`);
  }
  return { semantic_version: semanticVersion, build_date: buildDate };
}

function formattedVersion(state) {
  return `${state.build_date}_${state.semantic_version}`;
}

function syncPackageVersions(semanticVersion) {
  if (fs.existsSync(packageFile)) {
    const pkg = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
    if (pkg.version !== semanticVersion) {
      pkg.version = semanticVersion;
      fs.writeFileSync(packageFile, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
    }
  }
  if (fs.existsSync(packageLockFile)) {
    const lock = JSON.parse(fs.readFileSync(packageLockFile, 'utf8'));
    let changed = false;
    if (lock.version !== semanticVersion) {
      lock.version = semanticVersion;
      changed = true;
    }
    if (lock.packages?.[''] && lock.packages[''].version !== semanticVersion) {
      lock.packages[''].version = semanticVersion;
      changed = true;
    }
    if (changed) {
      fs.writeFileSync(packageLockFile, `${JSON.stringify(lock, null, 2)}\n`, 'utf8');
    }
  }
}

function writeState(state) {
  fs.writeFileSync(versionFile, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  syncPackageVersions(state.semantic_version);
}

function bumpSemver(semanticVersion, rule) {
  const match = SEMVER_PATTERN.exec(semanticVersion);
  if (!match) fail(`versión semántica inválida "${semanticVersion}"`);
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);
  if (rule === 'major') return `${major + 1}.0.0`;
  if (rule === 'minor') return `${major}.${minor + 1}.0`;
  if (rule === 'patch') return `${major}.${minor}.${patch + 1}`;
  fail(`regla inválida "${rule}". Usa major, minor o patch`);
}

function printHelp() {
  console.log(`Uso: node scripts/version.mjs <comando>

Comandos:
  show                 Muestra la versión YYYY.MM.DD_X.Y.Z
  check                Valida version.json y package.json
  stamp                Actualiza la fecha de compilación (${TIME_ZONE})
  bump major           X.0.0: cambios incompatibles en la API (breaking changes)
  bump minor           x.Y.0: nuevas funcionalidades compatibles hacia atrás
  bump patch           x.y.Z: correcciones de errores y parches de seguridad compatibles

Formato: YYYY.MM.DD_X.Y.Z (fecha de compilación + versión semántica)`);
}

const [command = 'show', argument] = process.argv.slice(2);

if (command === 'help' || command === '--help' || command === '-h') {
  printHelp();
  process.exit(0);
}

const state = readState();

if (command === 'show') {
  if (argument === '--json') {
    console.log(JSON.stringify({ ...state, version: formattedVersion(state) }, null, 2));
  } else {
    console.log(formattedVersion(state));
  }
  process.exit(0);
}

if (command === 'check') {
  formattedVersion(state);
  console.log(`Versión válida: ${formattedVersion(state)}`);
  process.exit(0);
}

if (command === 'stamp') {
  const next = { ...state, build_date: currentBuildDate() };
  writeState(next);
  console.log(formattedVersion(next));
  process.exit(0);
}

if (command === 'bump') {
  const nextSemantic = bumpSemver(state.semantic_version, argument || '');
  const next = {
    semantic_version: nextSemantic,
    build_date: currentBuildDate(),
  };
  writeState(next);
  console.log(formattedVersion(next));
  process.exit(0);
}

fail(`comando desconocido "${command}". Usa --help para ver los comandos disponibles`);
