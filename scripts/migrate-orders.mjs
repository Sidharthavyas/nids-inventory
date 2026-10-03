#!/usr/bin/env node
// One-time (and safe to repeat) migration for existing orders.
//
//   npm run migrate:orders            apply
//   npm run migrate:orders -- --dry   only show what would change
//
// What it does:
//   1. paymentMode   → 'PREPAID' on orders that have none (the app already treats them so)
//   2. deliveryDate  → null on orders that have none (never guessed from other dates)
//   3. orderNumber   → NID-1001, NID-1002 … for orders that have none, oldest first
//
// It does NOT rename or touch dueDate / completionDate, and it does not call Google.
// Existing open orders get their calendar events from "Sync now" on the Customers page.
// Reads MONGODB_URI from the environment or from .env.local / .env.

import fs from 'node:fs';
import path from 'node:path';
import mongoose from 'mongoose';

const dry = process.argv.includes('--dry') || process.argv.includes('--dry-run');

function loadEnvFile(file) {
  const full = path.join(process.cwd(), file);
  if (!fs.existsSync(full)) return;
  for (const line of fs.readFileSync(full, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)\s*$/);
    if (!m || process.env[m[1]] !== undefined) continue;
    let value = m[2];
    if (/^(['"]).*\1$/.test(value)) value = value.slice(1, -1);
    process.env[m[1]] = value;
  }
}

loadEnvFile('.env.local');
loadEnvFile('.env');

const uri = process.env.MONGODB_URI;
if (!uri) {
  console.error('MONGODB_URI is not set. Add it to .env.local or the environment first.');
  process.exit(1);
}

await mongoose.connect(uri, { bufferCommands: false });
const db = mongoose.connection.db;
const customers = db.collection('customers');
const counters = db.collection('counters');

console.log(dry ? 'Dry run — nothing will be written.\n' : 'Migrating orders…\n');

// 1. payment mode
const noMode = await customers.countDocuments({ paymentMode: { $exists: false } });
if (!dry && noMode) await customers.updateMany({ paymentMode: { $exists: false } }, { $set: { paymentMode: 'PREPAID' } });
console.log('paymentMode set to PREPAID on ' + noMode + ' order(s)');

// 2. delivery date field
const noDelivery = await customers.countDocuments({ deliveryDate: { $exists: false } });
if (!dry && noDelivery) await customers.updateMany({ deliveryDate: { $exists: false } }, { $set: { deliveryDate: null } });
console.log('deliveryDate added (empty) on ' + noDelivery + ' order(s)');
const deliveredWithout = await customers.countDocuments({ status: 'Delivered', deliveryDate: null });
if (deliveredWithout) {
  console.log('  note: ' + deliveredWithout + ' delivered order(s) have no delivery date — add it from Edit if you know it');
}

// 3. order numbers
const highest = await customers.find({ orderNumber: { $type: 'number' } }).sort({ orderNumber: -1 }).limit(1).toArray();
let next = Math.max(1000, highest.length ? highest[0].orderNumber : 0);
const unnumbered = await customers
  .find({ orderNumber: { $not: { $type: 'number' } } })
  .sort({ createdAt: 1, _id: 1 })
  .project({ _id: 1 })
  .toArray();
for (const doc of unnumbered) {
  next += 1;
  if (!dry) await customers.updateOne({ _id: doc._id, orderNumber: { $not: { $type: 'number' } } }, { $set: { orderNumber: next } });
}
if (!dry) await counters.updateOne({ _id: 'orderNumber' }, { $max: { seq: next } }, { upsert: true });
console.log('order numbers assigned to ' + unnumbered.length + ' order(s)' + (unnumbered.length ? ' (up to NID-' + next + ')' : ''));

await mongoose.disconnect();
console.log('\nDone. Next: open Customers and press "Sync now" to put open orders on Google Calendar.');
