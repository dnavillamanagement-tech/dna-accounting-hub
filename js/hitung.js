// Hitungan FS owner, mengikuti rumus sheet "Rekap" di master data.
globalThis.Hitung = (() => {
  const BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const PANJANG = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const n = v => Number(v) || 0;
  const awal = b => `${b.slice(4)}-${String(BULAN.indexOf(b.slice(0, 3)) + 1).padStart(2, '0')}-01`;
  const geser = (t, h) => new Date(Date.parse(t) + h * 864e5).toISOString().slice(0, 10);
  const bulanDari = t => `${BULAN[+t.slice(5, 7) - 1]} ${t.slice(0, 4)}`;
  const tambahBulan = (b, k) => { const d = new Date(awal(b)); d.setUTCMonth(d.getUTCMonth() + k); return bulanDari(d.toISOString()); };
  const akhir = b => geser(awal(tambahBulan(b, 1)), -1);
  const namaBulan = b => `${PANJANG[BULAN.indexOf(b.slice(0, 3))]} ${b.slice(4)}`;
  const malam = (a, b) => Math.round((Date.parse(b) - Date.parse(a)) / 864e5);
  // Menginap yang melewati pergantian bulan dibagi menurut jumlah malam di tiap bulan.
  const bagiMalam = (ci, co, uang) => {
    const per = {}; for (let t = ci; t < co; t = geser(t, 1)) per[bulanDari(t)] = (per[bulanDari(t)] || 0) + 1;
    const k = Object.keys(per), total = malam(ci, co) || 1; let sisa = uang;
    return k.map((b, i) => { const u = i == k.length - 1 ? sisa : Math.round(uang * per[b] / total); sisa -= u; return { bulan: b, uang: u, malam: per[b] }; });
  };
  function fs(D, unit, bulan) {
    const a = D.unit.find(u => u[0] == unit), [, kompleks, , rate, min, mk, ss, porsi, cara] = a;
    const book = D.booking.filter(b => b[0] == bulan && b[1] == unit), petty = D.petty.filter(p => p[0] == bulan && p[1] == unit);
    const inp = D.input.filter(i => i[0] == bulan && i[1] == unit), bs = D.bersama.filter(b => b[0] == bulan && b[1] == kompleks);
    const r = book.reduce((t, b) => t + n(b[6]), 0), src = {}, cat = {};
    book.forEach(b => src[b[2] || 'Lain-lain'] = (src[b[2] || 'Lain-lain'] || 0) + n(b[6]));
    petty.forEach(p => cat[p[5] || 'Lain-lain'] = (cat[p[5] || 'Lain-lain'] || 0) + n(p[4]));
    const dasar = r * n(rate), pakaiMin = inp.some(i => i[2] == 'Pakai'), fee = pakaiMin ? Math.max(dasar, n(min)) : dasar;
    const jum = k => bs.reduce((t, b) => t + n(b[k]), 0), jin = k => inp.reduce((t, i) => t + n(i[k]), 0), setoran = jin(5);
    const lain = [['Marketing fee', r * n(mk)], ['Staff service', r * n(ss)], ['Gaji staf', jum(2) * n(porsi)], ['Keamanan', n(porsi) > 0 ? jum(5) : 0], ['BPJS', (jum(3) + jum(4)) * n(porsi)], ['Pajak ABT', jin(3)], ['Pajak Dispenda', jin(4)]].filter(x => x[1]);
    lain.forEach(([k, v]) => cat[k] = (cat[k] || 0) + v);
    const c = Object.values(cat).reduce((x, y) => x + y, 0), net = r - c - fee, penuh = cara == 'Pendapatan penuh';
    const status = !inp.length ? 'Isi input bulanan' : inp.length > 1 ? 'Input bulanan dobel' : n(porsi) > 0 && !bs.length ? 'Isi biaya bersama' : 'Siap';
    return { unit, bulan, kompleks, book, petty, src, cat, lain, r, c, fee, dasar, rate: n(rate), mn: fee > dasar, net, setoran, status, transfer: penuh ? r : Math.max(0, net), tagihan: penuh ? Math.max(0, c + fee - setoran) : Math.max(0, -net) };
  }
  return { BULAN, awal, akhir, geser, bulanDari, tambahBulan, namaBulan, malam, bagiMalam, fs };
})();
