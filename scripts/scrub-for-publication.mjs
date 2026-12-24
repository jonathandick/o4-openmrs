#!/usr/bin/env node
// The search every file copied into this repository goes through before it is committed.
// It is the forms engine's scrub (kept in the public AMPATH repository), copied and extended
// for the foundation. It changes nothing unless it is asked to.
//
//   node scripts/scrub-for-publication.mjs                  the whole repository
//   node scripts/scrub-for-publication.mjs PATH [PATH...]   only these files and folders
//   ... --places     also print where each "listed" kind was found
//   ... --write      first make the rewrites listed below, then search
//
// Exit code 0: nothing of a kind marked "must" is left. 1: something is.
//
// What it looks for (the words are written in pieces so that this file does not find itself):
//   must    a personal name on its list; an email address (outside a lockfile, and other than
//           a hosting service's no-reply address); a link to a working session or its id; the
//           name of an AI model or its maker; a co-author line or a made-by-a-tool line (the
//           build tool's own header, which names o4-assemble, is let through); the name of a
//           private working document; either secret-looking setting of a site's public
//           configuration; a file or folder that carries a coding tool's own name
//   listed  (counted, for a reader to judge; not refused) the hosting account's name inside
//           the address of a repository or an image; the licence's copyright line; the name of
//           the one distribution, in a foundation meant for all; a role named beside a date;
//           words in quotation marks beside such a role; a working tier; a sum of money; the
//           number of a pull request, which is the private repository's; a specification or
//           note named by its path that is not in this repository
// What it rewrites, with --write: the names of private working documents become a plain phrase.
// Nothing else: a file that needs more than that is left out or written fresh, by hand.
// What it leaves alone, as other people's text: lockfiles, pictures.
import { existsSync, readFileSync, writeFileSync, lstatSync, readdirSync } from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const self = 'scripts/scrub-for-publication.mjs';
const j = (...p) => p.join('');
const account = j('jona', 'thandi', 'ck');
const must = [
  ['a personal name', new RegExp(j('\\b(jona', 'than|', 'di', 'ck)\\b|jona', 'than[ ._-]+d'), 'i')],
  ['an email address', /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}\b/],
  ['a session link or id', new RegExp(j('cla', 'ude\\.ai|\\bsession', '_[0-9A-Za-z]{8,}'), 'i')],
  [
    'an AI model or its maker',
    new RegExp(
      j(
        '\\b(cla',
        'ude|anth',
        'ropic|fa',
        'ble|op',
        'us|son',
        'net|hai',
        'ku|open',
        'ai|chat',
        'gpt|gpt-?[0-9]|gem',
        'ini|cop',
        'ilot)\\b',
      ),
      'i',
    ),
  ],
  [
    'a co-author or generated-by line',
    new RegExp(j('co-auth', 'ored-by|gener', 'ated (with|by)(?! o4-assemble)'), 'i'),
  ],
  [
    'a private working document',
    new RegExp(j('agent', '-log|docs/deci', 'sions|docs/hist', 'ory/'), 'i'),
  ],
  ['a secret-looking setting', new RegExp(j('claims', 'Key|otp', 'Key'))],
];
const mustNames = [
  ['a coding tool’s own file or folder', new RegExp(j('(^|/)(CLA', 'UDE\\.md|\\.cla', 'ude/)'))],
];
const listed = [
  [
    'the account name in an address',
    new RegExp(j('(ghcr\\.io|github\\.com|githubusercontent\\.com)/', account), 'i'),
  ],
  ['the licence’s copyright line', /^Copyright \(c\) \d{4} /],
  ['the one distribution’s name', new RegExp(j('\\bamp', 'ath\\b'), 'i')],
  ['a role beside a date', /\b(owner|architect)\b[^\n]{0,40}\b\d{1,2} (Nov|Dec) 2026\b/i],
  [
    'quoted words beside a role',
    /\bowner('s)?\b[^\n]{0,60}\("[^"\n]{2,80}"\)|\("[^"\n]{2,80}"\)[^\n]{0,20}\bowner\b/i,
  ],
  ['a working tier', /\b(top|second|middle|small)[ -]tier\b/i],
  ['a sum of money', /\$\d+(\.\d\d)?\b(?! *[,)}\]`'"/\\|])/],
  ['a pull request’s number', /\bpull requests? #?\d+|\(#\d+\)/i],
];
const namedPath = /\b(specs|docs)\/[A-Za-z0-9._/-]+\.(md|html)\b/g;
const rewrites = [
  [new RegExp(j('`?docs/deci', 'sions\\.md`?'), 'g'), 'the decisions record'],
  [new RegExp(j('`?docs/agent', '-log\\.md`?'), 'g'), 'the work record'],
  [new RegExp(j('`?docs/hist', 'ory/[A-Za-z0-9._-]*`?'), 'g'), 'the earlier status pages'],
];

const othersText = (f) => /package-lock\.json$/.test(f);
const skip = /(^|\/)(node_modules|\.git|\.results|dist|test-results|playwright-report)(\/|$)/;
const binary = /\.(png|ico|jpg|jpeg|gif|woff2?)$/i;
function* walk(rel) {
  if (skip.test(rel)) return;
  const s = lstatSync(path.join(root, rel));
  if (s.isDirectory()) {
    for (const name of readdirSync(path.join(root, rel)).sort()) {
      yield* walk(rel ? `${rel}/${name}` : name);
    }
  } else if (s.isFile() && !binary.test(rel)) yield rel;
}

const flags = process.argv.slice(2).filter((a) => a.startsWith('--'));
const asked = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const starts = asked.length === 0 ? [''] : asked.map((a) => path.relative(root, path.resolve(a)));
const write = flags.includes('--write');
const found = new Map();
const note = (kind, place) => found.set(kind, [...(found.get(kind) ?? []), place]);
let rewritten = 0;
let files = 0;
for (const start of starts) {
  for (const file of walk(start)) {
    files += 1;
    for (const [kind, pattern] of mustNames) if (pattern.test(file)) note(kind, file);
    let text = readFileSync(path.join(root, file), 'utf8');
    if (write && !othersText(file) && file !== self) {
      let next = text;
      for (const [from, to] of rewrites) next = next.replace(from, to);
      if (next !== text) {
        writeFileSync(path.join(root, file), next);
        rewritten += 1;
        text = next;
      }
    }
    const rules = othersText(file) ? must.slice(-1) : [...must, ...listed];
    text.split('\n').forEach((line, i) => {
      const place = `${file}:${String(i + 1)}`;
      // The account's name inside an address is counted as its own kind, then taken out of the
      // line, so that the rest of the line is still searched for a personal name.
      const rest = line.replace(new RegExp(listed[0][1].source, 'gi'), '');
      for (const [kind, pattern] of rules) {
        const hit = pattern.exec(kind === 'a personal name' ? rest : line);
        if (!hit) continue;
        if (kind === 'an email address' && /@users\.noreply\.github\.com$/.test(hit[0])) continue;
        note(kind, place);
      }
      if (othersText(file)) return;
      for (const named of line.match(namedPath) ?? []) {
        if (!existsSync(path.join(root, named))) note('a document named that is not here', place);
      }
    });
  }
}
if (write) process.stdout.write(`scrub: ${String(rewritten)} file(s) rewritten\n`);
process.stdout.write(`scrub: ${String(files)} file(s) read\n`);
let refused = 0;
const kinds = [
  ...[...must, ...mustNames].map(([k]) => [k, true]),
  ...listed.map(([k]) => [k, false]),
  ['a document named that is not here', false],
];
for (const [kind, isMust] of kinds) {
  const places = found.get(kind) ?? [];
  if (isMust) refused += places.length;
  process.stdout.write(`${isMust ? 'must  ' : 'listed'}  ${kind}: ${String(places.length)}\n`);
  if (isMust || flags.includes('--places')) {
    for (const p of places) process.stdout.write(`          ${p}\n`);
  }
}
process.stdout.write(
  refused === 0
    ? 'scrub: nothing that must go is left\n'
    : `scrub: ${String(refused)} place(s) must still be dealt with\n`,
);
process.exit(refused === 0 ? 0 : 1);
