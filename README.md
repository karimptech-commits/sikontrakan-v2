# SiKontrakan V2

**Aplikasi manajemen kontrakan berbasis web untuk membantu pemilik properti dan penghuni mengelola aktivitas penyewaan dalam satu platform.**

## 1. Deskripsi Proyek

SiKontrakan V2 merupakan aplikasi web yang dikembangkan sebagai proyek tugas kelompok mata kuliah Front-End Development.

Aplikasi ini dirancang untuk mempermudah pengelolaan properti kontrakan, data penghuni, tagihan sewa, pembayaran, dan laporan kerusakan. Terdapat dua jenis pengguna utama, yaitu pemilik kontrakan (owner) dan penghuni (tenant), dengan halaman dan akses sesuai perannya.

Aplikasi dibangun menggunakan React, Vite, dan Supabase sebagai backend serta layanan database.

## 2. Fitur Utama

### Owner
- Dashboard untuk melihat informasi pengelolaan kontrakan.
- Melihat dan mengelola informasi pembayaran penghuni.
- Memeriksa bukti pembayaran.
- Menyetujui atau menolak pembayaran.
- Melihat laporan kerusakan dari penghuni.
- Mengubah status laporan menjadi menunggu, diproses, selesai, atau ditolak.

### Tenant
- Melihat informasi tagihan kontrakan.
- Melihat riwayat pembayaran.
- Mengirim bukti pembayaran.
- Mengelola informasi profil.
- Membuat laporan kerusakan beserta deskripsi dan foto.
- Memantau perkembangan status laporan kerusakan.

## 3. Teknologi yang Digunakan

| Teknologi | Kegunaan |
|---|---|
| React 19 | Membangun antarmuka pengguna |
| Vite 8 | Development server dan build aplikasi |
| JavaScript | Bahasa pemrograman utama |
| React Router DOM | Navigasi antarhalaman |
| Supabase | Database, autentikasi, dan penyimpanan file |
| CSS | Styling dan responsive layout |
| ESLint | Pemeriksaan kualitas kode |

## 4. Persyaratan Sistem

Sebelum menjalankan proyek, pastikan perangkat sudah memiliki:

- Node.js versi yang kompatibel dengan Vite 8.
- npm.
- Git.
- Akun dan project Supabase.

## 5. Instalasi

Clone repository:

```bash
git clone https://github.com/karimptech-commits/sikontrakan-v2.git
```

Masuk ke direktori proyek:

```bash
cd sikontrakan-v2
```

Instal dependency:

```bash
npm install
```

## 6. Konfigurasi Environment

Aplikasi menggunakan environment variable untuk menghubungkan frontend dengan Supabase.

Buat file `.env` di direktori utama proyek:

```env
VITE_SUPABASE_URL=https://your-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-supabase-publishable-key
```

Ganti nilai tersebut dengan URL project dan publishable key milik project Supabase yang digunakan.

**Catatan keamanan:** Jangan memasukkan secret key atau service role key Supabase ke dalam aplikasi frontend. Jangan commit file `.env` yang berisi konfigurasi pribadi.

## 7. Menjalankan Aplikasi

Jalankan development server:

```bash
npm run dev
```

Buka alamat lokal yang ditampilkan oleh Vite di terminal.

Untuk membuat production build:

```bash
npm run build
```

Untuk menjalankan pemeriksaan ESLint:

```bash
npm run lint
```

Untuk melihat hasil production build secara lokal:

```bash
npm run preview
```

## 8. Integrasi API dan Database

SiKontrakan V2 menggunakan Supabase sebagai layanan backend.

Integrasi dilakukan melalui Supabase JavaScript Client (`@supabase/supabase-js`).

Operasi data yang digunakan mencakup:

- Mengambil data properti, unit, penghuni, tagihan, pembayaran, dan laporan.
- Menambahkan data laporan kerusakan.
- Mengirim informasi dan bukti pembayaran.
- Memperbarui status pembayaran.
- Memperbarui status laporan kerusakan.
- Mengelola autentikasi pengguna.
- Mengunggah dan mengakses file melalui Supabase Storage.

Akses data dibatasi berdasarkan hak akses pengguna menggunakan Row Level Security (RLS) pada Supabase.

## 9. Struktur Direktori

```text
sikontrakan-v2/
├── public/
├── src/
│   ├── assets/
│   ├── components/
│   │   ├── AdminApp.jsx
│   │   ├── AdminReportsPage.jsx
│   │   ├── BillsPage.jsx
│   │   ├── LoginPage.jsx
│   │   ├── PaymentsPage.jsx
│   │   ├── ProfilePage.jsx
│   │   └── ReportsPage.jsx
│   ├── context/
│   │   └── AuthContext.jsx
│   ├── data/
│   │   └── mockData.js
│   ├── lib/
│   │   └── supabase.js
│   ├── App.jsx
│   ├── App.css
│   ├── index.css
│   └── main.jsx
├── .gitignore
├── index.html
├── package-lock.json
├── package.json
└── README.md
```

## 10. Anggota Kelompok

Proyek ini dikerjakan secara berkelompok dengan anggota:

1. Muhammad Bilal Dzakwan Razin
2. Pandu Rizki Karim
3. Fauzan Atillah

Setiap anggota berkontribusi dalam pengembangan aplikasi melalui repository GitHub kelompok.

Repository: https://github.com/karimptech-commits/sikontrakan-v2

## 11. Deployment dan Lisensi

**Deployment**

URL aplikasi: [Tambahkan URL deployment Vercel atau Netlify setelah deployment selesai]

**Repository**

https://github.com/karimptech-commits/sikontrakan-v2

**Lisensi dan penggunaan**

SiKontrakan V2 merupakan proyek akademik yang dikembangkan untuk memenuhi tugas kelompok dan Ujian Akhir Semester. Repository dibuat publik untuk kebutuhan pemeriksaan dan dokumentasi proyek.

---

Dikembangkan sebagai proyek pembelajaran Front-End Development.