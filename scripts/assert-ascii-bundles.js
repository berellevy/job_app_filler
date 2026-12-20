#!/usr/bin/env node
/**
 * Production inject/popup bundles must stay ASCII-only and parse as classic
 * scripts. Non-ASCII bytes become "Invalid or unexpected token" if Chrome
 * decodes a classic injected script with a Latin-1 fallback.
 */
const fs = require('fs');
const path = require('path');

const distDir = path.resolve(__dirname, '..', 'dist');
const requiredFiles = ['inject.js', 'popup.js', 'contentScript.js'];

function assertAsciiClassicScript(fileName) {
  const filePath = path.join(distDir, fileName);
  if (!fs.existsSync(filePath)) {
    throw new Error(`Missing build output: ${filePath}`);
  }

  const buffer = fs.readFileSync(filePath);
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xef &&
    buffer[1] === 0xbb &&
    buffer[2] === 0xbf
  ) {
    throw new Error(`${fileName} starts with a UTF-8 BOM`);
  }

  const nonAscii = [];
  for (let i = 0; i < buffer.length; i++) {
    if (buffer[i] > 127) {
      nonAscii.push(i);
      if (nonAscii.length >= 5) break;
    }
  }
  if (nonAscii.length > 0) {
    throw new Error(
      `${fileName} contains non-ASCII bytes at offsets ${nonAscii.join(', ')}`,
    );
  }

  const source = buffer.toString('utf8');
  try {
    // Classic script parse, matching how contentScript injects inject.js.
    new Function(source);
  } catch (error) {
    throw new Error(
      `${fileName} failed to parse as a classic script: ${error.message}`,
    );
  }

  // A Latin-1 misdecode of an ASCII file is identical, so this must also parse.
  try {
    new Function(buffer.toString('latin1'));
  } catch (error) {
    throw new Error(
      `${fileName} failed to parse after Latin-1 decode: ${error.message}`,
    );
  }
}

for (const fileName of requiredFiles) {
  assertAsciiClassicScript(fileName);
}

console.log(
  `ASCII classic-script check passed for ${requiredFiles.join(', ')}`,
);
