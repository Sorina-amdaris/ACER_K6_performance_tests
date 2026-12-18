// Seed data: IDs of entities that already exist in the environment.
// The tests never create groups, voting sessions or rounds; they only reference the seeded ones.

import { SharedArray } from 'k6/data';

const SEED_PATH = import.meta.resolve('../data/seed.json');
const PLACEHOLDER = 'REPLACE_ME';

function readSeedFile() {
  let raw;
  try {
    raw = open(SEED_PATH);
  } catch (_) {
    throw new Error('k6/data/seed.json not found. Copy k6/data/seed.example.json to k6/data/seed.json and fill in the IDs.');
  }
  // Editors on Windows often save JSON with a byte order mark, which JSON.parse rejects.
  return JSON.parse(raw.replace(/^\uFEFF/, ''));
}

function section(name) {
  return new SharedArray(`seed:${name}`, () => {
    const value = readSeedFile()[name];
    if (Array.isArray(value)) return value;
    return value ? [value] : [];
  });
}

export const seed = {
  cases: section('cases'),
  appeals: section('appeals'),
  events: section('events'),
  registrationResponses: section('registrationResponses'),
  panelMembersRequests: section('panelMembersRequests'),
  votingRounds: section('votingRounds'),
  // Single object in the file, exposed as a one-element array.
  writes: section('writes'),
};

function findPlaceholders(value, path, found) {
  if (typeof value === 'string') {
    if (value.includes(PLACEHOLDER)) found.push(path);
  } else if (typeof value === 'number') {
    if (value === 0 && /id$/i.test(path)) found.push(path);
  } else if (Array.isArray(value)) {
    value.forEach((item, i) => findPlaceholders(item, `${path}[${i}]`, found));
  } else if (value && typeof value === 'object') {
    Object.keys(value).forEach((key) => findPlaceholders(value[key], `${path}.${key}`, found));
  }
}

// Stops the run when a section the scenario depends on is empty or still holds placeholders.
//   required : sections that must contain at least one entry
//   used     : every section the scenario reads (an empty optional section just skips its endpoints)
export function assertSeedReady({ required, used }) {
  const problems = [];
  for (const name of required) {
    if (seed[name].length === 0) problems.push(`"${name}" is empty`);
  }
  for (const name of used) {
    const found = [];
    for (let i = 0; i < seed[name].length; i++) {
      findPlaceholders(seed[name][i], `${name}[${i}]`, found);
    }
    if (found.length) problems.push(`placeholders left in ${found.join(', ')}`);
  }
  if (problems.length) {
    throw new Error(`[data] k6/data/seed.json is not ready: ${problems.join('; ')}.`);
  }
}
