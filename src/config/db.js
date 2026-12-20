/*
 * File    : db.js
 * Fungsi  : Koneksi ke database PostgreSQL (Neon).
 * Isi     : Pool koneksi dengan SSL untuk database cloud, dan pembacaan
 *           kolom TIMESTAMP sebagai UTC supaya waktu tidak bergeser 7 jam.
 */
const { Pool, types } = require('pg');
require('dotenv').config();

// Kolom TIMESTAMP (tanpa zona waktu) disimpan Neon dalam UTC.
// Tanpa ini, Node membacanya sebagai jam lokal (WIB) sehingga bergeser 7 jam.
// 1114 = kode tipe TIMESTAMP di PostgreSQL.
types.setTypeParser(1114, (s) => new Date(s.replace(' ', 'T') + 'Z'));

const raw = process.env.DATABASE_URL || '';
const url = raw.split('?')[0];
const isLocal = url.includes('localhost') || url.includes('127.0.0.1');

const pool = new Pool({
  connectionString: url,
  ssl: isLocal ? false : { rejectUnauthorized: false },
});

module.exports = pool;