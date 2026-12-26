# SiKontrakan V2

Aplikasi web manajemen rumah sewa/kontrakan yang menghubungkan **Pemilik/Pengelola (Admin)** dan **Penyewa/Penghuni (User)**. Proyek ini dibangun menggunakan HTML5 semantik, CSS3 modern, dan Vanilla JavaScript (ES6+) tanpa framework, dengan penyimpanan sementara `localStorage` dan sinkronisasi otomatis lintas tab melalui event `storage`.

## Fitur Utama

- **Pemisahan Portal Penghuni & Pengelola**: `index.html` (mobile-first) dan `admin.html` (dashboard responsif desktop & HP) memakai satu lapisan data bersama (`shared/db.js`).
- **Tanpa Pendaftaran Mandiri**: Akun penghuni dibuat manual oleh pengelola untuk mencegah akun palsu/duplikat; tautan lupa kata sandi, minta akun baru, dan bantuan langsung mengarah ke WhatsApp pengelola.
- **Pembayaran Multi-Bulan & Bayar Dimuka**: Pilihan cepat `3`, `6`, dan `12` bulan berurutan secara kronologis (didukung pembuatan tagihan otomatis 14 bulan mendatang oleh `ensureFutureBills()`). Pembayaran tunai (*cash*) dicatat langsung oleh pengelola beserta nota fisiknya.
- **Validasi Laporan Kerusakan Dua Arah**: Fitur Lapor Kerusakan penghuni terbuka hanya ketika seluruh tagihan berjalan sudah lunas (`Rp 0`) dan tidak ada pembayaran menunggu verifikasi. Penghuni mengunggah foto kondisi awal, lalu pengelola wajib melampirkan foto hasil perbaikan beserta catatan saat menandai **Selesai**.
- **Sinkronisasi Lintas Tab & Sesi Terpisah**: Sesi penghuni (`sikontrakan_v2_user_session`) dan pengelola (`sikontrakan_v2_admin_session`) dipisahkan sehingga kedua halaman dapat dibuka dan diuji bersamaan di satu browser.
- **PWA Ringan & Kompresi Foto**: Mendukung instalasi dasar ke layar utama HP (`manifest.json` + `sw.js`) dan kompresi otomatis foto unggahan (Canvas, maks. lebar 800px, JPEG kualitas `0.72`).
- **Cadangan Data & Pembersihan**: Export/import backup JSON, pemantauan kapasitas `localStorage`, penghapusan otomatis notifikasi lebih dari 30 hari, serta pembersihan permanen riwayat & lampiran penghuni nonaktif.

---

## Struktur Folder

```text
sikontrakan-v2/
├── index.html          # Portal Penghuni (User - Mobile-first)
├── admin.html          # Panel Pengelola (Admin - Responsive Desktop & HP)
├── manifest.json       # Konfigurasi dasar PWA (ikon SVG inline & shortcut)
├── sw.js               # Service Worker ringan untuk cache statis (aman di luar http/https)
├── shared/
│   └── db.js           # Lapisan data bersama (SiKontrakanDB), seed data, helper gambar & format
├── user/
│   ├── styles.css      # Stylesheet Portal Penghuni
│   └── app.js          # Logika Portal Penghuni
├── admin/
│   ├── styles.css      # Stylesheet Panel Pengelola
│   └── app.js          # Logika Panel Pengelola
└── README.md           # Dokumentasi & panduan penggunaan