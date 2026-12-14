# 🖼️ Twibbon Kita

Website pembuat dan pengelola bingkai foto digital (**Twibbon**) berbasis browser yang cepat, gratis, tanpa login, dan tanpa watermark. Pengguna dapat memilih bingkai yang tersedia maupun mengunggah bingkai PNG kustom sendiri, mengatur posisi, zoom, serta rotasi foto, lalu mengunduh hasil beresolusi **PNG HD 1080 × 1080 px**.

🌐 **Live Demo:** [https://junizarmaulana.github.io/twibbon-kita/](https://junizarmaulana.github.io/twibbon-kita/)

---

## ✨ Fitur Utama

- **Editor Kanvas HD (`1080 × 1080 px`):** Alur 3 langkah yang bersih dan responsif (*1. Unggah Foto → 2. Atur Posisi, Zoom & Rotasi → 3. Unduh PNG HD*) tanpa watermark.
- **Unggah & Simpan Twibbon Kustom (IndexedDB):** Mendukung unggah bingkai PNG transparan kustom melalui halaman `create.html` lengkap dengan deteksi area transparan (*floodfill*) serta penyimpanan otomatis di browser (*IndexedDB*) agar bisa digunakan kembali kapan saja.
- **Desain Dark Editorial Monochrome + Electric Orange:** Tampilan modern bertema gelap (`#0B0D10`) dengan tipografi `Syne`, `Plus Jakarta Sans`, dan `JetBrains Mono`, aksen oranye (`#FF5A1F`), serta efek kursor interaktif (`antigravity-cursor.js`).
- **100% Client-Side & Privasi Terjaga:** Foto diproses sepenuhnya di browser perangkat pengguna dan tidak pernah dikirim ke server eksternal.

---

## 📁 Struktur Proyek

```text
twibbon-kita/
├── dist/
│   ├── index.html                  # Halaman utama (Hero, Statistik, Koleksi, Cara Kerja, Tentang)
│   ├── create.html                 # Halaman unggah & simpan bingkai twibbon kustom
│   ├── editor.html                 # Editor dinamis untuk bingkai kustom dari IndexedDB (?id=...)
│   ├── dad.html                    # Editor resmi bingkai DAD IMM
│   ├── mubes.html                  # Editor resmi bingkai MUBES HIMASTI 2026
│   └── assets/
│       ├── editorial.css           # Stylesheet utama Dark Editorial Monochrome & aksen oranye
│       ├── twibbon-store.js        # Modul CRUD penyimpanan bingkai berbasis IndexedDB
│       ├── antigravity-cursor.js   # Efek kursor gerak interaktif & spotlight (desktop)
│       ├── logo.png                # Logo resmi Twibbon Kita
│       └── *.png                   # Aset bingkai resmi
└── README.md                       # Dokumentasi proyek & panduan pengembangan
