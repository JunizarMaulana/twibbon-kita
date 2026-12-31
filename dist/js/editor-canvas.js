/**
 * Editor twibbon interaktif (Fabric.js 7) — kanvas 1080 × 1080.
 *
 * Urutan layer dikunci lewat properti `role` dan selalu ditegakkan enforceOrder():
 *   0. photo   — foto pengguna (paling bawah)
 *   1. frame   — bingkai PNG, tidak bisa dipilih/digeser
 *   2. element — teks, ikon, logo/stiker (selalu di atas bingkai)
 */
(function () {
  'use strict';

  const SIZE = 1080;
  const ROLE_ORDER = { photo: 0, frame: 1, element: 2 };
  const ACCENT = '#FF5A1F';
  const FABRIC_FALLBACK = 'https://unpkg.com/fabric@7.4.0/dist/index.min.js';
  const FABRIC_SRI = 'sha384-T2IWa4YW4tn/gJpR880CrMehXQvwxwaRgQszdzYPA6jBbKH9sPZuTf9YrN/PqNP6';
  const ICON_API = 'https://api.iconify.design';
  const ICON_LIMIT = 60;
  // Koleksi ini berisi animasi SMIL; frame diamnya sering kosong di kanvas.
  const ANIMATED_PREFIXES = new Set(['line-md', 'svg-spinners']);
  const MAX_FILE = 15 * 1024 * 1024;
  const HISTORY_LIMIT = 60;
  const FONTS = [
    'Inter', 'Poppins', 'Montserrat', 'Oswald', 'Anton', 'Bebas Neue',
    'Playfair Display', 'Lobster', 'Pacifico', 'JetBrains Mono'
  ];

  // Properti yang direkam riwayat Undo/Redo. Gambar/ikon disimpan sebagai
  // referensi objek, jadi foto besar tidak diduplikasi di memori.
  const TRANSFORM_PROPS = ['left', 'top', 'scaleX', 'scaleY', 'angle'];
  const TEXT_PROPS = [
    'text', 'fontFamily', 'fontSize', 'fill', 'fontWeight', 'fontStyle',
    'textAlign', 'stroke', 'strokeWidth'
  ];

  const $ = (id) => document.getElementById(id);

  let canvas = null;
  let frameObj = null;
  let record = null;
  let hole = { x: 0, y: 0, w: SIZE, h: SIZE, cx: SIZE / 2, cy: SIZE / 2 };
  let handleRatio = 1;

  let history = [];
  let historyIndex = -1;
  let restoring = false;

  /* ---------- Utilitas ---------- */

  function showToast(message) {
    const toast = $('toast');
    toast.textContent = message;
    toast.classList.add('show');
    clearTimeout(showToast.t);
    showToast.t = setTimeout(() => toast.classList.remove('show'), 2600);
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const s = document.createElement('script');
      s.src = src;
      s.integrity = FABRIC_SRI;
      s.crossOrigin = 'anonymous';
      s.onload = resolve;
      s.onerror = () => reject(new Error('Fabric.js gagal dimuat. Periksa koneksi internet lalu muat ulang halaman.'));
      document.head.appendChild(s);
    });
  }

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Gambar tidak dapat dibaca. Coba file lain.'));
      img.src = src;
    });
  }

  /** Membaca file gambar; sisi terpanjang dibatasi agar hemat memori. */
  async function readImageFile(file, maxSide) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) {
      throw new Error('Gunakan file JPG, PNG, atau WebP.');
    }
    if (file.size > MAX_FILE) throw new Error('Ukuran file maksimal 15 MB.');

    const url = URL.createObjectURL(file);
    try {
      const img = await loadImage(url);
      const ratio = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(img.naturalWidth * ratio));
      c.height = Math.max(1, Math.round(img.naturalHeight * ratio));
      const cx = c.getContext('2d');
      cx.imageSmoothingQuality = 'high';
      cx.drawImage(img, 0, 0, c.width, c.height);
      return c;
    } finally {
      URL.revokeObjectURL(url);
    }
  }

  /** Mencari kotak area transparan bingkai (lubang interior diutamakan). */
  function detectHole(img) {
    const c = document.createElement('canvas');
    c.width = SIZE;
    c.height = SIZE;
    const cx = c.getContext('2d', { willReadFrequently: true });
    cx.drawImage(img, 0, 0, SIZE, SIZE);
    const data = cx.getImageData(0, 0, SIZE, SIZE).data;
    const total = SIZE * SIZE;
    const clear = new Uint8Array(total);
    for (let i = 0; i < total; i++) clear[i] = data[i * 4 + 3] < 200 ? 1 : 0;

    const outer = new Uint8Array(total);
    const queue = new Int32Array(total);
    let head = 0, tail = 0;
    const push = (x, y) => {
      const i = y * SIZE + x;
      if (!clear[i] || outer[i]) return;
      outer[i] = 1;
      queue[tail++] = i;
    };
    for (let k = 0; k < SIZE; k++) {
      push(k, 0);
      push(k, SIZE - 1);
      push(0, k);
      push(SIZE - 1, k);
    }
    while (head < tail) {
      const i = queue[head++];
      const x = i % SIZE;
      const y = (i / SIZE) | 0;
      if (x > 0) push(x - 1, y);
      if (x < SIZE - 1) push(x + 1, y);
      if (y > 0) push(x, y - 1);
      if (y < SIZE - 1) push(x, y + 1);
    }

    const bounds = (test) => {
      let x0 = SIZE, y0 = SIZE, x1 = -1, y1 = -1;
      for (let i = 0; i < total; i++) {
        if (!test(i)) continue;
        const x = i % SIZE;
        const y = (i / SIZE) | 0;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
      return x1 < 0 ? null : { x: x0, y: y0, w: x1 - x0 + 1, h: y1 - y0 + 1 };
    };
    const b = bounds((i) => clear[i] && !outer[i]) || bounds((i) => clear[i]) ||
      { x: 0, y: 0, w: SIZE, h: SIZE };
    return { ...b, cx: b.x + b.w / 2, cy: b.y + b.h / 2 };
  }

  /* ---------- Objek & urutan layer ---------- */

  const getPhoto = () => canvas.getObjects().find((o) => o.role === 'photo') || null;
  const getElements = () => canvas.getObjects().filter((o) => o.role === 'element');
  const getActive = () => canvas.getActiveObject() || null;
  const activeOf = (kind) => {
    const o = getActive();
    return o && o.kind === kind ? o : null;
  };

  function enforceOrder() {
    const sorted = canvas.getObjects()
      .map((o, i) => ({ o, i }))
      .sort((a, b) => ROLE_ORDER[a.o.role] - ROLE_ORDER[b.o.role] || a.i - b.i);
    sorted.forEach(({ o }, i) => {
      if (canvas.getObjects()[i] !== o) canvas.moveObjectTo(o, i);
    });
  }

  function styleHandles(obj) {
    obj.set({
      borderColor: ACCENT,
      cornerColor: '#F8FAFC',
      cornerStrokeColor: ACCENT,
      transparentCorners: false,
      cornerStyle: 'circle',
      cornerSize: 13 * handleRatio,
      touchCornerSize: 30 * handleRatio,
      borderScaleFactor: 1.6 * handleRatio
    });
    // Skala selalu proporsional: pegangan sisi disembunyikan.
    obj.setControlsVisibility({ ml: false, mr: false, mt: false, mb: false });
    if (obj.controls.mtr) obj.controls.mtr.offsetY = -34 * handleRatio;
    obj.setCoords();
  }

  function addObject(obj, role, kind) {
    obj.role = role;
    obj.kind = kind;
    styleHandles(obj);
    canvas.add(obj);
    enforceOrder();
    canvas.setActiveObject(obj);
    canvas.requestRenderAll();
  }

  function fitCanvas() {
    const width = $('canvasWrap').clientWidth;
    if (!width) return;
    canvas.setDimensions({ width: width + 'px', height: width + 'px' }, { cssOnly: true });
    canvas.calcOffset();
    handleRatio = SIZE / width;
    canvas.getObjects().forEach((o) => { if (o.role !== 'frame') styleHandles(o); });
    canvas.requestRenderAll();
  }

  /* ---------- Riwayat (Undo/Redo) ---------- */

  function snapshot() {
    return canvas.getObjects().filter((o) => o.role !== 'frame').map((obj) => {
      const props = {};
      TRANSFORM_PROPS.concat(obj.kind === 'text' ? TEXT_PROPS : []).forEach((p) => { props[p] = obj[p]; });
      return { obj, props, tint: obj.tint };
    });
  }

  function sameState(a, b) {
    return a.length === b.length && a.every((x, i) => {
      const y = b[i];
      return x.obj === y.obj && x.tint === y.tint &&
        Object.keys(x.props).every((k) => x.props[k] === y.props[k]);
    });
  }

  function commit() {
    if (restoring) return;
    const state = snapshot();
    if (historyIndex >= 0 && sameState(state, history[historyIndex])) return;
    history = history.slice(0, historyIndex + 1);
    history.push(state);
    if (history.length > HISTORY_LIMIT) history.shift();
    historyIndex = history.length - 1;
    syncUI();
  }

  function travel(step) {
    const editing = activeOf('text');
    if (editing && editing.isEditing) editing.exitEditing();
    const target = historyIndex + step;
    if (target < 0 || target >= history.length) return;

    restoring = true;
    historyIndex = target;
    canvas.discardActiveObject();
    canvas.getObjects().filter((o) => o.role !== 'frame').forEach((o) => canvas.remove(o));
    history[target].forEach(({ obj, props, tint }) => {
      obj.set(props);
      if (obj.kind === 'icon') applyTint(obj, tint);
      if (obj.kind === 'text') obj.initDimensions();
      obj.setCoords();
      canvas.add(obj);
    });
    enforceOrder();
    canvas.requestRenderAll();
    restoring = false;
    syncUI();
  }

  /* ---------- Foto ---------- */

  function resetPhoto(photo) {
    photo.baseScale = Math.max(hole.w / photo.width, hole.h / photo.height);
    photo.set({
      left: hole.cx, top: hole.cy, angle: 0,
      scaleX: photo.baseScale, scaleY: photo.baseScale
    });
    photo.setCoords();
    canvas.requestRenderAll();
  }

  async function setPhoto(file) {
    if (!file) return;
    try {
      const source = await readImageFile(file, 3000);
      const old = getPhoto();
      const photo = new fabric.FabricImage(source, { originX: 'center', originY: 'center' });
      resetPhoto(photo);
      if (old) canvas.remove(old);
      addObject(photo, 'photo', 'photo');
      commit();
      showToast('Foto dimuat. Geser, perbesar, atau putar di kanvas.');
    } catch (err) {
      showToast(err.message);
    }
  }

  /* ---------- Teks ---------- */

  async function ensureFont(obj) {
    const spec = `${obj.fontStyle} ${obj.fontWeight} 40px "${obj.fontFamily}"`;
    try {
      await document.fonts.load(spec, obj.text || 'A');
    } catch (err) {
      console.warn('Font gagal dimuat:', obj.fontFamily, err);
    }
    fabric.cache.clearFontCache(obj.fontFamily);
    obj.initDimensions();
    obj.set('dirty', true);
    obj.setCoords();
    canvas.requestRenderAll();
  }

  async function addText() {
    const text = new fabric.IText('Teks Anda', {
      left: SIZE / 2, top: SIZE / 2, originX: 'center', originY: 'center',
      fontFamily: 'Poppins', fontSize: 84, fontWeight: 'bold', fontStyle: 'normal',
      fill: '#FFFFFF', stroke: '#0B0D10', strokeWidth: 0, textAlign: 'center',
      paintFirst: 'stroke', strokeLineJoin: 'round'
    });
    addObject(text, 'element', 'text');
    commit();
    await ensureFont(text);
    $('textValue').focus();
    $('textValue').select();
  }

  /** Menggabungkan hasil resize ke fontSize supaya angka ukuran selalu benar. */
  function normalizeText(obj) {
    if (obj.scaleX === 1 && obj.scaleY === 1) return;
    const s = obj.scaleX;
    obj.set({
      fontSize: Math.max(8, Math.round(obj.fontSize * s)),
      strokeWidth: Math.round(obj.strokeWidth * s * 10) / 10,
      scaleX: 1, scaleY: 1
    });
    obj.initDimensions();
    obj.setCoords();
  }

  function updateText(props, reloadFont) {
    const obj = activeOf('text');
    if (!obj) return;
    obj.set(props);
    obj.initDimensions();
    obj.setCoords();
    canvas.requestRenderAll();
    if (reloadFont) ensureFont(obj);
    syncUI();
  }

  /* ---------- Ikon (Iconify) ---------- */

  const iconParts = (obj) => (obj instanceof fabric.Group ? obj.getObjects() : [obj]);
  const isPaint = (v) => Boolean(v) && v !== 'none' && v !== 'transparent';

  /** tint = null mengembalikan warna asli (ikon multiwarna). */
  function applyTint(obj, tint) {
    obj.tint = tint;
    if (obj.isRasterIcon) {
      obj.filters = tint
        ? [new fabric.filters.BlendColor({ color: tint, mode: 'tint', alpha: 1 })]
        : [];
      obj.applyFilters();
    } else {
      iconParts(obj).forEach((part, i) => {
        const base = obj.basePaint[i];
        part.set({
          fill: tint && isPaint(base.fill) ? tint : base.fill,
          stroke: tint && isPaint(base.stroke) ? tint : base.stroke,
          dirty: true
        });
      });
    }
    obj.set('dirty', true);
  }

  const svgUrl = (svg) => 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);

  async function buildIcon(svg, multicolor) {
    const colored = svg.replace(/currentColor/g, ACCENT);
    let obj = null;
    // Mask/filter tidak didukung parser Fabric; ikon seperti itu dimuat sebagai gambar SVG.
    if (!/<(mask|filter|foreignObject|style|image)\b/i.test(colored)) {
      const parsed = await fabric.loadSVGFromString(colored);
      const parts = parsed.objects.filter(Boolean);
      if (parts.length) {
        obj = fabric.util.groupSVGElements(parts, parsed.options);
        obj.basePaint = iconParts(obj).map((p) => ({ fill: p.fill, stroke: p.stroke }));
      }
    }
    if (!obj) {
      const img = await loadImage(svgUrl(colored));
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      obj = new fabric.FabricImage(c);
      obj.isRasterIcon = true;
    }
    obj.multicolor = multicolor;
    applyTint(obj, multicolor ? null : ACCENT);
    return obj;
  }

  async function addIcon(icon, button) {
    button.disabled = true;
    try {
      const obj = await buildIcon(iconSvg(icon, 1024), icon.multicolor);
      const scale = 220 / Math.max(obj.width, obj.height);
      obj.set({
        originX: 'center', originY: 'center',
        left: SIZE / 2, top: SIZE / 2, scaleX: scale, scaleY: scale
      });
      obj.title = icon.name.split(':')[1].replace(/-/g, ' ');
      addObject(obj, 'element', 'icon');
      commit();
    } catch (err) {
      console.error(err);
      showToast('Ikon ini tidak dapat ditambahkan. Coba ikon lain.');
    } finally {
      button.disabled = false;
    }
  }

  function iconSvg(icon, height) {
    const width = Math.round((height * icon.w) / icon.h);
    return `<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" width="${width}" height="${height}" viewBox="${icon.x} ${icon.y} ${icon.w} ${icon.h}">${icon.body}</svg>`;
  }

  async function fetchIconify(path, signal) {
    const res = await fetch(ICON_API + path, { signal });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    return res.json();
  }

  const iconCache = new Map();

  /**
   * Isi SVG diambil per koleksi lewat endpoint JSON massal. Mengambil satu file
   * .svg per ikon cepat terkena batas laju Iconify (HTTP 429).
   */
  async function fetchIcons(q, signal) {
    if (iconCache.has(q)) return iconCache.get(q);
    const found = await fetchIconify(`/search?query=${encodeURIComponent(q)}&limit=${ICON_LIMIT}`, signal);
    const byPrefix = new Map();
    found.icons.forEach((full) => {
      const [prefix, name] = full.split(':');
      if (ANIMATED_PREFIXES.has(prefix)) return;
      if (!byPrefix.has(prefix)) byPrefix.set(prefix, []);
      byPrefix.get(prefix).push(name);
    });

    const sets = await Promise.allSettled([...byPrefix].map(async ([prefix, names]) => {
      const data = await fetchIconify(`/${prefix}.json?icons=${names.join(',')}`, signal);
      const info = found.collections[prefix] || {};
      return names.filter((n) => data.icons[n]).map((n) => {
        const icon = data.icons[n];
        return {
          name: prefix + ':' + n,
          setName: info.name || prefix,
          multicolor: Boolean(info.palette),
          body: icon.body,
          x: icon.left ?? data.left ?? 0,
          y: icon.top ?? data.top ?? 0,
          w: icon.width ?? data.width ?? 16,
          h: icon.height ?? data.height ?? 16
        };
      });
    }));
    const icons = sets.flatMap((r) => (r.status === 'fulfilled' ? r.value : []));
    const failed = sets.find((r) => r.status === 'rejected');
    if (failed && !icons.length) throw failed.reason;
    if (!failed) iconCache.set(q, icons);
    return icons;
  }

  let iconRequest = null;

  async function searchIcons(query) {
    const q = query.trim().toLowerCase();
    const grid = $('iconGrid');
    const status = $('iconStatus');
    if (iconRequest) iconRequest.abort();
    if (!q) {
      grid.replaceChildren();
      status.textContent = 'Ketik kata kunci untuk mencari ikon.';
      return;
    }
    const request = iconRequest = new AbortController();
    status.textContent = 'Mencari ikon…';
    try {
      const icons = await fetchIcons(q, request.signal);
      if (request.signal.aborted) return;
      grid.replaceChildren(...icons.map((icon) => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'icon-btn';
        btn.title = `${icon.name} — ${icon.setName}`;
        btn.setAttribute('aria-label', 'Tambahkan ikon ' + icon.name);
        const img = document.createElement('img');
        img.alt = '';
        img.src = svgUrl(iconSvg(icon, 52).replace(/currentColor/g, '#F8FAFC'));
        btn.appendChild(img);
        btn.addEventListener('click', () => addIcon(icon, btn));
        return btn;
      }));
      status.textContent = icons.length
        ? `${icons.length} ikon untuk “${q}”. Klik untuk menambahkan.`
        : `Tidak ada ikon untuk “${q}”. Coba kata bahasa Inggris, misalnya “star”.`;
    } catch (err) {
      if (request.signal.aborted) return;
      console.error(err);
      grid.replaceChildren();
      status.textContent = 'Pencarian ikon gagal. Periksa koneksi internet, atau tunggu beberapa menit bila baru saja banyak mencari.';
    }
  }

  /* ---------- Logo / stiker ---------- */

  async function addSticker(file) {
    if (!file) return;
    try {
      const source = await readImageFile(file, 2000);
      const scale = 260 / Math.max(source.width, source.height);
      const obj = new fabric.FabricImage(source, {
        originX: 'center', originY: 'center',
        left: SIZE / 2, top: SIZE / 2, scaleX: scale, scaleY: scale
      });
      obj.title = file.name.replace(/\.[^.]+$/, '');
      addObject(obj, 'element', 'sticker');
      commit();
    } catch (err) {
      showToast(err.message);
    }
  }

  /* ---------- Aksi objek ---------- */

  async function duplicateActive() {
    const src = getActive();
    if (!src || src.role !== 'element') return;
    if (src.isEditing) src.exitEditing();
    const copy = await src.clone();
    copy.set({ left: src.left + 40, top: src.top + 40 });
    copy.title = src.title;
    if (src.kind === 'icon') {
      copy.multicolor = src.multicolor;
      copy.isRasterIcon = src.isRasterIcon;
      copy.basePaint = src.basePaint;
      copy.tint = src.tint;
    }
    addObject(copy, 'element', src.kind);
    commit();
  }

  function removeObject(obj) {
    if (!obj || obj.role === 'frame') return;
    if (obj === getActive()) canvas.discardActiveObject();
    canvas.remove(obj);
    canvas.requestRenderAll();
    commit();
  }

  /** Memindah elemen di dalam tingkat teratas; tidak pernah melewati bingkai. */
  function reorder(obj, where) {
    if (!obj || obj.role !== 'element') return;
    const objects = canvas.getObjects();
    const first = objects.indexOf(frameObj) + 1;
    const last = objects.length - 1;
    const now = objects.indexOf(obj);
    const target = { front: last, back: first, up: now + 1, down: now - 1 }[where];
    canvas.moveObjectTo(obj, Math.min(last, Math.max(first, target)));
    enforceOrder();
    canvas.requestRenderAll();
    commit();
  }

  async function download() {
    if (!getPhoto()) return;
    const btn = $('downloadBtn');
    btn.disabled = true;
    try {
      const active = getActive();
      if (active && active.isEditing) active.exitEditing();
      await document.fonts.ready;
      enforceOrder();
      const out = canvas.toCanvasElement(1);
      const blob = await new Promise((resolve) => out.toBlob(resolve, 'image/png'));
      if (!blob) throw new Error('Ekspor PNG gagal. Coba lagi.');
      const slug = record.judul.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
      const a = document.createElement('a');
      a.download = `twibbon-${slug || 'kustom'}.png`;
      a.href = URL.createObjectURL(blob);
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 10000);
      showToast('Twibbon PNG HD berhasil diunduh!');
    } catch (err) {
      console.error(err);
      showToast(err.message);
    } finally {
      syncUI();
    }
  }

  /* ---------- Sinkronisasi panel ---------- */

  function setTab(name) {
    document.querySelectorAll('.tool-tab').forEach((tab) => {
      const on = tab.dataset.tab === name;
      tab.setAttribute('aria-selected', String(on));
      tab.tabIndex = on ? 0 : -1;
      $('panel-' + tab.dataset.tab).hidden = !on;
    });
    if (name === 'icon' && !$('iconGrid').childElementCount && !$('iconSearch').value) {
      $('iconSearch').value = 'star';
      searchIcons('star');
    }
  }

  const currentTab = () => document.querySelector('.tool-tab[aria-selected="true"]').dataset.tab;

  function describe(obj) {
    if (obj.kind === 'text') return obj.text.replace(/\s+/g, ' ').trim() || 'Teks kosong';
    return obj.title || 'Tanpa nama';
  }

  function smallButton(text, hint, disabled, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'row-btn';
    b.textContent = text;
    b.title = hint;
    b.setAttribute('aria-label', hint);
    b.disabled = disabled;
    b.addEventListener('click', onClick);
    return b;
  }

  function renderLayers() {
    const active = getActive();
    const elements = getElements().reverse();
    const photo = getPhoto();
    const kinds = { text: 'Teks', icon: 'Ikon', sticker: 'Logo', photo: 'Foto' };

    const row = (obj, name, controls) => {
      const li = document.createElement('li');
      li.className = 'layer-row' + (obj && obj === active ? ' selected' : '');
      const main = document.createElement(obj ? 'button' : 'div');
      main.className = 'layer-main';
      const kind = document.createElement('span');
      kind.className = 'layer-kind';
      kind.textContent = obj ? kinds[obj.kind] : 'Bingkai';
      const title = document.createElement('span');
      title.className = 'layer-name';
      title.textContent = name;
      main.append(kind, title);
      if (obj) {
        main.type = 'button';
        main.addEventListener('click', () => {
          canvas.setActiveObject(obj);
          canvas.requestRenderAll();
        });
      }
      li.append(main, ...controls);
      return li;
    };

    const rows = elements.map((obj, i) => row(obj, describe(obj), [
      smallButton('↑', 'Naikkan layer', i === 0, () => reorder(obj, 'up')),
      smallButton('↓', 'Turunkan layer', i === elements.length - 1, () => reorder(obj, 'down')),
      smallButton('✕', 'Hapus layer', false, () => removeObject(obj))
    ]));
    rows.push(row(null, record.judul + ' (terkunci)', []));
    if (photo) {
      rows.push(row(photo, 'Foto Anda', [smallButton('✕', 'Hapus foto', false, () => removeObject(photo))]));
    }
    $('layerList').replaceChildren(...rows);
  }

  function syncPhotoSliders() {
    const photo = getPhoto();
    const zoom = photo ? Math.round((photo.scaleX / photo.baseScale) * 100) : 100;
    let angle = photo ? Math.round(photo.angle) % 360 : 0;
    if (angle > 180) angle -= 360;
    if (angle < -180) angle += 360;
    $('zoom').value = zoom;
    $('zoomValue').textContent = zoom + '%';
    $('rotate').value = angle;
    $('rotateValue').textContent = angle + '°';
    ['zoom', 'rotate', 'resetBtn'].forEach((id) => { $(id).disabled = !photo; });
  }

  function syncUI() {
    if (restoring) return;
    const active = getActive();
    const isElement = Boolean(active && active.role === 'element');
    const text = activeOf('text');
    const icon = activeOf('icon');

    $('undoBtn').disabled = historyIndex <= 0;
    $('redoBtn').disabled = historyIndex >= history.length - 1;
    ['duplicateBtn', 'frontBtn', 'backBtn'].forEach((id) => { $(id).disabled = !isElement; });
    $('deleteBtn').disabled = !active;
    $('downloadBtn').disabled = !getPhoto();
    $('downloadTip').textContent = getPhoto()
      ? 'Resolusi output 1080 × 1080 px · Diproses langsung di perangkat Anda.'
      : 'Unggah foto dulu untuk mengaktifkan tombol unduh.';
    $('photoHint').hidden = Boolean(getPhoto()) || getElements().length > 0;

    syncPhotoSliders();

    $('textFields').disabled = !text;
    $('textEmpty').hidden = Boolean(text);
    if (text) {
      if ($('textValue').value !== text.text) $('textValue').value = text.text;
      $('textFont').value = text.fontFamily;
      const size = Math.round(text.fontSize * text.scaleX);
      $('textSize').value = size;
      $('textSizeValue').textContent = size + ' px';
      $('textColor').value = text.fill;
      $('strokeColor').value = text.stroke;
      $('strokeWidth').value = text.strokeWidth;
      $('strokeWidthValue').textContent = text.strokeWidth + ' px';
      $('boldBtn').setAttribute('aria-pressed', String(text.fontWeight === 'bold'));
      $('italicBtn').setAttribute('aria-pressed', String(text.fontStyle === 'italic'));
    }

    $('iconColor').disabled = !icon;
    $('iconOriginalBtn').hidden = !(icon && icon.multicolor);
    $('iconOriginalBtn').disabled = !(icon && icon.tint);
    if (icon && icon.tint) $('iconColor').value = icon.tint;
    $('iconColorTip').textContent = !icon
      ? 'Pilih ikon di kanvas untuk mengubah warnanya.'
      : icon.multicolor && !icon.tint
        ? 'Ikon multiwarna. Memilih warna akan menyatukannya menjadi satu warna.'
        : 'Warna ikon terpilih.';

    renderLayers();
  }

  function onSelect() {
    if (restoring) return;
    const active = getActive();
    const tab = active && { photo: 'photo', text: 'text', icon: 'icon', sticker: 'logo' }[active.kind];
    if (tab && currentTab() !== 'layer') setTab(tab);
    syncUI();
  }

  /* ---------- Event ---------- */

  function bindCanvas() {
    canvas.on('selection:created', onSelect);
    canvas.on('selection:updated', onSelect);
    canvas.on('selection:cleared', syncUI);
    canvas.on('object:scaling', syncUI);
    canvas.on('object:rotating', syncUI);
    canvas.on('object:modified', ({ target }) => {
      if (target && target.kind === 'text') normalizeText(target);
      commit();
      syncUI();
    });
    canvas.on('text:changed', syncUI);
    canvas.on('text:editing:exited', ({ target }) => {
      if (!target.text.trim()) removeObject(target);
      else commit();
    });
    canvas.on('mouse:up', ({ target }) => {
      if (!target && !getPhoto() && !getActive()) $('fileInput').click();
    });

    // Gulir mouse: perbesar objek terpilih, atau foto bila tidak ada pilihan.
    canvas.on('mouse:wheel', ({ e }) => {
      const obj = getActive() || getPhoto();
      if (!obj || obj.isEditing) return;
      e.preventDefault();
      const min = obj.kind === 'photo' ? obj.baseScale * 0.2 : 16 / Math.max(obj.width, obj.height);
      const max = obj.kind === 'photo' ? obj.baseScale * 4 : 2160 / Math.max(obj.width, obj.height);
      const next = Math.min(max, Math.max(min, obj.scaleX * (e.deltaY < 0 ? 1.05 : 1 / 1.05)));
      obj.set({ scaleX: next, scaleY: next });
      obj.setCoords();
      canvas.requestRenderAll();
      syncUI();
      clearTimeout(bindCanvas.wheel);
      bindCanvas.wheel = setTimeout(() => {
        if (obj.kind === 'text') normalizeText(obj);
        commit();
      }, 300);
    });
  }

  function bindDrop(el, handler) {
    el.addEventListener('dragover', (e) => {
      e.preventDefault();
      el.classList.add('dragover');
    });
    el.addEventListener('dragleave', () => el.classList.remove('dragover'));
    el.addEventListener('drop', (e) => {
      e.preventDefault();
      el.classList.remove('dragover');
      handler(e.dataTransfer.files[0]);
    });
  }

  function bindFile(input, handler) {
    input.addEventListener('change', () => {
      handler(input.files[0]);
      input.value = ''; // file yang sama boleh dipilih lagi
    });
  }

  function bindPanels() {
    const tabs = [...document.querySelectorAll('.tool-tab')];
    tabs.forEach((tab, i) => {
      tab.addEventListener('click', () => setTab(tab.dataset.tab));
      tab.addEventListener('keydown', (e) => {
        const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
        if (!step) return;
        const next = tabs[(i + step + tabs.length) % tabs.length];
        setTab(next.dataset.tab);
        next.focus();
      });
    });

    bindFile($('fileInput'), setPhoto);
    bindFile($('stickerInput'), addSticker);
    bindDrop($('uploadDrop'), setPhoto);
    bindDrop($('canvasWrap'), setPhoto);
    bindDrop($('stickerDrop'), addSticker);

    const onPhoto = (fn) => () => {
      const photo = getPhoto();
      if (!photo) return;
      fn(photo);
      photo.setCoords();
      canvas.requestRenderAll();
      syncPhotoSliders();
    };
    $('zoom').addEventListener('input', onPhoto((p) => {
      const s = p.baseScale * Number($('zoom').value) / 100;
      p.set({ scaleX: s, scaleY: s });
    }));
    $('rotate').addEventListener('input', onPhoto((p) => p.set('angle', Number($('rotate').value))));
    $('zoom').addEventListener('change', commit);
    $('rotate').addEventListener('change', commit);
    $('resetBtn').addEventListener('click', () => {
      resetPhoto(getPhoto());
      commit();
      showToast('Posisi dan zoom foto dikembalikan.');
    });

    FONTS.forEach((name) => {
      const opt = document.createElement('option');
      opt.value = opt.textContent = name;
      $('textFont').appendChild(opt);
    });
    $('addTextBtn').addEventListener('click', addText);
    $('textValue').addEventListener('input', () => updateText({ text: $('textValue').value }));
    $('textSize').addEventListener('input', () => updateText({ fontSize: Number($('textSize').value) }));
    $('textColor').addEventListener('input', () => updateText({ fill: $('textColor').value }));
    $('strokeColor').addEventListener('input', () => updateText({ stroke: $('strokeColor').value }));
    $('strokeWidth').addEventListener('input', () => updateText({ strokeWidth: Number($('strokeWidth').value) }));
    ['textValue', 'textSize', 'textColor', 'strokeColor', 'strokeWidth'].forEach((id) => {
      $(id).addEventListener('change', commit);
    });
    $('textFont').addEventListener('change', () => {
      updateText({ fontFamily: $('textFont').value }, true);
      commit();
    });
    $('boldBtn').addEventListener('click', () => {
      updateText({ fontWeight: activeOf('text').fontWeight === 'bold' ? 'normal' : 'bold' }, true);
      commit();
    });
    $('italicBtn').addEventListener('click', () => {
      updateText({ fontStyle: activeOf('text').fontStyle === 'italic' ? 'normal' : 'italic' }, true);
      commit();
    });

    let searchTimer = 0;
    $('iconSearch').addEventListener('input', () => {
      clearTimeout(searchTimer);
      searchTimer = setTimeout(() => searchIcons($('iconSearch').value), 350);
    });
    document.querySelectorAll('.chip').forEach((chip) => {
      chip.addEventListener('click', () => {
        clearTimeout(searchTimer);
        $('iconSearch').value = chip.dataset.query;
        searchIcons(chip.dataset.query);
      });
    });
    const tintActive = (color) => {
      const icon = activeOf('icon');
      if (!icon) return;
      applyTint(icon, color);
      canvas.requestRenderAll();
      syncUI();
    };
    $('iconColor').addEventListener('input', () => tintActive($('iconColor').value));
    $('iconColor').addEventListener('change', commit);
    $('iconOriginalBtn').addEventListener('click', () => {
      tintActive(null);
      commit();
    });

    $('undoBtn').addEventListener('click', () => travel(-1));
    $('redoBtn').addEventListener('click', () => travel(1));
    $('duplicateBtn').addEventListener('click', duplicateActive);
    $('frontBtn').addEventListener('click', () => reorder(getActive(), 'front'));
    $('backBtn').addEventListener('click', () => reorder(getActive(), 'back'));
    $('deleteBtn').addEventListener('click', () => removeObject(getActive()));
    $('downloadBtn').addEventListener('click', download);
  }

  function bindKeyboard() {
    document.addEventListener('keydown', (e) => {
      // Biarkan kolom isian dan mode edit teks memakai pintasannya sendiri.
      if (e.target.closest('input, textarea, select')) return;
      const key = e.key.toLowerCase();
      const active = getActive();

      if (e.ctrlKey || e.metaKey) {
        if (key === 'z') travel(e.shiftKey ? 1 : -1);
        else if (key === 'y') travel(1);
        else if (key === 'd' && active) duplicateActive();
        else return;
        e.preventDefault();
        return;
      }
      if (!active) return;
      if (key === 'delete' || key === 'backspace') {
        e.preventDefault();
        removeObject(active);
        return;
      }
      if (key === 'escape') {
        canvas.discardActiveObject();
        canvas.requestRenderAll();
        return;
      }
      const move = { arrowleft: [-1, 0], arrowright: [1, 0], arrowup: [0, -1], arrowdown: [0, 1] }[key];
      if (!move || e.target.closest('[role="tab"]')) return;
      e.preventDefault();
      const step = e.shiftKey ? 20 : 4;
      active.set({ left: active.left + move[0] * step, top: active.top + move[1] * step });
      active.setCoords();
      canvas.requestRenderAll();
      clearTimeout(bindKeyboard.t);
      bindKeyboard.t = setTimeout(commit, 300);
    });
  }

  /* ---------- Mulai ---------- */

  function showMissing(message) {
    $('missingReason').textContent = message;
    $('missingState').hidden = false;
  }

  async function init() {
    const id = new URLSearchParams(window.location.search).get('id');
    if (!id) {
      showMissing('Pilih twibbon kustom dari galeri, atau tambahkan desain baru.');
      return;
    }
    try {
      record = await window.CustomTwibbonDB.getTwibbonById(id);
      if (!record || !record.dataUrl) {
        showMissing('Twibbon ini tidak ada di browser perangkat ini, atau sudah dihapus.');
        return;
      }
      const frameImg = await loadImage(record.dataUrl);
      if (!window.fabric) await loadScript(FABRIC_FALLBACK);

      document.title = record.judul + ' — Twibbon Kita';
      $('frameTitle').textContent = record.judul;
      $('frameKategori').textContent = 'Editor Twibbon · ' + record.kategori;
      $('frameDesc').textContent = record.deskripsi || 'Bingkai twibbon kustom tersimpan di perangkat Anda.';
      $('editorLayout').hidden = false;

      hole = detectHole(frameImg);
      $('photoHint').style.left = (hole.cx / SIZE) * 100 + '%';
      $('photoHint').style.top = (hole.cy / SIZE) * 100 + '%';

      canvas = new fabric.Canvas($('canvas'), {
        width: SIZE,
        height: SIZE,
        backgroundColor: '#0B0D10',
        enableRetinaScaling: false, // bitmap tetap 1080 px, sama dengan hasil ekspor
        preserveObjectStacking: true, // memilih foto tidak menaikkannya ke atas bingkai
        selection: false,
        selectionKey: null,
        uniScaleKey: null
      });
      frameObj = new fabric.FabricImage(frameImg, {
        originX: 'left', originY: 'top', left: 0, top: 0,
        scaleX: SIZE / frameImg.naturalWidth, scaleY: SIZE / frameImg.naturalHeight,
        selectable: false, evented: false
      });
      frameObj.role = 'frame';
      canvas.add(frameObj);

      bindCanvas();
      bindPanels();
      bindKeyboard();
      new ResizeObserver(fitCanvas).observe($('canvasWrap'));
      fitCanvas();
      commit();
    } catch (err) {
      console.error(err);
      $('editorLayout').hidden = true;
      showMissing(err.message || 'Gagal membuka twibbon.');
    }
  }

  init();
})();
