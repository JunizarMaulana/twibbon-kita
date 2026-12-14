/**
 * Modul penyimpanan lokal berbasis IndexedDB untuk Twibbon Kustom (Twibbon Kita).
 * Menyediakan API asinkron untuk menyimpan, membaca, memperbarui, dan menghapus twibbon.
 */
(function (global) {
  'use strict';

  const DB_NAME = 'twibbon-kita-db';
  const DB_VERSION = 1;
  const STORE_NAME = 'twibbons';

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
      const req = store.put(record);

      req.onsuccess = () => resolve(record);
      req.onerror = () => reject(req.error || new Error('Gagal menyimpan twibbon ke IndexedDB.'));
      tx.oncomplete = () => db.close();
      tx.onerror = () => db.close();
    });
  }

  async function getAllTwibbons() {
    const db = await openDatabase();

    return new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();

      req.onsuccess = () => {
        const items = Array.isArray(req.result) ? req.result : [];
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

      req.onsuccess = () => resolve(req.result || null);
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

  global.TwibbonStore = {
    DB_NAME,
    STORE_NAME,
    saveTwibbon,
    getAllTwibbons,
    getTwibbonById,
    deleteTwibbon
  };
})(window);
