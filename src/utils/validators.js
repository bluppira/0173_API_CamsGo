// ===== Aturan validasi yang dipakai bersama =====
const DOMAIN = (process.env.ALLOWED_EMAIL_DOMAIN || 'mail.umy.ac.id').toLowerCase();
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Sebelum @: huruf kecil/angka, boleh dipisah titik (tidak di awal/akhir, tidak dobel)
const EMAIL_RE = new RegExp(`^[a-z0-9]+(\\.[a-z0-9]+)*@${escapeRe(DOMAIN)}$`);
// Password: hanya huruf dan angka, 6–64 karakter
const PASSWORD_RE = /^[A-Za-z0-9]{6,64}$/;

const MAX_POST_WORDS = 500;

exports.DOMAIN = DOMAIN;
exports.MAX_POST_WORDS = MAX_POST_WORDS;
exports.isValidCampusEmail = (email) => EMAIL_RE.test(email);
exports.isValidPassword = (pw) => PASSWORD_RE.test(pw);

// Menghitung kata (dipisah spasi/baris baru)
exports.countWords = (text) => (text || '').trim().split(/\s+/).filter(Boolean).length;

// true jika waktu yang diberikan masih di masa depan (dibanding jam server)
exports.isFutureDate = (value) => {
  const d = new Date(value);
  return !isNaN(d.getTime()) && d.getTime() > Date.now();
};