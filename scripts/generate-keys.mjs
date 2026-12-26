#!/usr/bin/env node
/**
 * Generate checksummed InvoiceMint Pro Annual Pass license keys (IMNT-PRO-XXXX-CCCC).
 * Matches api-worker/src/licenseVerifier.mjs and sites/invoicemint/src/assets/app.js.
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const KEY_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

function computeChecksum(token) {
  const payload = `IMNT|PRO|${token}|INVMINT27`;
  let hash = 2166136261;
  for (let i = 0; i < payload.length; i++) {
    hash ^= payload.charCodeAt(i);
    hash = Math.imul(hash, 16777619) >>> 0;
  }
  let out = "";
  let h = hash;
  for (let j = 0; j < 4; j++) {
    out += KEY_ALPHABET.charAt(h % KEY_ALPHABET.length);
    h = Math.floor(h / KEY_ALPHABET.length) ^ ((hash >>> (j * 4)) & 0xff);
  }
  return out;
}

function randomToken(prefix = "") {
  let clean = String(prefix || "")
    .toUpperCase()
    .replace(/[^A-HJ-NP-Z2-9]/g, "")
    .slice(0, 4);
  while (clean.length < 4) {
    const byte = crypto.randomBytes(1)[0];
    clean += KEY_ALPHABET[byte % KEY_ALPHABET.length];
  }
  return clean;
}

function parseArgs(argv) {
  let count = 50;
  let prefix = "IM";
  let outFile = "";
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === "--count" && argv[i + 1]) count = Math.max(1, Number(argv[++i]) || 50);
    else if (argv[i] === "--prefix" && argv[i + 1]) prefix = argv[++i];
    else if (argv[i] === "--out" && argv[i + 1]) outFile = argv[++i];
  }
  return { count, prefix, outFile };
}

const { count, prefix, outFile } = parseArgs(process.argv.slice(2));
const keys = new Set();
let attempts = 0;
while (keys.size < count && attempts < count * 50) {
  attempts += 1;
  const token = randomToken(prefix);
  keys.add(`IMNT-PRO-${token}-${computeChecksum(token)}`);
}

const output = [...keys].join("\n") + "\n";
if (outFile) {
  const target = path.isAbsolute(outFile) ? outFile : path.join(ROOT, outFile);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, output, "utf8");
  console.log(`Wrote ${keys.size} keys to ${target}`);
} else {
  process.stdout.write(output);
}
