# CamsGo API

REST API untuk aplikasi Android **CamsGo (CampusGo)**, media sosial khusus masyarakat kampus UMY.

Project Akhir Pengembangan Aplikasi Mobile 2026, Kelas C
Safira Dwi Khairunisa (20240140173)

- Repository API: https://github.com/bluppira/0173_API_CamsGo
- Repository mobile: https://github.com/bluppira/0173_CamsGo

## 1. Teknologi

| Bagian | Teknologi |
|---|---|
| Runtime | Node.js |
| Framework | Express |
| Database | PostgreSQL (Neon Cloud) dengan library `pg` |
| Autentikasi | JWT: access token 15 menit, refresh token 7 hari (disimpan di tabel `refresh_tokens`) |
| Keamanan password | bcrypt |
| Konfigurasi | dotenv, cors |

## 2. Struktur Folder

```
0173_API_CamsGo
├── src
│   ├── config        # db.js (koneksi Neon, waktu dibaca sebagai UTC)
│   ├── controllers   # auth, user, post, comment, todo, notification
│   ├── middleware    # auth.js (verifikasi access token)
│   ├── routes        # auth, users, posts, comments, todos, notifications
│   └── utils         # validators.js
├── server.js         # titik masuk, pendaftaran route, log request
├── .env              # TIDAK di-commit
└── package.json
```

## 3. Cara Menjalankan

1. Install dependensi:
   ```
   npm install
   ```
2. Buat file `.env` di folder utama:
   ```
   PORT=3000
   DATABASE_URL=postgresql://<user>:<password>@<host>/<database>?sslmode=require
   JWT_SECRET=<string acak panjang>
   JWT_REFRESH_SECRET=<string acak panjang lain>
   ALLOWED_EMAIL_DOMAIN=mail.umy.ac.id
   ```
3. Jalankan server:
   ```
   node server.js
   ```
   Jika berhasil, muncul `Server jalan di port 3000`. Cek di browser: `http://localhost:3000/`.
4. Untuk emulator Android, jalankan `adb reverse tcp:3000 tcp:3000`.

## 4. Tabel Database

`users`, `refresh_tokens`, `posts`, `hashtags`, `post_hashtags`, `post_likes`, `comments`, `channels`, `channel_members`, `messages`, `notifications`, `todos`.

Peran pengguna (`role`): `MAHASISWA` (bawaan saat aktivasi), `DOSEN`, dan `ADMIN`.

## 5. Daftar Endpoint

Semua endpoint selain `/auth/*` wajib menyertakan header `Authorization: Bearer <access token>`.

### Auth
| Method | Endpoint | Fungsi |
|---|---|---|
| POST | `/auth/activate` | Aktivasi akun pada login pertama (email kampus + password) |
| POST | `/auth/login` | Login, menghasilkan access token dan refresh token |
| POST | `/auth/refresh` | Meminta access token baru |
| POST | `/auth/logout` | Mencabut refresh token |

### Pengguna
| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/users/me` | Data pengguna yang login |
| PUT | `/users/me` | Ubah nama panggilan dan bio |
| GET | `/users/:id` | Profil publik pengguna lain (tanpa email) |
| GET | `/users/:id/posts` | Post milik pengguna tersebut |

### Post dan Komentar
| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/posts?q=&mine=1` | Feed + cari (isi, #hashtag, nama), `mine=1` untuk post sendiri |
| GET | `/posts/:id` | Detail post |
| POST | `/posts` | Buat post (hashtag diambil otomatis dari isi) |
| PUT | `/posts/:id` | Ubah post (pemilik) |
| DELETE | `/posts/:id` | Hapus post (pemilik atau admin) |
| POST | `/posts/:id/like` | Like / batal like |
| GET | `/posts/:id/comments?q=` | Daftar + cari komentar |
| POST | `/posts/:id/comments` | Tambah komentar (notifikasi ke pemilik post dan pengguna yang di-@sebut) |
| PUT | `/comments/:id` | Ubah komentar (pemilik) |
| DELETE | `/comments/:id` | Hapus komentar (pemilik atau admin) |

### To Do
| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/todos?q=` | Daftar + cari tugas milik sendiri |
| GET | `/todos/:id` | Detail tugas |
| POST | `/todos` | Tambah tugas (tenggat harus di masa depan) |
| PUT | `/todos/:id` | Ubah tugas |
| PATCH | `/todos/:id/done` | Tandai selesai / belum |
| DELETE | `/todos/:id` | Hapus tugas |

### Notifikasi
| Method | Endpoint | Fungsi |
|---|---|---|
| GET | `/notifications?q=&type=` | Daftar + cari (kata kunci, tipe `COMMENT` / `ANNOUNCEMENT` / `MESSAGE`) |
| GET | `/notifications/unread-count` | Jumlah belum dibaca (lencana) |
| PATCH | `/notifications/:id/read` | Tandai satu terbaca |
| PATCH | `/notifications/read-all` | Tandai semua terbaca |
| DELETE | `/notifications/:id` | Hapus notifikasi |

## 6. Validasi di Server

- Email hanya `@mail.umy.ac.id`, sebelum @ hanya huruf kecil, angka, dan titik.
- Password hanya huruf dan angka, 6–64 karakter, disimpan dalam bentuk hash bcrypt.
- Nama lengkap diambil dari email. Nama panggilan awal = bagian sebelum @.
- Post dan komentar maksimal 500 kata.
- Tenggat To Do tidak boleh waktu yang sudah lewat.
- Nama panggilan 3–30 karakter dan unik. Bio maksimal 160 karakter.
- Ubah data hanya oleh pemiliknya. Admin dapat menghapus post dan komentar.

## 7. Progress Mingguan

Linimasa berikut disusun dari riwayat git commit.

### Pertemuan … (20 November 2026)
- **Initial commit** (`906df17`): kerangka server Express.

### Pertemuan … (17 Desember 2026)
- **Aktivasi akun menggantikan OTP** (`aa27432`, `69145ae`): endpoint aktivasi di authController dan route `/auth/activate`.
- **Data pengguna** (`ffaf441`): endpoint `/users/me` disesuaikan dengan kolom `full_name`.

### Pertemuan … (20 Desember 2026)
- **Validasi** (`c10a372`, `e24081a`): validator email, password, jumlah kata, dan tanggal; aktivasi akun dengan nama dari email.
- **Gitignore** (`f83dd4f`): `node_modules` dan `.env` tidak ikut di-commit.
- **Post** (`d39c244`, `fddf907`): CRUDS post, pencarian, hashtag, like, dan route dengan verifikasi token.
- **Zona waktu** (`2c014d8`): timestamp dibaca sebagai UTC agar waktu tidak bergeser.

### Pertemuan … (22 Desember 2026)
- **To Do** (`9233562`, `3e433b8`): CRUDS tugas, cari, tandai selesai, validasi tenggat, dan pendaftaran route.

### Pertemuan … (23 Desember 2026)
- **Komentar** (`1c6ed25`): CRUDS komentar, notifikasi untuk pemilik post dan pengguna yang di-@sebut.
- **Notifikasi** (`aca54b0`): daftar, cari, tandai terbaca, hapus, dan jumlah belum dibaca.
- **Pengguna** (`c6deee4`): profil publik, post milik pengguna, dan ubah profil.
- **Server** (`bd71365`): pendaftaran route users, comments, dan notifications.
