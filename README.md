# 🖼️ Twibbon Kita

Website pembuat dan pengelola bingkai foto digital (**Twibbon**) berbasis browser yang cepat, gratis, tanpa login, dan tanpa watermark. Pengguna dapat memilih bingkai yang tersedia maupun mengunggah bingkai PNG kustom sendiri, mengatur posisi, zoom, serta rotasi foto, lalu mengunduh hasil beresolusi **PNG HD 1080 × 1080 px**.

🌐 **Live Demo:** [https://junizarmaulana.github.io/twibbon-kita/](https://junizarmaulana.github.io/twibbon-kita/)

---

## ✨ Fitur Utama

- **Editor Kanvas HD (`1080 × 1080 px`):** Unggah foto, geser, zoom, dan putar, lalu tambahkan teks, ikon, atau logo dengan pengaturan layer serta urungkan/ulangi. Hasil diunduh sebagai PNG tanpa watermark.
- **12 Bingkai Siap Pakai:** Ramadhan, Idulfitri, HUT RI, Batik, MPLS, LDKS, Berkemah, Wisuda, Ulang Tahun, Jaga Laut, DAD IMM, dan MUBES HIMASTI 2026.
- **Unggah & Simpan Twibbon Kustom (IndexedDB):** Mendukung unggah bingkai PNG transparan kustom melalui halaman `create.html` lengkap dengan deteksi area transparan (*floodfill*) serta penyimpanan otomatis di browser (*IndexedDB*) agar bisa digunakan kembali kapan saja.
- **Desain Abu Terang + Oranye:** Tipografi `Onest` dan `Geist Pixel`, ilustrasi komputer 3D, serta animasi halus yang mengikuti pengaturan *reduced motion* perangkat.
- **100% Client-Side & Privasi Terjaga:** Foto diproses sepenuhnya di browser perangkat pengguna dan tidak pernah dikirim ke server eksternal.

---

## 📁 Struktur Proyek

```text
twibbon-kita/
├── dist/
│   ├── index.html                  # Halaman utama (Hero, Koleksi, Cara Kerja, Tentang)
│   ├── create.html                 # Halaman unggah & simpan bingkai twibbon kustom
│   ├── editor.html                 # Editor bingkai bawaan dan kustom (?id=...)
│   ├── dad.html                    # Editor resmi bingkai DAD IMM
│   ├── mubes.html                  # Editor resmi bingkai MUBES HIMASTI 2026
│   ├── js/
│   │   ├── editor-canvas.js        # Editor kanvas berbasis Fabric.js
│   │   ├── custom-twibbon-db.js    # Penyimpanan bingkai kustom di IndexedDB
│   │   ├── twibbon-bawaan.js       # Daftar bingkai bawaan
│   │   └── motion.js               # Animasi kemunculan saat digulir
│   └── assets/
│       ├── editorial.css           # Tema utama dan variabel warna
│       ├── home.css, create.css, editor.css  # Gaya tiap halaman
│       ├── motion.css              # Animasi
│       ├── bingkai/                # Gambar bingkai bawaan (WebP)
│       └── logo.png                # Logo resmi Twibbon Kita
└── README.md                       # Dokumentasi proyek & panduan pengembangan
```

🛠️ Menjalankan & Mengembangkan Secara Lokal
1. Clone Repositori

git clone [https://github.com/JunizarMaulana/twibbon-kita.git](https://github.com/JunizarMaulana/twibbon-kita.git)
cd twibbon-kita

2. Jalankan Server Statis Lokal
Buka dist/index.html melalui server lokal agar fitur IndexedDB dan ekspor kanvas berjalan optimal:

Bash
python -m http.server 4173 --directory dist
Kemudian buka http://localhost:4173 di browser (atau gunakan ekstensi Live Server di VS Code pada dist/index.html).

3. Panduan Pengembangan
Menambah Bingkai Bawaan Baru: Simpan bingkai WebP transparan (1080 × 1080 px) ke `dist/assets/bingkai/<nama>.webp`, daftarkan di `dist/js/twibbon-bawaan.js`, lalu tambahkan kartunya di `dist/index.html` dengan tautan `editor.html?id=bawaan-<nama>`.

Menyesuaikan Tema & Warna: Ubah variabel di `:root` (misalnya `--accent` dan `--bg`) pada `dist/assets/editorial.css`.

Mengelola Penyimpanan Kustom: Logika penyimpanan, pembacaan, dan penghapusan bingkai berada di `dist/js/custom-twibbon-db.js`.

4. Deploy ke GitHub Pages
Bash
git add .
git commit -m "feat: pembaruan fitur atau tampilan twibbon-kita"
git push origin main
🔒 Privasi
Foto diproses sepenuhnya di browser perangkat pengguna dan tidak dikirim ke server mana pun.

👨‍💻 Pengembang
Nama: Junizar Maulana
