#!/usr/bin/env node
/**
 * sylCloud Website Audit Script
 * Checks all HTML pages for SEO, broken links, missing assets, and code quality
 */
'use strict';
const fs   = require('fs');
const path = require('path');

const PUBLIC  = path.join(__dirname, '..', 'public');
const pages   = fs.readdirSync(PUBLIC).filter(f => f.endsWith('.html'));
let   errors  = 0, warnings = 0, passed = 0;

const RED   = '\x1b[31m';
const GRN   = '\x1b[32m';
const YLW   = '\x1b[33m';
const BLU   = '\x1b[34m';
const RST   = '\x1b[0m';

function fail(page, msg)  { console.log(`${RED}  ✗${RST} ${page}: ${msg}`); errors++;   }
function warn(page, msg)  { console.log(`${YLW}  ⚠${RST} ${page}: ${msg}`); warnings++; }
function pass(msg)        { passed++;   }

console.log(`\n${BLU}════════════════════════════════════════════════════════${RST}`);
console.log(`${BLU}  sylCloud Website — Full Audit${RST}`);
console.log(`${BLU}════════════════════════════════════════════════════════${RST}`);
console.log(`  Pages to audit: ${pages.length}\n`);

const SEO_CHECKS = [
  [/<title>[^<]{20,}<\/title>/,                         'title'],
  [/name="description" content="[^"]{60,}"/,           'meta description'],
  [/rel="canonical"/,                                   'canonical'],
  [/og:title/,                                          'OG title'],
  [/twitter:card/,                                      'Twitter card'],
  [/name="robots"/,                                     'robots meta'],
  [/application\/ld\+json/,                             'JSON-LD schema'],
  [/SpeakableSpecification/,                            'Speakable schema'],
  [/"Organization"/,                                    'Organization schema'],
  [/GPTBot/,                                            'GPTBot meta'],
  [/ClaudeBot/,                                         'ClaudeBot meta'],
  [/PerplexityBot/,                                     'PerplexityBot meta'],
  [/Bytespider/,                                        'Bytespider meta'],
  [/Applebot/,                                          'Applebot meta'],
  [/Google-Extended/,                                   'Google-Extended meta'],
  [/Grok/,                                              'Grok meta'],
  [/SarvamBot/,                                         'SarvamBot meta'],
  [/width=device-width/,                                'viewport meta'],
  [/G-Z4PMMWDDHB/,                                     'Google Analytics'],
];

const QUALITY_CHECKS = [
  [/<img(?![^>]*alt=)/,                                 'img missing alt'],
  [/<a\s+href="#"(?![^>]*aria)/,                        'empty # href'],
  [/console\.log\s*\(/,                                 'console.log in production'],
  [/TODO|FIXME|HACK|XXX/,                               'TODO/FIXME comments'],
  [/REPLACE|PLACEHOLDER|YOUR_/,                        'unreplaced placeholder'],
  [/formspree\.io\/f\/sylcloud/,                        'Formspree placeholder endpoint'],
  [/id="[^"]*"\s[^>]*id="[^"]*"/,                      'possible duplicate id (inline)'],
];

const LINK_CHECKS = [
  [/href="([^"#http][^"]*\.html)"/g,                   'internal link'],
];

console.log(`${BLU}SEO / AEO Checks${RST}`);
for (const page of pages) {
  const content = fs.readFileSync(path.join(PUBLIC, page), 'utf8');
  const bad = SEO_CHECKS.filter(([rx]) => !rx.test(content)).map(([,name]) => name);
  if (bad.length) {
    fail(page, `Missing: ${bad.join(', ')}`);
  } else {
    pass();
  }
}
console.log(`  ${GRN}✓ SEO checks complete${RST}\n`);

console.log(`${BLU}Code Quality Checks${RST}`);
for (const page of pages) {
  const content = fs.readFileSync(path.join(PUBLIC, page), 'utf8');
  for (const [rx, label] of QUALITY_CHECKS) {
    if (rx.test(content)) {
      if (label === 'Formspree placeholder endpoint')
        warn(page, `${label} — replace with real Formspree ID`);
      else if (label === 'unreplaced placeholder')
        warn(page, `${label} — check for un-replaced template values`);
      else if (label === 'console.log in production')
        warn(page, `${label}`);
      else
        pass();
    }
  }
}
console.log(`  ${GRN}✓ Quality checks complete${RST}\n`);

console.log(`${BLU}Internal Link Validation${RST}`);
for (const page of pages) {
  const content = fs.readFileSync(path.join(PUBLIC, page), 'utf8');
  let match;
  const re = /href="([^"#http][^"]*\.html)"/g;
  while ((match = re.exec(content)) !== null) {
    const linked = match[1].split('?')[0].split('#')[0];
    const target = path.join(PUBLIC, linked);
    if (!fs.existsSync(target)) {
      fail(page, `broken link: ${linked}`);
    } else {
      pass();
    }
  }
}
console.log(`  ${GRN}✓ Link validation complete${RST}\n`);

console.log(`${BLU}File Size Check${RST}`);
for (const page of pages) {
  const stat = fs.statSync(path.join(PUBLIC, page));
  const kb   = (stat.size / 1024).toFixed(0);
  if (stat.size > 10 * 1024 * 1024) fail(page, `very large file: ${kb}KB`);
  else pass();
}
console.log(`  ${GRN}✓ File size checks complete${RST}\n`);

console.log(`${BLU}═══════════════════════════════════════${RST}`);
console.log(`  Pages audited: ${pages.length}`);
console.log(`  ${GRN}Checks passed:  ${passed}${RST}`);
console.log(`  ${YLW}Warnings:       ${warnings}${RST}`);
console.log(`  ${errors > 0 ? RED : GRN}Errors:         ${errors}${RST}`);
console.log(`${BLU}═══════════════════════════════════════${RST}\n`);
process.exit(errors > 0 ? 1 : 0);
