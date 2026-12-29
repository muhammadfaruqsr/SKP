/* ============================ REKAP PER-RHK PER-TAHUN ============================
 * File BARU di proyek Apps Script (tombol + → Script → nama "Rekap"), tempel seluruh isi file ini.
 * Struktur Drive:  SKP Harian / Rekap SKP / <tahun> / <RHK n> /  (salinan PDF harian + "Daftar Rekap ...pdf")
 * Butuh fungsi yang sudah ada di Code.gs: getFolder_, profilRaw_, riwayatList_, konstanta FONT_ dan FS_.
 * Setelah ditempel, daftarkan getRekap dan buatRekap di daftar putih doPost (lihat README), lalu Deploy → Versi baru.
 */

const REKAP_BUDGET_MS_ = 240000; // berhenti sebelum batas 6 menit Apps Script; tekan lagi untuk lanjut

function rekapSafe_(s) {
  return String(s || '').replace(/[\\\/:*?"<>|]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'Tanpa RHK';
}

function rekapFind_(parent, name) {
  const it = parent.getFoldersByName(name);
  return it.hasNext() ? it.next() : null;
}

function rekapChild_(parent, name) {
  return rekapFind_(parent, name) || parent.createFolder(name);
}

function rekapTahun_(t) {
  const y = String(t || '').trim();
  if (!/^\d{4}$/.test(y)) throw new Error('Tahun tidak valid.');
  return y;
}

// Folder PDF hasil rekap = file yang punya deskripsi "src:<id file sumber>"; "Daftar Rekap*" dikecualikan.
function rekapFiles_(folder) {
  const out = [];
  const it = folder.getFiles();
  while (it.hasNext()) {
    const f = it.next();
    if (f.isTrashed()) continue;
    out.push(f);
  }
  return out;
}

function rekapTgl_(ymd) {
  const p = String(ymd).split('-').map(Number);
  const H = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jum’at', 'Sabtu'];
  const B = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  return H[new Date(p[0], p[1] - 1, p[2]).getDay()] + ', ' + p[2] + ' ' + B[p[1] - 1] + ' ' + p[0];
}

/* Daftar folder rekap yang sudah ada untuk satu tahun (hanya baca). Hasil: string JSON. */
function getRekap(tahun) {
  try {
    const y = rekapTahun_(tahun);
    const root = rekapFind_(getFolder_(), 'Rekap SKP');
    const yf = root && rekapFind_(root, y);
    const out = [];
    if (yf) {
      const it = yf.getFolders();
      while (it.hasNext()) {
        const f = it.next();
        if (f.isTrashed()) continue;
        const n = rekapFiles_(f).filter(function (x) { return String(x.getDescription() || '').indexOf('src:') === 0; }).length;
        out.push({ label: f.getName(), jumlah: n, url: f.getUrl() });
      }
    }
    return JSON.stringify({ tahun: y, rhk: out });
  } catch (e) {
    return JSON.stringify({ error: String(e && e.message ? e.message : e) });
  }
}

/* groups: [{label:'RHK 1', ids:['<id riwayat>', ...]}] — disusun aplikasi dari riwayat.
 * Server hanya memakai id yang benar-benar ada di sheet Riwayat tahun itu. */
function buatRekap(tahun, groups) {
  const y = rekapTahun_(tahun);
  if (!Array.isArray(groups) || !groups.length) throw new Error('Belum ada laporan di tahun ' + y + '.');
  const t0 = Date.now();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(5000)) throw new Error('Rekap lain sedang berjalan. Coba lagi sebentar.');
  try {
    const pr = profilRaw_();
    const byId = {};
    riwayatList_().forEach(function (r) { if (r.tanggal.indexOf(y) === 0 && r.fileId) byId[r.id] = r; });

    const yf = rekapChild_(rekapChild_(getFolder_(), 'Rekap SKP'), y);
    const hasil = [];
    let tersisa = 0;

    groups.slice().sort(function (a, b) { return String(a.label).localeCompare(String(b.label), 'id', { numeric: true }); })
      .forEach(function (g) {
        const label = rekapSafe_(g.label);
        // item unik (per file) berurutan tanggal
        const seen = {};
        const items = (Array.isArray(g.ids) ? g.ids : []).map(function (id) { return byId[String(id)]; })
          .filter(function (r) { if (!r || seen[r.fileId]) return false; seen[r.fileId] = true; return true; })
          .sort(function (a, b) { return a.tanggal.localeCompare(b.tanggal); });
        if (!items.length) return;
        if (Date.now() - t0 > REKAP_BUDGET_MS_) { tersisa++; return; }

        const folder = rekapChild_(yf, label);
        if (pr.share !== false) {
          try { folder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW); } catch (e) { /* kebijakan domain */ }
        }

        const have = {}; // id sumber -> salinan
        const stale = [];
        rekapFiles_(folder).forEach(function (f) {
          const d = String(f.getDescription() || '');
          if (d.indexOf('src:') === 0 && !have[d.slice(4)]) have[d.slice(4)] = f; else if (d.indexOf('src:') === 0) stale.push(f);
        });

        let baru = 0, hilang = 0, lewat = false;
        const links = [];
        items.forEach(function (r) {
          let copy = have[r.fileId];
          if (copy) { delete have[r.fileId]; }
          else if (Date.now() - t0 > REKAP_BUDGET_MS_) { lewat = true; return; }
          else {
            try {
              const src = DriveApp.getFileById(r.fileId);
              if (src.isTrashed()) { hilang++; return; }
              copy = src.makeCopy(src.getName(), folder);
              copy.setDescription('src:' + r.fileId);
              baru++;
            } catch (e) { hilang++; return; }
          }
          links.push({ tanggal: r.tanggal, url: copy.getUrl() });
        });
        if (lewat) tersisa++;

        // Salinan yang sumbernya sudah tidak ada di riwayat (diganti / dihapus) dibuang — kecuali rekap belum selesai.
        if (!lewat) {
          stale.forEach(function (f) { try { f.setTrashed(true); } catch (e) { /* abaikan */ } });
          Object.keys(have).forEach(function (k) { try { have[k].setTrashed(true); } catch (e) { /* abaikan */ } });
        }

        if (links.length && Date.now() - t0 <= REKAP_BUDGET_MS_ + 20000) rekapDaftar_(folder, label, y, links, pr);
        hasil.push({ label: label, jumlah: links.length, baru: baru, hilang: hilang, url: folder.getUrl() });
      });

    return JSON.stringify({ tahun: y, rhk: hasil, selesai: tersisa === 0, tersisa: tersisa });
  } finally {
    lock.releaseLock();
  }
}

/* PDF "Daftar Rekap <RHK> <tahun>.pdf": tabel tanggal + tautan ke salinan PDF di folder yang sama. */
function rekapDaftar_(folder, label, tahun, links, pr) {
  const doc = DocumentApp.create('tmp-rekap-' + Date.now());
  const id = doc.getId();
  let pdf;
  try {
    const body = doc.getBody();
    body.setMarginTop(42).setMarginBottom(42).setMarginLeft(42).setMarginRight(42);
    const par = function (text, bold, size, align) {
      const p = body.appendParagraph(text);
      p.setAlignment(align || DocumentApp.HorizontalAlignment.LEFT);
      p.setSpacingBefore(0).setSpacingAfter(2);
      p.editAsText().setFontFamily(FONT_).setFontSize(size || FS_).setBold(!!bold);
      return p;
    };
    body.clear();
    par('REKAP LAPORAN SKP HARIAN', true, 14, DocumentApp.HorizontalAlignment.CENTER);
    par(label + ' — Tahun ' + tahun, true, 12, DocumentApp.HorizontalAlignment.CENTER).setSpacingAfter(12);
    par('Nama\t: ' + (pr.nama || ''));
    par('NIP\t: ' + (pr.nip || ''));
    par('Jabatan\t: ' + (pr.jabatan || ''));
    par('Jumlah laporan\t: ' + links.length).setSpacingAfter(10);

    const rows = [['No', 'Hari, Tanggal', 'Laporan']];
    links.forEach(function (l, i) { rows.push([String(i + 1), rekapTgl_(l.tanggal), 'Buka PDF']); });
    const table = body.appendTable(rows);
    table.setColumnWidth(0, 34).setColumnWidth(1, 300).setColumnWidth(2, 179);
    for (let r = 0; r < table.getNumRows(); r++) {
      for (let c = 0; c < 3; c++) {
        const cell = table.getCell(r, c);
        const t = cell.editAsText();
        t.setFontFamily(FONT_).setFontSize(FS_).setBold(r === 0);
        if (r > 0 && c === 2) t.setLinkUrl(links[r - 1].url);
      }
    }
    doc.saveAndClose();
    pdf = DriveApp.getFileById(id).getAs('application/pdf');
  } finally {
    try { DriveApp.getFileById(id).setTrashed(true); } catch (e) { /* abaikan */ }
  }
  const name = 'Daftar Rekap ' + label + ' ' + tahun + '.pdf';
  const old = folder.getFilesByName(name);
  while (old.hasNext()) { try { old.next().setTrashed(true); } catch (e) { /* abaikan */ } }
  folder.createFile(pdf.setName(name));
}
