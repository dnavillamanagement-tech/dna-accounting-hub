// Membaca file GuestPro, rekening koran, dan laporan payout di browser. Tidak ada yang dikirim ke pihak lain.
globalThis.Baca = (() => {
  const teks = v => v === null || v === undefined ? '' : String(v).replace(/^'+/, '').replace(/\s+/g, ' ').trim();
  const BLN = { jan: 1, feb: 2, mar: 3, apr: 4, mei: 5, may: 5, jun: 6, jul: 7, agu: 8, ags: 8, agt: 8, aug: 8, sep: 9, okt: 10, oct: 10, nov: 11, des: 12, dec: 12 };
  const p2 = x => String(x).padStart(2, '0');
  // Angka gaya Indonesia (1.234.567,89) maupun Inggris (1,234,567.89), dengan tanda CR atau DB.
  function angka(v) {
    if (typeof v == 'number') return { n: v, tanda: '' };
    let s = teks(v).toUpperCase(); if (!s) return null;
    const tanda = /\b(CR|K|C)\b\.?$|\+$/.test(s) ? 'CR' : /\b(DB|DR|D)\b\.?$/.test(s) ? 'DB' : '';
    const minus = /^\(.*\)$|^-|-$/.test(s);
    s = s.replace(/^(RP|IDR)\.?\s*/, '').replace(/(CR|DB|DR|K|D|C)\.?$/, '').replace(/[\s()+-]/g, '').replace(/^(RP|IDR)\.?/, '');
    if (!/^\d[\d.,]*$/.test(s)) return null;
    const t = s.lastIndexOf('.'), k = s.lastIndexOf(','), a = Math.max(t, k);
    if (a >= 0) {
      const pem = s[a], satu = s.split(pem).length == 2, dua = t >= 0 && k >= 0;
      s = (dua || (satu && s.length - a - 1 != 3)) ? s.slice(0, a).replace(/[.,]/g, '') + '.' + s.slice(a + 1) : s.replace(/[.,]/g, '');
    }
    const n = Number(s); return isFinite(n) ? { n: minus ? -n : n, tanda } : null;
  }
  // urutan: 'hb' hari dulu, 'bh' bulan dulu. acuan: bulan FS, untuk tanggal tanpa tahun.
  function tanggal(v, urutan = 'hb', acuan = '') {
    if (typeof v == 'number' && v > 30000 && v < 80000) return new Date(Math.floor(v - 25569) * 864e5).toISOString().slice(0, 10);
    const s = teks(v); let m, y, b, h;
    if (m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/.exec(s)) [y, b, h] = [m[1], m[2], m[3]];
    else if (m = /^(\d{4})(\d{2})(\d{2})(?!\d)/.exec(s)) [y, b, h] = [m[1], m[2], m[3]];
    else if (m = /^(\d{1,2})[-/. ]([A-Za-z]{3})[A-Za-z]*[-/. ,]*(\d{4}|\d{2})?/.exec(s)) [h, b, y] = [m[1], BLN[m[2].toLowerCase()], m[3]];
    else if (m = /^(\d{1,2})[-/.](\d{1,2})(?:[-/.](\d{4}|\d{2}))?(?!\d)/.exec(s)) { [h, b, y] = [m[1], m[2], m[3]]; if (urutan == 'bh') [h, b] = [b, h]; }
    else return null;
    if (!y) { if (!acuan) return null; y = +acuan.slice(4); const bA = Hitung.BULAN.indexOf(acuan.slice(0, 3)) + 1; if (+b - bA > 6) y--; if (bA - +b > 6) y++; }
    if (String(y).length == 2) y = '20' + y;
    h = +h; b = +b; const d = new Date(Date.UTC(+y, b - 1, h));
    return b >= 1 && b <= 12 && d.getUTCDate() == h && d.getUTCMonth() == b - 1 ? `${y}-${p2(b)}-${p2(h)}` : null;
  }
  const sidik = s => { let a = 0xdeadbeef, b = 0x41c6ce57; for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); } a = Math.imul(a ^ (a >>> 16), 2246822507) ^ Math.imul(b ^ (b >>> 13), 3266489909); b = Math.imul(b ^ (b >>> 16), 2246822507) ^ Math.imul(a ^ (a >>> 13), 3266489909); return ((b >>> 0).toString(16).padStart(8, '0') + (a >>> 0).toString(16).padStart(8, '0')); };

  function lembar(XLSX, buf, nama) {
    const csv = /\.(csv|txt|tsv)$/i.test(nama);
    const wb = csv ? XLSX.read(new TextDecoder().decode(buf), { type: 'string', raw: true }) : XLSX.read(buf, { type: 'array' });
    return wb.SheetNames.map(s => ({ nama: s, baris: XLSX.utils.sheet_to_json(wb.Sheets[s], { header: 1, raw: true, defval: null, blankrows: false }) })).filter(s => s.baris.length);
  }
  const PETA = {
    tgl: /^(tgl|tanggal|date|trans.*date|posting date|value date|tanggal transaksi|transaction date|payout date|payment date|tanggal payout|tanggal pembayaran)/i,
    ket: /keterangan|deskripsi|description|uraian|remark|bank transaction|narrative|detail|rincian/i,
    debet: /^(debet|debit|mutasi debet|keluar|withdrawal|pengeluaran|db)\b/i, kredit: /^(kredit|credit|cedit|mutasi kredit|masuk|deposit|penerimaan|cr)\b/i,
    jumlah: /^(jumlah|amount|nominal|mutasi|paid out|payout amount|net|total)\b/i, saldo: /saldo|balance/i, tanda: /^(d\/c|db\/cr|dc|type|cr\/db|jenis)$/i,
    kode: /kode|reference|confirmation|booking (no|number|id)|reservation (no|number|id)|order id/i
  };
  // Laporan payout punya beberapa kolom tanggal dan jumlah. Yang dipakai tanggal bayar dan jumlah bersih setelah komisi.
  const TGL_BAYAR = /^(payout date|payment date|tanggal payout|tanggal pembayaran)$/i, BERSIH = [/^(payout amount|net payout|total payout|jumlah payout)\b/i, /^(net|net amount|jumlah bersih|nilai bersih)$/i];
  function kolomPayout(judul, k) {
    if (k.kode === undefined || k.saldo !== undefined) return k;
    const t = judul.map(teks), cari = p => t.findIndex(x => p.test(x)), h = { ...k }, tg = cari(TGL_BAYAR), n = BERSIH.map(cari).find(i => i >= 0);
    if (tg >= 0) h.tgl = tg; if (n !== undefined) h.jumlah = n; return h;
  }
  function cariJudul(baris) {
    let baik = null;
    baris.slice(0, 40).forEach((r, i) => {
      const k = {}; r.forEach((c, j) => { const t = teks(c); if (!t || t.length > 40) return; for (const n in PETA) if (k[n] === undefined && PETA[n].test(t)) { k[n] = j; break; } });
      const skor = Object.keys(k).length + (k.tgl !== undefined ? 1 : 0); if (skor >= 3 && (!baik || skor > baik.skor)) baik = { i, k, skor };
    });
    if (baik) baik.k = kolomPayout(baris[baik.i], baik.k);
    return baik;
  }
  // GuestPro "Reservation Report".
  function guestpro(baris) {
    const i = baris.slice(0, 15).findIndex(r => r.some(c => teks(c) == 'Folio') && r.some(c => teks(c) == 'Arrival')); if (i < 0) return null;
    const j = n => baris[i].findIndex(c => teks(c) == n), K = {}; ['Folio', 'Reference No', 'Room', 'Guest', 'Arrival', 'Departure', 'Agent', 'Source', 'Status', 'Total', 'Room Net'].forEach(n => K[n] = j(n));
    if (['Folio', 'Room', 'Arrival', 'Departure', 'Agent', 'Status', 'Total'].some(n => K[n] < 0)) return null;
    const isi = [], kosong = { n: 0, nilai: 0 };
    baris.slice(i + 1).forEach(r => {
      const g = n => K[n] < 0 ? null : r[K[n]], ci = tanggal(g('Arrival')), co = tanggal(g('Departure')), room = teks(g('Room')); if (!ci || !co) return; if (!room) { kosong.n++; kosong.nilai += angka(g('Total'))?.n || 0; return; }
      const total = angka(g('Total'))?.n ?? 0;
      isi.push({ id: teks(g('Folio')) + '|' + room, kode: teks(g('Reference No')), villa: room, sumber: agen(teks(g('Agent')) || teks(g('Source'))), tamu: teks(g('Guest')).slice(0, 80), ci, co, nilai: total, net: angka(g('Room Net'))?.n ?? total, status: teks(g('Status')).toUpperCase() });
    });
    const per = baris.slice(0, i).flat().map(teks).find(t => /^Period/i.test(t)) || '';
    return { jenis: 'reservasi', isi, kosong, periode: per.replace(/^Period:\s*/i, '') };
  }
  const agen = a => /airbnb/i.test(a) ? 'Airbnb' : /bcom|booking/i.test(a) ? 'Booking.com' : /tiket/i.test(a) ? 'Tiket.com' : /trip/i.test(a) ? 'Trip.com' : /expedia/i.test(a) ? 'Expedia' : /traveloka/i.test(a) ? 'Traveloka' : /agoda/i.test(a) ? 'Agoda' : /villa ?finder/i.test(a) ? 'Villa Finder' : /hotelbeds/i.test(a) ? 'Hotelbeds' : 'Direct';

  // Urutan hari dan bulan ditebak dari seluruh kolom, lalu diperiksa dari rapatnya tanggal.
  function urutan(baris, kol, acuan) {
    let hb = 0, bh = 0; const a = [];
    baris.forEach(r => { const m = /^(\d{1,2})[-/.](\d{1,2})([-/.]|$)/.exec(teks(r[kol])); if (!m) return; if (+m[1] > 12) hb++; if (+m[2] > 12) bh++; a.push(teks(r[kol])); });
    if (bh && !hb) return 'bh'; if (hb || !acuan || !a.length) return 'hb';
    // Semua angka 12 ke bawah: dipilih urutan yang tanggalnya paling banyak jatuh di sekitar bulan FS.
    const A = Hitung.geser(Hitung.awal(acuan), -31), Z = Hitung.geser(Hitung.akhir(acuan), 31), dekat = u => a.filter(x => { const t = tanggal(x, u, acuan); return t && t >= A && t <= Z; }).length;
    return dekat('bh') > dekat('hb') ? 'bh' : 'hb';
  }
  function mutasi(baris, j, k, acuan) {
    const data = baris.slice(j + 1), u = urutan(data, k.tgl, acuan), isi = [], buang = []; let akhirTgl = null;
    data.forEach((r, i) => {
      const t = tanggal(r[k.tgl], u, acuan), ket = teks(k.ket === undefined ? '' : r[k.ket]);
      const a = n => k[n] === undefined ? null : angka(r[k[n]]);
      let masuk = Math.abs(a('kredit')?.n || 0), keluar = Math.abs(a('debet')?.n || 0);
      if (k.jumlah !== undefined && !masuk && !keluar) { const x = a('jumlah'), td = k.tanda === undefined ? '' : teks(r[k.tanda]).toUpperCase(); if (x) { const db = x.n < 0 || x.tanda == 'DB' || /^(D|DB|DR|DEBIT|DEBET)$/.test(td); db ? keluar = Math.abs(x.n) : masuk = Math.abs(x.n); } }
      if (!t) { if (ket && isi.length && !masuk && !keluar && !r.some((c, q) => q != k.ket && teks(c))) isi.at(-1).ket += ' ' + ket; else if (masuk || keluar) buang.push(j + 2 + i); return; }
      if (!masuk && !keluar) return;
      isi.push({ tgl: t, ket, masuk, keluar, saldo: a('saldo')?.n ?? null });
    });
    return { isi, buang, urutan: u };
  }
  // Saldo tiap baris harus sama dengan saldo sebelumnya ditambah uang masuk dikurangi uang keluar.
  function cekSaldo(isi) {
    if (isi.length < 2 || isi.some(b => b.saldo === null)) return { bisa: false };
    const hit = maju => isi.reduce((t, b, i) => { const a = isi[maju ? i - 1 : i + 1]; return a && Math.abs(a.saldo + b.masuk - b.keluar - b.saldo) > 1 ? t + 1 : t; }, 0);
    return { bisa: true, salah: Math.min(hit(true), hit(false)) };
  }
  // Sidik tiap baris, supaya file yang sama atau periode yang tumpang tindih tidak masuk dua kali.
  function beriId(isi, rek) {
    const ke = {}; return isi.map(b => { const s = [rek, b.tgl, b.masuk, b.keluar, b.saldo ?? '', b.ket.replace(/\W/g, '').toUpperCase()].join('|'); ke[s] = (ke[s] || 0) + 1; return { ...b, id: sidik(s + '|' + ke[s]) }; });
  }
  const GAJI = /\bGAJI\b|\bPAYROLL\b|\bSALARY\b|\bTHR\b/i;
  function tebakRekening(lembaran, rekening, namaFile) {
    const atas = lembaran.baris.slice(0, 25).flat().map(teks).join(' ') + ' ' + namaFile + ' ' + lembaran.nama;
    const no = (atas.match(/\d[\d.\- ]{6,}\d/g) || []).map(x => x.replace(/\D/g, ''));
    return (rekening.find(r => r[2] && no.some(x => x.endsWith(r[2]))) || rekening.find(r => r[2] && new RegExp('(^|\\D)' + r[2] + '(\\D|$)').test(namaFile)) || rekening.find(r => /paper/i.test(r[0]) && /paper/i.test(namaFile)) || rekening.find(r => { const b = r[0].split(' ')[0]; return rekening.filter(x => x[0].startsWith(b)).length == 1 && new RegExp(b, 'i').test(namaFile); }) || [''])[0];
  }
  function payout(baris, j, k, acuan) {
    const data = baris.slice(j + 1), u = urutan(data, k.tgl, acuan), per = {};
    data.forEach(r => { const kode = teks(r[k.kode]), t = tanggal(r[k.tgl], u, acuan), n = angka(r[k.jumlah ?? k.kredit])?.n; if (kode && t && n) { per[kode] ??= { kode, tgl: t, nilai: 0 }; per[kode].nilai += n; per[kode].tgl = t; } });
    return Object.values(per);
  }
  return { teks, angka, tanggal, lembar, cariJudul, guestpro, mutasi, cekSaldo, beriId, tebakRekening, payout, GAJI };
})();
