/**
 * Bingkai bawaan situs yang dibuka lewat editor.html?id=bawaan-<nama>.
 * Gambarnya ada di assets/bingkai/<nama>.webp. Muat setelah custom-twibbon-db.js.
 */
(function (global) {
  'use strict';

  const PREFIX = 'bawaan-';
  const BINGKAI = {
    "ramadhan": { judul: "Marhaban ya Ramadhan", kategori: "Hari besar", deskripsi: "Jendela masjid emas dengan lentera dan bulan sabit." },
    "idulfitri": { judul: "Selamat Idulfitri", kategori: "Hari besar", deskripsi: "Ketupat anyaman di atas kuning cerah, lengkap dengan ucapan maaf lahir batin." },
    "hut-ri": { judul: "Dirgahayu Indonesia", kategori: "Hari besar", deskripsi: "Merah putih, umbul-umbul, dan kerupuk lomba tujuh belasan." },
    "batik": { judul: "Bangga Berbatik", kategori: "Hari besar", deskripsi: "Jendela gunungan dengan motif kawung dan mega mendung." },
    "mpls": { judul: "Siap Ikut MPLS", kategori: "Sekolah", deskripsi: "Fotomu tampil di kartu pengenal siswa baru." },
    "ldks": { judul: "LDKS Level Up", kategori: "Sekolah", deskripsi: "Gaya gim piksel untuk latihan kepemimpinan siswa." },
    "berkemah": { judul: "Siap Berkemah", kategori: "Sekolah", deskripsi: "Bingkai kayu di bawah langit malam, dengan tenda dan api unggun." },
    "wisuda": { judul: "Resmi Wisuda", kategori: "Sekolah", deskripsi: "Toga, ijazah, dan daun laurel emas untuk hari kelulusan." },
    "ulang-tahun": { judul: "Selamat Ulang Tahun", kategori: "Umum", deskripsi: "Balon, kue, dan konfeti untuk yang sedang berulang tahun." },
    "jaga-laut": { judul: "Jaga Laut Kita", kategori: "Umum", deskripsi: "Jendela kapal di antara terumbu karang untuk kampanye kurangi plastik." }
  };

  const db = global.CustomTwibbonDB;
  const ambilKustom = db.getTwibbonById;

  db.getTwibbonById = async function (id) {
    if (!String(id).startsWith(PREFIX)) return ambilKustom(id);
    const nama = id.slice(PREFIX.length);
    if (!Object.hasOwn(BINGKAI, nama)) return null;
    return { id, ...BINGKAI[nama], dataUrl: 'assets/bingkai/' + nama + '.webp' };
  };
})(window);
