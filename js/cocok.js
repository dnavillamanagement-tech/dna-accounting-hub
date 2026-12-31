// Mencocokkan reservasi dengan uang masuk. Yang pasti ditulis sendiri, yang meragukan jadi usulan untuk akunting.
globalThis.Cocok = (() => {
  const H = globalThis.Hitung, N = s => String(s).toUpperCase().normalize('NFD').replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ');
  const UMUM = new Set('GUEST TAMU VILLA AIRBNB BOOKING TIKET TRIP DIRECT TRSF BANKING TRANSFER UBUD LAVANYA UNIT FROM DARI KELUARGA'.split(' '));
  const tok = s => N(s).split(' ').filter(t => t.length >= 4 && !UMUM.has(t));
  const KANAL = { 'Airbnb': /AIRBNB/, 'Trip.com': /TRIP ?\.?COM|STANDARD CHART TRI|STANDCHARD TRI/, 'Booking.com': /BOOKING ?\.?COM|BOOKING B\.?V|STANDARD CHART BOO/, 'Tiket.com': /TIKET/, 'Expedia': /EXPEDIA/, 'Traveloka': /TRAVELOKA|TRINUSA/, 'Agoda': /AGODA/ };
  const kanal = k => Object.keys(KANAL).find(a => KANAL[a].test(k.toUpperCase())) || '';
  const harap = r => r.payout || r.net;
  // Rentang hari uang biasanya masuk, dihitung dari check-in (Airbnb) atau check-out.
  const rentang = r => r.sumber == 'Airbnb' ? [H.geser(r.ci, -1), H.geser(r.ci, 7)] : r.sumber == 'Tiket.com' ? [r.co, H.geser(r.co, 6)] : r.sumber == 'Direct' ? [H.geser(r.ci, -120), H.geser(r.co, 14)] : [r.co, H.geser(r.co, 45)];
  // Tiket.com memotong Rp5.000 per booking atau per malam. Jumlah bulat tanpa nama Tiket biasanya DP tamu lain, jadi tidak dianggap cocok.
  const sama = (r, m) => { const d = harap(r) - m.masuk; return (Math.abs(d) <= 1 && (r.sumber != 'Tiket.com' || m.k == 'Tiket.com' || harap(r) % 5000 != 0)) || (r.sumber == 'Tiket.com' && (Math.abs(d - 5000) <= 1 || Math.abs(d - 5000 * H.malam(r.ci, r.co)) <= 1)); };
  const lintas = r => H.bulanDari(r.ci) != H.bulanDari(H.geser(r.co, -1));

  function jalan(res, mut) {
    const R = res.filter(r => harap(r) > 0), L = mut.filter(m => m.masuk > 0).map(m => ({ ...m, k: kanal(m.ket), t: new Set(tok(m.ket)) }));
    const pR = new Set, pL = new Set, pasti = [], usul = new Map;
    const ambil = (rs, ls, sebab) => { rs.forEach(r => pR.add(r.id)); ls.forEach(l => pL.add(l.id)); const x = { reservasi: rs, mutasi: ls, sebab }; if (rs.some(lintas) || rs.some(r => H.malam(r.ci, r.co) > 28)) rs.forEach(r => usul.set(r.id, { ...x, lintas: true })); else pasti.push(x); };
    // 1. Kode booking tertulis di keterangan transfer.
    const kode = {}; R.forEach(r => { if (r.kode.length >= 6) (kode[r.kode] ??= []).push(r); });
    for (const k in kode) {
      const ls = L.filter(l => !pL.has(l.id) && l.ket.replace(/\s/g, '').includes(k)); if (!ls.length) continue;
      const h = kode[k].reduce((t, r) => t + harap(r), 0), u = ls.reduce((t, l) => t + l.masuk, 0), lain = L.some(l => ls.includes(l) && Object.keys(kode).some(q => q != k && l.ket.replace(/\s/g, '').includes(q)));
      if (!lain && u <= h * 1.02 && u >= h * .8) ambil(kode[k], ls, 'Kode booking tertulis di transfer');
      else kode[k].forEach(r => usul.set(r.id, { reservasi: kode[k], mutasi: ls, sebab: 'Kode booking tertulis di transfer, jumlahnya beda' }));
    }
    // 2. Tamu Direct: nama ada di keterangan, dan jumlahnya (boleh DP + pelunasan) pas.
    const sisaR = () => R.filter(r => !pR.has(r.id)), sisaL = () => L.filter(l => !pL.has(l.id));
    sisaR().filter(r => r.sumber == 'Direct').forEach(r => {
      const nm = tok(r.tamu), [a, b] = rentang(r), ls = sisaL().filter(l => !l.k && l.tgl >= a && l.tgl <= b && nm.some(t => l.t.has(t))); if (!ls.length) return;
      const lain = sisaR().filter(x => x != r && x.sumber == 'Direct' && tok(x.tamu).some(t => nm.includes(t))), jml = ls.reduce((t, l) => t + l.masuk, 0), satu = ls.filter(l => Math.abs(harap(r) - l.masuk) <= 1);
      if (!lain.length && Math.abs(jml - harap(r)) <= 1) ambil([r], ls, ls.length > 1 ? 'Nama tamu cocok, DP dan pelunasan pas' : 'Nama tamu dan jumlah cocok');
      else if (!lain.length && satu.length == 1) ambil([r], satu, 'Nama tamu dan jumlah cocok');
      else usul.set(r.id, { reservasi: [r], mutasi: ls, sebab: 'Nama tamu mirip, jumlahnya belum pas' });
    });
    // 3. Jumlah persis dalam rentang hari yang wajar. Hanya otomatis bila semua reservasi yang berebut transfer sama-sama kebagian.
    const otaR = sisaR().filter(r => r.sumber != 'Direct'), cal = new Map;
    otaR.forEach(r => { const [a, b] = rentang(r); cal.set(r, sisaL().filter(l => l.tgl >= a && l.tgl <= b && sama(r, l) && (l.k ? l.k == r.sumber : r.sumber == 'Airbnb' || r.sumber == 'Tiket.com' || harap(r) % 5000 != 0))); });
    const lihat = new Set;
    otaR.forEach(r0 => {
      if (lihat.has(r0) || !cal.get(r0).length) return; const g = [r0], gl = new Set(cal.get(r0)); lihat.add(r0);
      for (let i = 0; i < 99; i++) { const t = otaR.filter(r => !lihat.has(r) && cal.get(r).some(l => gl.has(l))); if (!t.length) break; t.forEach(r => { lihat.add(r); g.push(r); cal.get(r).forEach(l => gl.add(l)); }); }
      const pakai = new Set, ps = []; g.sort((a, b) => a.co < b.co ? -1 : 1).forEach(r => { const l = cal.get(r).filter(l => !pakai.has(l)).sort((a, b) => a.tgl < b.tgl ? -1 : 1)[0]; if (l) { pakai.add(l); ps.push([r, l]); } });
      if (ps.length == g.length) ps.forEach(([r, l]) => ambil([r], [l], g.length > 1 ? 'Jumlah dan tanggal cocok, ada booking lain dengan jumlah sama' : 'Jumlah dan tanggal cocok'));
      else g.forEach(r => usul.set(r.id, { reservasi: [r], mutasi: cal.get(r).slice(0, 1), sebab: `${g.length} booking berjumlah sama, transfernya hanya ${gl.size}` }));
    });
    // 4. Satu transfer OTA untuk beberapa booking: dicari gabungan yang jumlahnya persis. Selalu minta persetujuan.
    sisaL().filter(l => l.k).forEach(l => {
      const c = sisaR().filter(r => !usul.has(r.id) && r.sumber == l.k && l.tgl >= rentang(r)[0] && l.tgl <= rentang(r)[1]).sort((a, b) => a.co < b.co ? 1 : -1).slice(0, 22), h = [];
      const cari = (i, s, a) => { if (h.length > 1) return; if (a.length > 1 && Math.abs(s - l.masuk) <= 1) { h.push(a); return; } if (a.length >= 4) return; for (let j = i; j < c.length; j++) if (s + harap(c[j]) <= l.masuk + 1) cari(j + 1, s + harap(c[j]), [...a, c[j]]); };
      cari(0, 0, []); if (h.length == 1) h[0].forEach(r => usul.set(r.id, { reservasi: h[0], mutasi: [l], sebab: `Satu transfer ${l.k} untuk ${h[0].length} booking, jumlahnya pas` }));
    });
    return { pasti, usul };
  }
  // Uang yang diterima dibagi menurut nilai reservasinya, sisa pembulatan ke yang terakhir.
  function bagi(rs, uang) { const h = rs.reduce((t, r) => t + harap(r), 0) || 1; let s = uang; return rs.map((r, i) => { const u = i == rs.length - 1 ? s : Math.round(uang * harap(r) / h); s -= u; return u; }); }
  return { jalan, bagi, harap, kanal, tok, lintas };
})();
