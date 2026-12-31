/**
 * Modul IndexedDB untuk fitur "Tambah Desain Twibbon" (Twibbon Kita).
 * Nama dan versi database sengaja dipertahankan agar twibbon yang sudah
 * tersimpan di browser pengguna tetap terbaca. Record lama tanpa `kategori`
 * otomatis dianggap berkategori "Lainnya".
 */
(function (global) {
  'use strict';

  const DB_NAME = 'twibbon-kita-db';
  const DB_VERSION = 1;
  const STORE_NAME = 'twibbons';

  const KATEGORI = ['Organisasi', 'Kampus', 'Acara', 'Komunitas', 'Kampanye', 'Lainnya'];
  const KATEGORI_DEFAULT = 'Lainnya';

  function normalizeKategori(value) {
    return KATEGORI.includes(value) ? value : KATEGORI_DEFAULT;
  }

  function withKategori(record) {
    return record ? { ...record, kategori: normalizeKategori(record.kategori) } : null;
  }

  function openDatabase() {
    return new Promise((resolve, reject) => {
      if (!('indexedDB' in global)) {
        reject(new Error('Browser Anda tidak mendukung IndexedDB.'));
        return;
      }

      const request = global.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (event) => {
        const db = event.target.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('tanggalDibuat', 'tanggalDibuat', { unique: false });
        }
      };

      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error('Gagal membuka IndexedDB.'));
    });
  }

  function generateId() {
    if (global.crypto && typeof global.crypto.randomUUID === 'function') {
      return 'twb-' + global.crypto.randomUUID().slice(0, 8);
    }
    return 'twb-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7);
  }

  function normalizeRecord(input) {
    const now = new Date().toISOString();
    return {
      id: input.id || generateId(),
      judul: String(input.judul || '').trim() || 'Twibbon Kustom',
      kategori: normalizeKategori(input.kategori),
      deskripsi: String(input.deskripsi || '').trim(),
      dataUrl: String(input.dataUrl || ''),
      tanggalDibuat: input.tanggalDibuat || now
    };
  }

  async function saveTwibbon(payload) {
    if (!payload || !payload.dataUrl) {
      throw new Error('Data gambar bingkai PNG tidak boleh kosong.');
    }

    const record = normalizeRecord(payload);
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.put(record);

      // Tunggu commit transaksi: kuota penuh baru terdeteksi di tahap ini.
      tx.oncomplete = () => { db.close(); resolve(record); };
      tx.onabort = () => {
        db.close();
        const penuh = tx.error && tx.error.name === 'QuotaExceededError';
        reject(penuh
          ? new Error('Penyimpanan browser penuh. Hapus beberapa twibbon kustom lalu coba lagi.')
          : tx.error || new Error('Gagal menyimpan twibbon ke IndexedDB.'));
      };
    });
  }

  async function getAllTwibbons() {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();

      req.onsuccess = () => {
        const items = (req.result || []).map(withKategori);
        items.sort((a, b) => new Date(b.tanggalDibuat).getTime() - new Date(a.tanggalDibuat).getTime());
        resolve(items);
      };
      req.onerror = () => reject(req.error || new Error('Gagal membaca daftar twibbon.'));
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  }

  async function getTwibbonById(id) {
    if (!id) return null;
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.get(id);

      req.onsuccess = () => resolve(withKategori(req.result));
      req.onerror = () => reject(req.error || new Error('Gagal memuat twibbon dari IndexedDB.'));
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  }

  async function deleteTwibbon(id) {
    if (!id) return false;
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.delete(id);

      req.onsuccess = () => resolve(true);
      req.onerror = () => reject(req.error || new Error('Gagal menghapus twibbon.'));
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  }

  global.CustomTwibbonDB = {
    KATEGORI,
    KATEGORI_DEFAULT,
    saveTwibbon,
    getAllTwibbons,
    getTwibbonById,
    deleteTwibbon
  };
})(window);
