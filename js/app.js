{
const H = Hitung, $ = i => document.getElementById(i), esc = t => String(t ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const rp = n => (n < 0 ? '−' : '') + 'Rp ' + Math.abs(Math.round(n)).toLocaleString('id-ID'), nm = n => Math.round(n).toLocaleString('id-ID');
const tg = t => t && /^\d{4}-/.test(t) ? `${t.slice(8, 10)}/${t.slice(5, 7)}/${t.slice(0, 4)}` : '';
const hr = t => t ? `${+t.slice(8, 10)} ${H.BULAN[+t.slice(5, 7) - 1]}` : '';
const kini = () => new Date(Date.now() + 8 * 36e5).toISOString().slice(0, 10);

/* ---------- Sambungan ke master ---------- */
let sesi = null, bulan = localStorage.getItem('hub_bulan') || H.bulanDari(kini()), D = null, page = 'upload', timer, nUnggah = '';
try { sesi = JSON.parse(sessionStorage.getItem('hub_sesi')); } catch { }
let ramai = 0; const sibuk = a => { ramai += a; $('sibuk').hidden = ramai < 1; };
async function api(hub, isi = {}) {
  sibuk(1);
  try {
    let r; try { r = await fetch(HUB_URL, { method: 'POST', body: JSON.stringify({ hub, token: sesi?.token, ...isi }), redirect: 'follow' }); r = JSON.parse(await r.text()); }
    catch { throw new Error('Tidak tersambung ke master data. Periksa internet lalu coba lagi.'); }
    if (!r.ok) { if (r.keluar) { sesi = null; sessionStorage.removeItem('hub_sesi'); pintu(r.pesan); } const e = new Error(r.pesan || 'Belum berhasil. Coba lagi.'); e.keluar = r.keluar; throw e; }
    return r;
  } finally { sibuk(-1); }
}
const toast = t => { const e = $('toast'); e.textContent = t; e.hidden = false; try { e.hidePopover(); e.showPopover(); } catch { } clearTimeout(timer); timer = setTimeout(() => { e.hidden = true; try { e.hidePopover(); } catch { } }, 6000); };
async function muat() { D = bentuk(await api('data', { bulan })); FS.clear(); return D; }
// Setiap perubahan: kirim, ambil keadaan terbaru, gambar ulang.
async function ubah(hub, isi, pesan) {
  document.querySelectorAll('main button,dialog button').forEach(b => b.disabled = true);
  try { const r = await api(hub, isi); await muat(); $('dlg').close(); draw(); if (pesan) toast(typeof pesan == 'function' ? pesan(r) : pesan); return r; }
  catch (e) { document.querySelectorAll('main button,dialog button').forEach(b => b.disabled = false); if (!e.keluar) toast(e.message); return null; }
}

/* ---------- Bentuk data ---------- */
function bentuk(d) {
  d.res = d.reservasi.map(r => ({ id: r[0], kode: String(r[1]), unit: r[2], villa: r[3], sumber: r[4], tamu: r[5], ci: r[6], co: r[7], nilai: +r[8] || 0, net: +r[9] || 0, statusGp: r[10], payout: +r[11] || 0, tglPayout: r[12], status: r[13], catatan: r[14] }));
  d.mut = d.mutasi.map(m => ({ id: m[0], rek: m[1], tgl: m[2], ket: m[3], masuk: +m[4] || 0, keluar: +m[5] || 0, status: m[7], rujukan: m[8] }));
  // Booking yang diketik langsung di master (tanpa ID hub) tidak ditawarkan lagi.
  const kode = new Set(), tglU = new Set(); d.booking.forEach(b => { if (b[10]) return; if (b[3]) kode.add(b[3] + '|' + b[1]); else tglU.add([b[1], b[4], b[5]].join('|')); });
  d.res.forEach(r => { r.batal = /CANCEL|NO.?SHOW/.test(r.statusGp); r.manual = !r.status && ((r.kode && kode.has(r.kode + '|' + r.unit)) || tglU.has([r.unit, r.ci, r.co].join('|'))); });
  const A = H.awal(d.bulan), Z = H.akhir(d.bulan);
  d.buka = d.res.filter(r => !r.batal && !r.manual && Cocok.harap(r) > 0 && (!r.status || (r.status == 'Ditunda' && H.awal(r.catatan) <= A)));
  d.bebas = d.mut.filter(m => !m.status);
  d.cocok = Cocok.jalan(d.buka, d.bebas);
  const adaBank = d.mut.some(m => m.tgl >= A && m.tgl <= Z);
  d.adaBank = adaBank; d.adaGp = d.res.some(r => r.co > A && r.ci <= Z);
  // Hal booking yang perlu keputusan di bulan ini.
  const diBulan = r => r.status == 'Ditunda' ? r.catatan == d.bulan : r.co > A && r.ci <= Z, lihat = new Set; d.cekB = [];
  d.buka.filter(diBulan).sort((a, b) => a.unit.localeCompare(b.unit, 'id', { numeric: true }) || (a.ci < b.ci ? -1 : 1)).forEach(r => {
    if (lihat.has(r.id)) return; const u = d.cocok.usul.get(r.id);
    if (u) { u.reservasi.forEach(x => lihat.add(x.id)); d.cekB.push({ id: r.id, ...u }); }
    else if (adaBank && r.co <= kini()) d.cekB.push({ id: r.id, reservasi: [r], mutasi: [], sebab: 'Tamu sudah check-out, uangnya belum terlihat' });
  });
  d.res.filter(r => r.batal && r.status == 'Masuk' && r.co > A && r.ci <= Z).forEach(r => d.cekB.unshift({ id: r.id, reservasi: [r], mutasi: [], batal: true, sebab: 'Dibatalkan di GuestPro, tapi sudah masuk master' }));
  const dipakai = new Set; d.cekB.forEach(c => c.mutasi.forEach(m => dipakai.add(m.id))); d.cocok.pasti.forEach(c => c.mutasi.forEach(m => dipakai.add(m.id)));
  const bln = d.bebas.filter(m => m.tgl >= A && m.tgl <= Z);
  d.cekM = bln.filter(m => m.masuk && !dipakai.has(m.id)); d.cekK = bln.filter(m => m.keluar);
  d.cekN = d.nota.filter(n => n.status == 'Menunggu dicek' && n.bulan == d.bulan);
  const inp = new Set(d.input.filter(i => i[0] == d.bulan).map(i => i[1])), bs = new Set(d.bersama.filter(b => b[0] == d.bulan).map(b => b[1]));
  d.kurangI = d.unit.filter(u => !inp.has(u[0])); d.kurangB = [...new Set(d.unit.filter(u => +u[7] > 0).map(u => u[1]))].filter(k => !bs.has(k));
  return d;
}
const FS = new Map, calc = u => { if (!FS.has(u)) FS.set(u, H.fs(D, u, bulan)); return FS.get(u); };
const why = u => {
  const c = calc(u), w = []; if (c.status != 'Siap') w.push(c.status == 'Isi input bulanan' ? 'Fee dan pajak bulan ini belum diisi' : c.status == 'Isi biaya bersama' ? 'Biaya staf kompleks belum diisi' : c.status);
  if (!D.adaGp && !c.book.length) w.push('Data GuestPro bulan ini belum masuk');
  const b = D.cekB.filter(x => x.reservasi.some(r => r.unit == u)).length; if (b) w.push(b + ' booking perlu keputusan');
  const s = D.buka.filter(r => r.unit == u && (r.status ? r.catatan == bulan : r.ci <= H.akhir(bulan) && r.co > H.awal(bulan))).length - D.cekB.filter(x => !x.batal).flatMap(x => x.reservasi).filter(r => r.unit == u).length; if (s > 0) w.push(s + ' booking menunggu ' + (D.adaBank ? 'check-out' : 'rekening koran'));
  const n = D.cekN.filter(x => x.unit.some(v => v.nama == u)).length; if (n) w.push(n + ' nota manager belum dicek');
 
  return w;
};
const setuju = u => { const r = D.statusFs.find(r => r[1] == u && r[4]); if (!r) return null; return { oleh: r[3], pada: r[4], kirim: r[5], sama: Math.abs(+r[2] - calc(u).net) < 1 }; };
const app = u => !!setuju(u)?.sama;
const ust = u => { const s = setuju(u); return s && !s.sama ? ['Berubah', 'warn'] : s ? [s.kirim ? 'Terkirim' : 'Disetujui', 'ok'] : why(u).length ? ['Menunggu', 'warn'] : ['Siap dicek', 'ok']; };
const jumlahCek = () => D.cekB.length + D.cekM.length + D.cekK.length + D.cekN.length + (D.kurangI.length || D.kurangB.length ? 1 : 0);

/* ---------- Foto sampul ---------- */
const SAMPUL = [['Lavani A–F', 'lavani'], ['Lavani G & H', 'lavani-gh'], ['Lavina', 'lavina'], ['Casanina', 'casanina'], ['Casalita', 'casalita'], ['Devina', 'devina'], ['Kavana', 'kavana'], ['Kerta', 'kerta'], ['Amreta', 'amreta'], ['Kimi & Sukra', 'sukra'], ['Kumarajiva B18', 'kumarajiva'], ['Kumarajiva B8', 'kumarajiva-b8'], ['Ubud Asri', 'ubud-asri'], ['Tepi Sawah', 'tepi-sawah']];
const kunciFoto = u => /^Lavani [GH]$/.test(u) ? 'lavani-gh' : /^(Kimi|Sukra)/.test(u) ? 'sukra' : u == 'Kumarajiva B8' ? 'kumarajiva-b8' : (SAMPUL.map(s => s[1]).filter(k => u.toLowerCase().replace(/ /g, '-').startsWith(k)).sort((a, b) => b.length - a.length)[0] || 'lavani');
const FOTO = {}; async function ambilFoto(k) { if (D.foto[k] && FOTO[k]?.id != D.foto[k]) { const r = await api('foto', { kunci: k }); if (r.data) FOTO[k] = { id: D.foto[k], url: 'data:image/jpeg;base64,' + r.data }; } }
const foto = k => D.foto[k] && FOTO[k] ? FOTO[k].url : `img/sampul/${k}.jpg`;
function gantiFoto(k) { const i = document.createElement('input'); i.type = 'file'; i.accept = 'image/*'; i.onchange = async () => { try { const b = await createImageBitmap(i.files[0]), r = 730 / 412, w = Math.min(b.width, b.height * r), t = w / r, c = document.createElement('canvas'); c.width = Math.min(1460, w); c.height = c.width / r; c.getContext('2d').drawImage(b, (b.width - w) / 2, (b.height - t) / 2, w, t, 0, 0, c.width, c.height); const u = c.toDataURL('image/jpeg', .88); const h = await api('simpanFotoSampul', { kunci: k, data: u.split(',')[1] }); D.foto = h.foto; FOTO[k] = { id: h.foto[k], url: u }; draw(); toast('Foto sampul diganti dan dipakai mulai sekarang.'); } catch (e) { toast(e.message?.length < 90 && e.pesan ? e.message : 'Foto belum tersimpan. Coba file JPG atau PNG.'); } }; i.click(); }

/* ---------- Halaman ---------- */
const st = { unit: '', tab: 'b', fu: '', q: '', cek: '', batas: 25, pilih: new Set };
const head = (t, p, b = '') => `<div class="head"><div><h1>${t}</h1><p>${p}</p></div>${b}</div>`;
const NB = () => H.namaBulan(bulan), perB = () => `1 sampai ${+H.akhir(bulan).slice(8)} ${NB()}`;
const V = {
  upload() {
    const A = H.awal(bulan), Z = H.akhir(bulan), rs = D.res.filter(r => r.co > A && r.ci <= Z && !r.batal), ms = D.booking.filter(b => b[0] == bulan), siap = D.unit.filter(u => !why(u[0]).length).length, o = jumlahCek();
    const baris = (n, k, isi, tag, tb = '') => `<div class="src"><div><strong>${esc(n)}</strong><small>${k}</small></div><div>${isi}</div>${tag ? `<span class="tag ok">${tag}</span>` : tb}</div>`;
    const akhirUp = s => D.upload.filter(u => u[4] == s && u[3] == bulan && u[10] != 'Dibatalkan').at(-1);
    const rek = D.rekening.map(r => { const m = D.mut.filter(m => m.rek == r[0] && m.tgl >= A && m.tgl <= Z), u = akhirUp(r[0]); return baris(r[0], perB(), m.length ? `${m.length} baris: ${m.filter(x => x.masuk).length} uang masuk, ${m.filter(x => x.keluar).length} uang keluar<br><small>${hr(m.reduce((a, b) => a < b.tgl ? a : b.tgl, '9'))} sampai ${hr(m.reduce((a, b) => a > b.tgl ? a : b.tgl, ''))}${u ? ', ' + esc(u[5]) : ''}</small>` : '<span class="dim">Belum ada file</span>', m.length ? 'Masuk' : '', `<button data-file="${esc(r[0])}">Pilih file</button>`); }).join('');
    const py = akhirUp('Payout OTA'), hist = D.upload.filter(u => u[3] == bulan).slice(-12).reverse();
    return head(`Upload data ${NB()}`, `${ms.length} booking sudah masuk master. ${siap} dari ${D.unit.length} unit siap dibuatkan FS.`, o ? `<button class="pri" data-go="cek">Cek ${o} hal</button>` : `<button class="pri" data-go="fs">Lihat FS owner</button>`) +
      `<div id="drop"><div><h2>Taruh semua file di sini sekaligus</h2><p class="dim">Excel atau CSV dari GuestPro dan bank. PDF belum bisa dibaca, minta bank mengunduh versi Excel atau CSV.</p></div><button class="pri" data-file="">Pilih file</button></div><div class="card">` +
      baris('Data reservasi GuestPro', 'Reservation Report', rs.length ? `${rs.length} reservasi di ${NB()}, ${new Set(rs.map(r => r.unit)).size} unit${akhirUp('GuestPro') ? `<br><small>${esc(akhirUp('GuestPro')[5])}</small>` : ''}` : '<span class="dim">Belum ada file</span>', rs.length ? 'Masuk' : '', '<button data-file="GuestPro">Pilih file</button>') + rek +
      baris('Laporan payout OTA', 'Opsional, untuk Booking.com, Trip.com, Expedia', py ? `${py[7]} booking mendapat jumlah payout<br><small>${esc(py[5])}</small>` : '<span class="dim">Belum ada file</span>', py ? 'Masuk' : '', '<button data-file="Payout OTA">Pilih file</button>') +
      baris('Nota manager', 'Dari tab Nota di Maintenance Hub', `${D.nota.filter(n => n.bulan == bulan).length} nota, ${D.cekN.length} menunggu dicek<br><small>Masuk sendiri setelah tab Nota dibuka untuk manager</small>`, '', '<span></span>') + '</div>' +
      (hist.length ? `<h2 style="margin:26px 0 10px">Riwayat upload</h2><div class="card">${hist.map(u => `<div class="done"><span><strong>${esc(u[4])}</strong> <span class="dim">${esc(u[5])}, ${u[7]} baris baru dari ${u[6]}, oleh ${esc(u[2])}, ${esc(u[1])}</span></span>${u[10] == 'Dibatalkan' ? '<span class="tag">Dibatalkan</span>' : `<button data-hapus="${esc(u[0])}">Batalkan</button>`}</div>`).join('')}</div>` : '');
  },
  cek() {
    const T = [['b', 'Booking', D.cekB.length], ['m', 'Uang masuk', D.cekM.length], ['k', 'Uang keluar', D.cekK.length], ['n', 'Nota manager', D.cekN.length], ['f', 'Fee dan biaya bulanan', D.kurangI.length + D.kurangB.length]];
    const tab = st.cek || (T.find(t => t[2]) || T[0])[0], o = jumlahCek(); st.cekKini = tab;
    return head(o ? 'Perlu dicek' : 'Tidak ada yang perlu dicek', o ? `Yang pasti sudah masuk sendiri. Yang di sini butuh keputusan untuk ${NB()}, dan FS langsung ikut berubah.` : `Semua uang masuk dan biaya ${NB()} sudah punya tempat.`) +
      `<div class="seg segs">${T.map(t => `<button data-cek="${t[0]}" aria-pressed="${t[0] == tab}">${t[1]}${t[2] ? `<b>${t[2]}</b>` : ''}</button>`).join('')}</div>` + ({ b: cekBooking, m: () => cekMutasi(D.cekM, 'masuk'), k: () => cekMutasi(D.cekK, 'keluar'), n: cekNota, f: cekBulanan })[tab]();
  },
  master() { return head('Master data ' + NB(), 'Isi sheet Booking dan Petty cash di DNA Accounting Hub.') + `<div class="tools"><div class="seg"><button data-tab="b" aria-pressed="${st.tab == 'b'}">Booking</button><button data-tab="p" aria-pressed="${st.tab == 'p'}">Petty cash</button></div><select id="fu" aria-label="Unit"><option value="">Semua unit</option>${D.unit.map(u => `<option ${st.fu == u[0] ? 'selected' : ''}>${esc(u[0])}</option>`).join('')}</select><input id="q" type="search" placeholder="Cari kode atau keterangan" aria-label="Cari" value="${esc(st.q)}"></div><div class="card scroll" id="tb" tabindex="0" role="region" aria-label="Tabel master data">${tbl()}</div>`; },
  fs() {
    const U = D.unit.map(u => u[0]); if (!U.includes(st.unit)) st.unit = U[0]; const u = st.unit, c = calc(u), w = why(u), s = setuju(u), a = app(u), rd = U.filter(x => !why(x).length && !app(x)), draf = D.unit.find(x => x[0] == u)[9] == 'Draf';
    const L = (a, b, k = '') => `<div class="ln ${k}"><span>${esc(a)}</span><span class="num">${b}</span></div>`;
    return head(U.every(app) ? `Semua FS ${NB()} sudah disetujui` : `${U.filter(x => !why(x).length).length} dari ${U.length} FS siap`, `Total hasil bersih sementara ${rp(U.reduce((t, x) => t + calc(x).net, 0))}.`, `<div class="tools" style="margin:0"><button data-go="foto">Foto sampul</button>${rd.length > 1 ? `<button id="okall">Setujui ${rd.length} FS yang siap</button>` : ''}</div>`) +
      `<div class="fs"><div class="card units">${U.map(x => { const s = ust(x); return `<button data-unit="${esc(x)}" aria-pressed="${x == u}"><span>${esc(x)}</span><span class="tag ${s[1]}">${s[0]}</span></button>`; }).join('')}</div>
<article class="card sheet"><header><div><h2 style="font-size:22px">${esc(u)}</h2><span class="dim">${NB()}${s && a ? `, disetujui ${esc(s.oleh)} ${tg(s.pada)}` : ''}</span></div>${a ? '<button id="batalfs">Batalkan persetujuan</button>' : w.length ? '' : '<button class="pri" id="appr">Setujui FS</button>'}</header>
${s && !a ? `<div class="why">Angkanya berubah sejak disetujui. Periksa lalu setujui lagi sebelum dibagikan.</div>` : ''}${w.length ? `<div class="why">Angka masih sementara, menunggu:<ul>${w.map(x => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}${draf ? '<div class="why">Pengaturan fee unit ini masih berstatus Draf di master, belum dicek akunting.</div>' : ''}
${L('Pendapatan', rp(c.r), 'h')}${Object.entries(c.src).map(([a, b]) => L(a, nm(b), 'dim')).join('')}${L('Biaya', rp(c.c), 'h')}${Object.entries(c.cat).map(([a, b]) => L(a, nm(b), 'dim')).join('')}${L(c.mn ? 'Management fee, minimum' : `Management fee ${(c.rate * 100).toLocaleString('id-ID')}%`, rp(c.fee), 'h')}${L('Hasil bersih', rp(c.net), 'net')}
${L('Setoran petty cash dari owner', rp(c.setoran), 'dim')}${L('Ditransfer ke owner', rp(c.transfer), 'dim')}${L('Ditagih ke owner', rp(c.tagihan), 'dim')}
<div class="lamp"><div><strong>Laporan PDF untuk owner</strong><br><span class="dim">Lampiran maintenance belum tersambung ke Maintenance Hub</span></div><button id="lap" class="${a ? 'pri' : ''}">${a ? 'Buat laporan PDF' : 'Lihat draf laporan'}</button></div></article></div>`;
  },
  laporan() {
    const u = st.unit || D.unit[0][0]; st.unit = u; const a = app(u), x = laporan({ villa: u, bulan: NB(), per: perB(), foto: foto(kunciFoto(u)), c: calc(u), draf: !a });
    return head('Laporan ' + esc(u), a ? `${NB()}, ${x.n} halaman. ${setuju(u).kirim ? 'Sudah ditandai terkirim ke owner.' : 'Siap dibagikan ke owner.'}` : 'Masih draf. PDF bisa dibagikan atau diunduh setelah FS disetujui.', `<div class="tools" style="margin:0"><button data-go="fs">Kembali ke FS</button><button class="pri" id="kirim" ${a ? '' : 'disabled'}>Bagikan ke WhatsApp</button><button id="pdf" ${a ? '' : 'disabled'}>Unduh PDF</button></div>`) + `<div class="pages">${x.html}</div>`;
  },
  foto() { return head('Foto sampul laporan', 'Foto pengganti disimpan di Google Drive dan langsung dipakai di laporan semua orang.', '<button data-go="fs">Kembali ke FS</button>') + `<div class="covers">${SAMPUL.map(([n, k]) => `<div class="card"><div class="shell"><article class="pg cover">${sampul({ villa: n, bulan: NB(), per: perB(), foto: foto(k), hal: 3 })}</article></div><div class="ket"><strong>${esc(n)}</strong></div><button data-foto="${k}">Ganti foto</button></div>`).join('')}</div>`; }
};
const lagi = (n, l) => n > l ? `<div style="text-align:center;margin:18px 0"><button id="lagi">Tampilkan ${n - l} lagi</button></div>` : '';
const kartuR = r => `<div class="m"><b>${esc(r.unit)}${r.tamu ? ', ' + esc(r.tamu) : ''}</b>${esc(r.sumber)}${r.kode ? ' ' + esc(r.kode) : ''}, ${hr(r.ci)} sampai ${hr(r.co)}<small>Nilai bersih ${rp(Cocok.harap(r))}</small></div>`;
const kartuM = m => `<div class="m"><b>${rp(m.masuk || m.keluar)}</b>${esc(m.rek)}, ${tg(m.tgl)}<small>${esc(m.ket)}</small></div>`;
function cekBooking() {
  const sudah = D.res.filter(r => r.status && r.co > H.awal(bulan) && r.ci <= H.akhir(bulan));
  return (!D.adaBank && D.buka.length ? '<div class="card empty">Rekening koran bulan ini belum masuk, jadi booking yang belum ketemu uangnya belum ditampilkan di sini.</div><br>' : '') + D.cekB.slice(0, st.batas).map((c, i) => {
    const pas = c.mutasi.length, uang = c.mutasi.reduce((t, m) => t + m.masuk, 0), h = c.reservasi.reduce((t, r) => t + Cocok.harap(r), 0), cukup = pas && uang <= h * 1.02 && uang >= h * .95;
    return `<section class="card item"><div><h2>${esc(c.sebab)}</h2><div class="ev"><div><span class="sm">Reservasi GuestPro</span>${c.reservasi.map(kartuR).join('')}</div><div><span class="sm">Rekening bank</span>${pas ? c.mutasi.map(kartuM).join('') : '<b>Tidak ditemukan</b>'}${pas && Math.abs(uang - h) > 1 ? `<small>Selisih ${rp(uang - h)}</small>` : ''}</div></div></div><div class="opts">${c.batal ? `<button class="pri" data-lepas="${esc(c.id)}">Keluarkan dari master</button>` : `${cukup ? `<button class="pri" data-ya="${i}">${c.reservasi.some(Cocok.lintas) ? 'Benar, bagi per malam' : 'Benar, masukkan'}</button>` : ''}<button data-pilihb="${i}" class="${cukup ? '' : 'pri'}">${cukup ? 'Bukan, pilih sendiri' : pas ? 'Lengkapi pembayarannya' : 'Pilih uang masuknya'}</button><button data-tunda="${i}">Tunda ke bulan berikutnya</button><button data-buang="${i}">Tidak masuk FS</button>`}</div></section>`;
  }).join('') + lagi(D.cekB.length, st.batas) + (!D.cekB.length ? '<div class="card empty">Tidak ada booking yang perlu keputusan.</div>' : '') +
    (sudah.length ? `<h2 style="margin:26px 0 10px">Sudah diputuskan, ${sudah.length} booking</h2><div class="card scroll" style="max-height:420px">${sudah.map(r => `<div class="done"><span>${esc(r.unit)}, ${esc(r.sumber)} ${esc(r.kode)}, ${hr(r.ci)} sampai ${hr(r.co)}: ${r.status == 'Masuk' ? 'masuk master' : r.status == 'Ditunda' ? 'ditunda ke ' + esc(r.catatan) : 'tidak masuk FS'}</span><button data-lepas="${esc(r.id)}">Ubah</button></div>`).join('')}</div>` : '');
}
function cekMutasi(l, arah) {
  const sudah = D.mut.filter(m => m.status && m.status != 'Booking' && m[arah] && m.tgl >= H.awal(bulan) && m.tgl <= H.akhir(bulan));
  return `<p class="dim" style="margin-bottom:14px">${arah == 'masuk' ? 'Uang masuk yang belum ketemu bookingnya. Centang beberapa sekaligus kalau bukan uang tamu.' : 'Uang keluar dari bank. Pilih unit kalau biaya villa, atau tandai milik CV. Baris gaji tidak disimpan di sini.'}</p>` +
    (l.length ? `<input type="search" id="cm" placeholder="Cari keterangan, rekening, atau jumlah" aria-label="Cari" style="width:min(420px,100%);margin-bottom:14px"><div class="card"><table><thead><tr><th><input type="checkbox" id="semua" aria-label="Pilih semua"><th>Tanggal<th>Rekening<th>Keterangan<th class="num">Jumlah<th></thead><tbody>${l.map(m => `<tr data-t="${esc(`${m.ket} ${m.rek} ${m[arah]} ${nm(m[arah])}`.toLowerCase())}"><td><input type="checkbox" data-m="${m.id}" ${st.pilih.has(m.id) ? 'checked' : ''} aria-label="Pilih baris"><td>${tg(m.tgl)}<td>${esc(m.rek)}<td class="ket">${esc(m.ket)}<td class="num">${nm(m[arah])}<td>${arah == 'masuk' ? `<button class="mini" data-untuk="${m.id}">Pilih booking</button>` : `<button class="mini" data-biaya="${m.id}">Biaya unit</button>`}`).join('')}</table><div class="bawah"><span id="npilih">${st.pilih.size} dipilih</span><button data-ms="Milik CV">Milik CV</button>${arah == 'keluar' ? '<button data-ms="Sudah tercatat">Sudah tercatat dari nota</button>' : ''}</div></div>` : `<div class="card empty">Tidak ada uang ${arah} yang perlu keputusan.</div>`) +
    (sudah.length ? `<h2 style="margin:26px 0 10px">Sudah diputuskan, ${sudah.length} baris</h2><div class="card scroll" style="max-height:420px">${sudah.map(m => `<div class="done"><span>${tg(m.tgl)}, ${rp(m[arah])}, ${esc(m.status)}<br><span class="sm">${esc(m.ket)}</span></span><button data-mu="${m.id}">Ubah</button></div>`).join('')}</div>` : '');
}
function cekNota() {
  const ok = D.nota.filter(n => n.bulan == bulan && n.status == 'Disetujui'), ft = f => /^https:\/\//.test(f || '') ? `<a href="${esc(f)}" target="_blank" rel="noopener">Lihat foto nota</a>` : 'Tanpa foto';
  return (D.cekN.map(n => `<section class="card item"><div><h2>${esc(n.keterangan)}</h2><div class="ev"><div><span class="sm">Nota ${esc(n.kode)}</span><b>${rp(n.total)}</b>${esc(n.kategori)}, ${tg(n.tanggal)}<small>${esc(n.dibayar)}${n.tiket ? ', tiket ' + esc(n.tiket) : ''}</small></div><div><span class="sm">Villa</span><b>${esc(n.unit.map(u => u.nama).join(', '))}</b>${esc(String(n.pengirim).replace(/ \(.*\)$/, ''))}<small>${ft(n.foto)}${n.alasanTanpaNota ? ': ' + esc(n.alasanTanpaNota) : ''}</small></div></div></div><div class="opts"><button class="pri" data-nota="setujui:${esc(n.kode)}">Setujui</button><button data-notak="${esc(n.kode)}">Kembalikan ke manager</button></div></section>`).join('') || '<div class="card empty">Tidak ada nota yang menunggu.</div>') +
    (ok.length ? `<h2 style="margin:26px 0 10px">Sudah disetujui</h2><div class="card">${ok.map(n => `<div class="done"><span>${esc(n.keterangan)}, ${rp(n.total)}, ${esc(n.unit.map(u => u.nama).join(', '))}</span><button data-nota="batalkan:${esc(n.kode)}">Ubah</button></div>`).join('')}</div>` : '');
}
function cekBulanan() {
  const inp = u => D.input.find(i => i[0] == bulan && i[1] == u) || [], bs = k => D.bersama.find(b => b[0] == bulan && b[1] == k) || [], uang = (n, v) => `<input class="uang" inputmode="numeric" data-k="${n}" value="${v === '' || v === undefined || v === null ? '' : nm(v)}" aria-label="${n}">`, rate = u => calc(u[0]).dasar < (+u[4] || 0);
  const komp = [...new Set(D.unit.filter(u => +u[7] > 0).map(u => u[1]))];
  return `<h2 style="margin-bottom:10px">Biaya staf per kompleks</h2><div class="card scroll" style="max-height:none"><table class="rapat" id="tbs"><thead><tr><th>Kompleks<th class="num">Gaji staf sebulan<th class="num">BPJS tenaga kerja<th class="num">BPJS kesehatan<th class="num">Keamanan per unit</thead><tbody>${komp.map(k => { const b = bs(k); return `<tr data-komp="${esc(k)}"><td>${esc(k)} ${b.length ? '' : '<span class="tag warn">Belum diisi</span>'}<td class="num">${uang('gaji', b[2])}<td class="num">${uang('bpjsTk', b[3])}<td class="num">${uang('bpjsKes', b[4])}<td class="num">${uang('keamanan', b[5])}`; }).join('')}</table><div class="bawah"><button class="pri" id="sbersama">Simpan biaya staf</button><span class="dim">Hanya baris yang ada isinya yang disimpan.</span></div></div>
<h2 style="margin:26px 0 10px">Fee dan pajak per unit</h2><div class="card scroll" style="max-height:none"><table class="rapat" id="tin"><thead><tr><th>Unit<th>Minimum fee<th class="num">Pajak ABT<th class="num">Pajak Dispenda<th class="num">Setoran petty cash owner</thead><tbody>${D.unit.map(u => { const i = inp(u[0]); return `<tr data-un="${esc(u[0])}"><td>${esc(u[0])} ${rate(u) ? '<span class="tag">Fee di bawah minimum</span>' : ''}<td><select data-k="minimum" aria-label="Minimum fee"><option value="">Pilih</option>${['Pakai', 'Bebaskan'].map(o => `<option ${i[2] == o ? 'selected' : ''}>${o}</option>`).join('')}</select><td class="num">${uang('abt', i[3])}<td class="num">${uang('dispenda', i[4])}<td class="num">${uang('setoran', i[5])}`; }).join('')}</table><div class="bawah"><button class="pri" id="sinput">Simpan fee dan pajak</button><button id="semuabebas">Isi yang kosong: Bebaskan</button><button id="semuapakai">Isi yang kosong: Pakai</button></div></div>`;
}
function tbl() {
  const f = st.q.toLowerCase(), b = st.tab == 'b', src = (b ? D.booking : D.petty).filter(x => x[0] == bulan && (!st.fu || x[1] == st.fu) && (b ? `${x[3]} ${x[2]} ${x[9]}` : `${x[3]} ${x[5]} ${x[8]}`).toLowerCase().includes(f)).sort((x, y) => x[1].localeCompare(y[1], 'id', { numeric: true }) || String(x[b ? 4 : 2]).localeCompare(String(y[b ? 4 : 2])));
  if (!src.length) return '<div class="empty">Belum ada baris yang cocok.</div>'; const tot = src.reduce((t, x) => t + (+x[b ? 6 : 4] || 0), 0);
  return b ? `<table><thead><tr><th>Unit<th>Sumber<th>Kode booking<th>Check-in<th>Check-out<th class="num">Uang diterima<th>Rekening penerima<th>Tanggal uang masuk<th>Catatan</thead><tbody>${src.map(x => `<tr><td>${esc(x[1])}<td>${esc(x[2])}<td>${esc(x[3])}<td>${tg(x[4])}<td>${tg(x[5])}<td class="num">${nm(+x[6] || 0)}<td>${esc(x[7])}<td>${tg(x[8])}<td class="nt">${esc(x[9])}`).join('')}<tr><td colspan="5"><strong>${src.length} baris</strong><td class="num"><strong>${nm(tot)}</strong><td colspan="3"></table>`
    : `<table><thead><tr><th>Unit<th>Tanggal<th>Keterangan<th class="num">Jumlah<th>Kategori<th>Dibayar dari<th>Asal data<th>Kode nota</thead><tbody>${src.map(x => `<tr><td>${esc(x[1])}<td>${tg(x[2])}<td class="w">${esc(x[3])}<td class="num">${nm(+x[4] || 0)}<td>${esc(x[5])}<td>${esc(x[6])}<td>${/^BK-/.test(x[8]) ? 'Rekening koran' : /^N-/.test(x[8]) ? 'Nota manager' : 'Diketik di master'}<td>${esc(x[8])}`).join('')}<tr><td colspan="3"><strong>${src.length} baris</strong><td class="num"><strong>${nm(tot)}</strong><td colspan="4"></table>`;
}

/* ---------- Menulis booking ---------- */
const rekB = m => D.rekening.find(r => r[0] == m.rek)?.[1] || '';
const pasangan = (rs, ms, uang) => { uang ??= Cocok.bagi(rs, ms.reduce((t, m) => t + m.masuk, 0)); return { mutasi: ms.map(m => m.id), catatan: rs.length > 1 ? `Bagian dari satu transfer untuk ${rs.length} booking` : '', reservasi: rs.map((r, i) => { const b = H.bagiMalam(r.ci, r.co, uang[i]); return { id: r.id, baris: b.length > 1 ? b.map(x => ({ ...x, catatan: `${x.malam} dari ${H.malam(r.ci, r.co)} malam` })) : [{ bulan: r.status == 'Ditunda' ? r.catatan : b[0].bulan, uang: uang[i] }] }; }) }; };
// Biaya admin, bunga, dan transfer hasil ke owner (diberi keterangan "Income ...") bukan biaya villa, jadi langsung ditandai milik CV.
const BUKAN_VILLA = /BIAYA (ADM|TXN|TRANSAKSI)|ADMIN FEE|FEE REBATE|\bBUNGA\b|\bINTEREST\b|WITHHOLDING TAX|PAJAK BUNGA/i, KE_OWNER = /\bINCOME\b/i;
async function tandaiCV() { const id = D.bebas.filter(m => BUKAN_VILLA.test(m.ket) || (m.keluar && KE_OWNER.test(m.ket))).map(m => m.id); if (id.length) { await api('mutasi', { id, status: 'Milik CV' }); await muat(); } return id.length; }
async function otomatis() { const p = D.cocok.pasti; if (!p.length) return 0; const r = await api('cocok', { pasangan: p.map(x => pasangan(x.reservasi, x.mutasi)) }); await muat(); return p.reduce((t, x) => t + x.reservasi.length, 0) - r.dilewati.length; }
function dialogPilih(rs0, ms0) {
  const d = $('dlg'), rs = new Set(rs0.map(r => r.id)), ms = new Set(ms0.map(m => m.id)), dariBank = !rs0.length, tgt = dariBank ? ms0.reduce((t, m) => t + m.masuk, 0) : rs0.reduce((t, r) => t + Cocok.harap(r), 0);
  const dekat = x => Math.abs(x - tgt), nama = new Set(rs0.flatMap(r => Cocok.tok(r.tamu))), mir = m => Cocok.tok(m.ket).some(t => nama.has(t)) ? 0 : 1;
  const kiri = dariBank ? [...D.buka].sort((a, b) => dekat(Cocok.harap(a)) - dekat(Cocok.harap(b))) : [...rs0, ...D.buka.filter(r => !rs.has(r.id) && rs0.some(x => x.sumber == r.sumber)).sort((a, b) => Math.abs(Date.parse(a.co) - Date.parse(rs0[0].co)) - Math.abs(Date.parse(b.co) - Date.parse(rs0[0].co)))];
  const kanan = dariBank ? [...ms0, ...D.bebas.filter(m => m.masuk && !ms.has(m.id))] : [...ms0, ...D.bebas.filter(m => m.masuk && !ms.has(m.id)).sort((a, b) => mir(a) - mir(b) || dekat(a.masuk) - dekat(b.masuk))];
  let tangan = false;
  const daftar = (l, s, j, isi) => `<input type="search" data-cari="${j}" placeholder="Cari" aria-label="Cari ${j}" style="width:100%;margin-top:8px"><div class="pilih" id="p-${j}">${l.slice(0, 400).map(x => `<label data-t="${esc(isi(x).replace(/<[^>]+>/g, ' ').toLowerCase())}"><input type="checkbox" data-${j}="${esc(x.id)}" ${s.has(x.id) ? 'checked' : ''}><span class="k">${isi(x)}</span></label>`).join('')}</div>`;
  d.innerHTML = `<h2>Pasangkan booking dengan uangnya</h2><p class="dim">Boleh beberapa booking untuk satu transfer, atau beberapa transfer untuk satu booking.</p><div class="fs" style="grid-template-columns:1fr 1fr;margin-top:14px"><div><strong>Booking</strong>${daftar(kiri, rs, 'r', kartuR)}</div><div><strong>Uang masuk</strong> <button type="button" class="mini" id="tangan" style="float:right;min-height:30px">Tidak ada di bank</button>${daftar(kanan, ms, 'u', kartuM)}<div id="tg" hidden><label>Diterima di<select id="trek">${[...new Set([...D.rekening.map(r => r[1]), 'Rekening owner'])].map(r => `<option>${esc(r)}</option>`).join('')}</select></label><label>Tanggal uang masuk<input type="date" id="ttgl" value="${rs0[0]?.co || ''}"></label></div></div></div><div id="alok"></div><div class="akt"><button type="button" id="tutup">Batal</button><button type="button" class="pri" id="simpan">Masukkan ke master</button></div>`;
  const R = () => kiri.filter(r => rs.has(r.id)), Mm = () => tangan ? [] : kanan.filter(m => ms.has(m.id));
  const alok = () => { const a = R(), u = tangan ? a.reduce((t, r) => t + Cocok.harap(r), 0) : Mm().reduce((t, m) => t + m.masuk, 0), b = Cocok.bagi(a, u), h = a.reduce((t, r) => t + Cocok.harap(r), 0);
    $('alok').innerHTML = a.length ? `<p style="margin-top:16px"><strong>Uang diterima ${rp(u)}</strong>, nilai booking ${rp(h)}${Math.abs(u - h) > 1 ? `, selisih ${rp(u - h)}` : ', pas'}</p><div class="kol">${a.map((r, i) => `<label>${esc(r.unit)}, ${hr(r.ci)}<input class="uang" data-uang inputmode="numeric" value="${nm(b[i])}"></label>`).join('')}</div>` : ''; $('simpan').disabled = !a.length || (!tangan && !Mm().length); };
  d.onchange = e => { const t = e.target; if (t.dataset.r) { t.checked ? rs.add(t.dataset.r) : rs.delete(t.dataset.r); alok(); } if (t.dataset.u) { t.checked ? ms.add(t.dataset.u) : ms.delete(t.dataset.u); alok(); } };
  d.oninput = e => { const j = e.target.dataset.cari; if (j) $('p-' + j).querySelectorAll('label').forEach(l => l.hidden = !l.dataset.t.includes(e.target.value.toLowerCase())); };
  d.onclick = e => { const i = e.target.id; if (i == 'tutup') d.close(); if (i == 'tangan') { tangan = !tangan; $('p-u').hidden = tangan; $('tg').hidden = !tangan; e.target.textContent = tangan ? 'Pilih dari bank' : 'Tidak ada di bank'; alok(); }
    if (i == 'simpan') { const uang = [...d.querySelectorAll('[data-uang]')].map(x => Baca.angka(x.value)?.n); if (uang.some(x => !(x > 0))) return toast('Isi jumlah uang untuk setiap booking.'); const p = pasangan(R(), Mm(), uang); if (tangan) { p.rekening = $('trek').value; p.tanggal = $('ttgl').value; if (!p.tanggal) return toast('Isi tanggal uang masuk.'); } tulis([p]); } };
  alok(); d.showModal();
}
const tulis = p => ubah('cocok', { pasangan: p }, r => r.dilewati.length ? 'Sebagian sudah diputuskan orang lain, jadi dilewati.' : 'Masuk ke master data.');
function dialogBiaya(m) {
  const d = $('dlg'), cari = m.ket.toUpperCase(), tebak = D.unit.filter(u => cari.includes(u[0].toUpperCase())).map(u => u[0]), kat = D.kategori.find(k => cari.includes(k.toUpperCase())) || (/PLN|LISTRIK/.test(cari) ? 'Listrik' : /WIFI|INDIHOME|TELKOM/.test(cari) ? 'Internet' : ''), bl = D.daftarBulan || [bulan];
  d.innerHTML = `<h2>Catat sebagai biaya unit</h2>${kartuM(m)}<div class="kol"><label>Kategori<select id="bkat"><option value="">Pilih</option>${D.kategori.map(k => `<option ${k == kat ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select></label><label>Masuk FS bulan<select id="bbln">${bl.map(b => `<option ${b == bulan ? 'selected' : ''}>${esc(b)}</option>`).join('')}</select></label></div><label>Keterangan di FS owner<input id="bket" maxlength="200" placeholder="Misalnya: Listrik PLN"></label><label>Unit, dibagi rata kalau lebih dari satu</label><div class="tools" style="margin:8px 0 0">${[...new Set(D.unit.map(u => u[1]))].filter(k => D.unit.filter(u => u[1] == k).length > 1).map(k => `<button type="button" class="mini" data-kom="${esc(k)}" style="min-height:34px">Semua ${esc(k)}</button>`).join('')}</div><div class="chip">${D.unit.map(u => `<label><input type="checkbox" data-bu="${esc(u[0])}" ${tebak.includes(u[0]) ? 'checked' : ''}>${esc(u[0])}</label>`).join('')}</div><p id="bbagi" style="margin-top:14px;font-weight:600"></p><div class="akt"><button type="button" id="tutup">Batal</button><button type="button" class="pri" id="simpan">Masukkan ke petty cash</button></div>`;
  const U = () => [...d.querySelectorAll('[data-bu]:checked')].map(x => x.dataset.bu), b = () => $('bbagi').textContent = U().length ? `${rp(m.keluar / U().length)} per unit untuk ${U().length} unit` : 'Pilih unit dulu.'; b();
  d.onchange = b; d.oninput = null; d.onclick = e => { const t = e.target; if (t.dataset.kom) { const k = D.unit.filter(u => u[1] == t.dataset.kom).map(u => u[0]), x = [...d.querySelectorAll('[data-bu]')].filter(i => k.includes(i.dataset.bu)), on = !x.every(i => i.checked); x.forEach(i => i.checked = on); b(); } if (t.id == 'tutup') d.close();
    if (t.id == 'simpan') { if (!U().length || !$('bkat').value || !$('bket').value.trim()) return toast('Lengkapi kategori, keterangan, dan unit.'); ubah('biaya', { id: m.id, unit: U(), kategori: $('bkat').value, bulan: $('bbln').value, keterangan: $('bket').value }, 'Masuk ke petty cash.'); } };
  d.showModal();
}

/* ---------- Upload file ---------- */
const skrip = s => new Promise((y, n) => { const e = document.createElement('script'); e.src = s; e.onload = y; e.onerror = n; document.head.append(e); });
function pilihFile(tujuan) { const i = document.createElement('input'); i.type = 'file'; i.multiple = !tujuan; i.accept = '.xls,.xlsx,.csv,.txt'; i.onchange = () => proses([...i.files], tujuan); i.click(); }
let jalan = false;
async function proses(files, tujuan = '') {
  if (jalan || !files.length) return; jalan = true; sibuk(1); const hasil = [];
  try {
    if (!window.XLSX) await skrip('js/xlsx.full.min.js');
    for (const f of files) {
      if (/\.pdf$/i.test(f.name)) { hasil.push(f.name + ': PDF belum bisa dibaca, pakai Excel atau CSV'); continue; }
      try { const h = await satuFile(f, tujuan); if (h) hasil.push(h); } catch (e) { if (e.keluar) return; hasil.push(`${f.name}: ${e.message}`); }
    }
    await muat(); const cv = await tandaiCV(), n = await otomatis(); if (cv) hasil.push(`${cv} baris biaya admin, bunga, dan transfer hasil ke owner ditandai milik CV.`); if (n) hasil.push(`${n} booking langsung ketemu uangnya dan masuk master.`); draw(); if (hasil.length) kabar(hasil);
  } catch (e) { if (!e.keluar) toast(e.message || 'File belum terbaca.'); } finally { jalan = false; sibuk(-1); }
}
function kabar(l) { const d = $('dlg'); d.onchange = d.oninput = null; d.innerHTML = `<h2>Hasil upload</h2><ul>${l.map(x => `<li style="margin:8px 0">${esc(x)}</li>`).join('')}</ul><div class="akt"><button type="button" class="pri" id="tutup">Selesai</button></div>`; d.onclick = e => { if (e.target.id == 'tutup') d.close(); }; d.showModal(); }
const tanya = (html, ambil, siap) => new Promise(y => { const d = $('dlg'); let h = null; d.innerHTML = html + '<div class="akt"><button type="button" id="tutup">Lewati file ini</button><button type="button" class="pri" id="simpan">Masukkan</button></div>'; d.oninput = null; d.onchange = () => siap?.(); d.onclick = e => { if (e.target.id == 'tutup') d.close(); if (e.target.id == 'simpan') { h = ambil(); if (h) d.close(); } }; d.addEventListener('close', () => y(h), { once: true }); d.showModal(); siap?.(); });
async function satuFile(f, tujuan) {
  let L; try { L = Baca.lembar(XLSX, await f.arrayBuffer(), f.name); } catch { throw new Error('file tidak terbaca. Pakai Excel atau CSV.'); }
  if (!L.length) throw new Error('file kosong.');
  const g = L.map(s => Baca.guestpro(s.baris)).find(Boolean); if (g) return masukGuestpro(f, g);
  if (tujuan == 'GuestPro') throw new Error('ini bukan Reservation Report dari GuestPro.');
  return masukBank(f, L, tujuan);
}
async function masukGuestpro(f, g) {
  const isi = g.isi.filter(r => !/^(prema|lavanya)\b/i.test(r.villa)), peta = Object.fromEntries(D.villa.map(v => [v[0], v[1]])), baru = [...new Set(isi.map(r => r.villa))].filter(v => !peta[v]);
  if (baru.length) {
    const h = await tanya(`<h2>Nama villa baru di GuestPro</h2><p class="dim">Pilih unit FS-nya sekali saja, berikutnya diingat.</p>${baru.map((v, i) => `<label>${esc(v)}<select data-v="${i}"><option value="">Pilih unit</option><option>Lewati</option>${D.unit.map(u => `<option>${esc(u[0])}</option>`).join('')}</select></label>`).join('')}`, () => { const p = [...document.querySelectorAll('[data-v]')].map(s => [baru[s.dataset.v], s.value]); return p.every(x => x[1]) ? p : (toast('Pilih unit untuk semua nama.'), null); });
    if (!h) return f.name + ': dilewati'; await api('petaVilla', { peta: h }); h.forEach(([a, b]) => peta[a] = b);
  }
  const kirim = isi.filter(r => peta[r.villa] != 'Lewati').map(r => ({ ...r, unit: peta[r.villa] })); if (!kirim.length) return f.name + ': tidak ada villa yang cocok';
  const r = await api('upload', { jenis: 'reservasi', sumber: 'GuestPro', bulan, namaFile: f.name, baris: kirim, catatan: g.periode });
  return `${f.name}: ${kirim.length} reservasi, ${r.baru} baru dan ${r.sudahAda} diperbarui.${g.kosong.n ? ` ${g.kosong.n} baris senilai ${rp(g.kosong.nilai)} tidak punya nama villa di GuestPro, jadi dilewati.` : ''}`;
}
async function masukBank(f, L, tujuan) {
  let s = L.map(x => ({ x, j: Baca.cariJudul(x.baris) })).filter(x => x.j).sort((a, b) => b.x.baris.length - a.x.baris.length)[0];
  if (!s) throw new Error('kolom tanggal dan jumlah tidak ditemukan. Kirim file ini ke Surya supaya pembacanya disesuaikan.');
  const k0 = s.j.k, judul = s.x.baris[s.j.i].map(Baca.teks), kol = (n, w) => `<label>${w}<select data-kol="${n}"><option value="">Tidak ada</option>${judul.map((t, i) => t ? `<option value="${i}" ${k0[n] === i ? 'selected' : ''}>${esc(t)}</option>` : '').join('')}</select></label>`;
  const tebak = tujuan || (k0.kode !== undefined && k0.saldo === undefined ? 'Payout OTA' : Baca.tebakRekening(s.x, D.rekening, f.name)); let hs = null;
  const ok = await tanya(`<h2>${esc(f.name)}</h2><p class="dim">Pastikan rekening dan kolomnya benar.</p><label>Isi file<select id="frek"><option value="">Pilih rekening</option>${[...D.rekening.map(r => r[0]), 'Payout OTA'].map(r => `<option ${r == tebak ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select></label><div class="kol">${kol('tgl', 'Tanggal')}${kol('ket', 'Keterangan')}${kol('kode', 'Kode booking')}${kol('jumlah', 'Jumlah (satu kolom)')}${kol('kredit', 'Uang masuk')}${kol('debet', 'Uang keluar')}${kol('tanda', 'Tanda D/C')}${kol('saldo', 'Saldo')}</div><div id="flihat" style="margin-top:16px"></div>`,
    () => { if (!$('frek').value) return toast('Pilih rekening dulu.'), null; if (!hs?.isi.length) return toast('Belum ada baris yang terbaca. Periksa kolomnya.'), null; return { rek: $('frek').value, ...hs }; },
    () => {
      const k = {}; document.querySelectorAll('[data-kol]').forEach(x => { if (x.value !== '') k[x.dataset.kol] = +x.value; }); const po = $('frek').value == 'Payout OTA';
      document.querySelectorAll('[data-kol]').forEach(x => x.closest('label').hidden = po ? !['tgl', 'kode', 'jumlah'].includes(x.dataset.kol) : x.dataset.kol == 'kode');
      if (po) { const p = k.kode !== undefined && k.tgl !== undefined ? Baca.payout(s.x.baris, s.j.i, k, bulan) : []; hs = { isi: p, payout: true }; $('flihat').innerHTML = `<strong>${p.length} booking terbaca</strong>${p.slice(0, 3).map(b => `<div class="sm">${esc(b.kode)}, ${tg(b.tgl)}, ${rp(b.nilai)}</div>`).join('')}`; return; }
      const m = k.tgl === undefined ? { isi: [], buang: [] } : Baca.mutasi(s.x.baris, s.j.i, k, bulan), c = Baca.cekSaldo(m.isi), t = m.isi.map(b => b.tgl).sort(); hs = m; hs.saldo = c;
      $('flihat').innerHTML = m.isi.length ? `<table class="rapat"><thead><tr><th>Tanggal<th>Keterangan<th class="num">Masuk<th class="num">Keluar<th class="num">Saldo</thead><tbody>${m.isi.slice(0, 4).map(b => `<tr><td>${tg(b.tgl)}<td class="ket">${esc(b.ket.slice(0, 80))}<td class="num">${b.masuk ? nm(b.masuk) : ''}<td class="num">${b.keluar ? nm(b.keluar) : ''}<td class="num">${b.saldo === null ? '' : nm(b.saldo)}`).join('')}</table><p style="margin-top:12px"><strong>${m.isi.length} baris, ${hr(t[0])} sampai ${hr(t.at(-1))}.</strong> Masuk ${rp(m.isi.reduce((a, b) => a + b.masuk, 0))}, keluar ${rp(m.isi.reduce((a, b) => a + b.keluar, 0))}.</p><p class="tag ${!c.bisa || c.salah || m.buang.length ? 'warn' : 'ok'}" style="white-space:normal">${!c.bisa ? 'Tidak ada saldo di file ini, jadi kelengkapannya tidak bisa diperiksa.' : c.salah ? `${c.salah} baris saldonya tidak nyambung. Periksa kolom atau file yang terpotong.` : 'Saldo nyambung dari baris pertama sampai terakhir.'}${m.buang.length ? ` ${m.buang.length} baris tanpa tanggal dilewati.` : ''}</p>` : '<p class="salah">Belum ada baris yang terbaca. Periksa pilihan kolom.</p>';
    });
  if (!ok) return f.name + ': dilewati';
  if (ok.payout) { const r = await api('upload', { jenis: 'payout', sumber: 'Payout OTA', bulan, namaFile: f.name, baris: ok.isi }); return `${f.name}: ${r.baru} dari ${ok.isi.length} booking mendapat jumlah payout.`; }
  const semua = Baca.beriId(ok.isi, ok.rek), kirim = semua.filter(b => !(b.keluar && Baca.GAJI.test(b.ket))), t = semua.map(b => b.tgl).sort(); if (!kirim.length) return f.name + ': tidak ada baris selain gaji';
  const r = await api('upload', { jenis: 'mutasi', sumber: ok.rek, bulan, namaFile: f.name, dari: t[0], sampai: t.at(-1), baris: kirim, catatan: semua.length - kirim.length ? semua.length - kirim.length + ' baris gaji tidak disimpan' : '' });
  return `${f.name}: ${r.baru} baris masuk ke ${ok.rek}${r.sudahAda ? `, ${r.sudahAda} sudah pernah masuk` : ''}${semua.length - kirim.length ? `, ${semua.length - kirim.length} baris gaji tidak disimpan` : ''}.`;
}

/* ---------- Bagikan dan unduh ---------- */
const zoom = () => { const p = document.querySelector('.pages'); if (p) p.style.setProperty('--z', Math.min(1, (p.clientWidth - (innerWidth <= 820 ? 24 : 56)) / 794)); }; addEventListener('resize', zoom);
const WA = $('wa'), namaPdf = () => `FS ${st.unit} ${NB()}.pdf`, simpanBlob = (b, n) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = n; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 6e4); };
const pesan = u => `Halo Bapak/Ibu, berikut laporan bulan ${NB()} untuk Villa ${u}.\n\nHasil bersih bulan ini ${rp(calc(u).net)}.\n\nKalau ada yang ingin ditanyakan, silakan balas pesan ini 🙂`;
let waRun = 0, waFile = null;
async function bukaWA() {
  const u = st.unit, me = ++waRun; waFile = null; WA.innerHTML = `<form method="dialog"><h2 style="font-size:22px">Bagikan laporan ${esc(u)}</h2><div class="g"><div><label>Pesan untuk owner<textarea id="wamsg">${esc(pesan(u))}</textarea></label><button type="button" id="wasalin">Salin pesan</button></div><div>
<div class="way"><strong>File PDF langsung</strong><p id="waket">Menu Bagikan di laptop akan terbuka. Pilih WhatsApp, lalu chat owner. PDF tidak perlu disimpan.</p><button type="button" class="pri" id="wafile" disabled>Menyiapkan PDF</button></div>
<div class="way"><strong>Lewat WhatsApp Web</strong><p>PDF terunduh dan WhatsApp terbuka dengan pesan siap kirim. Pilih chat owner, lalu lampirkan PDF-nya.</p><button type="button" id="waweb" disabled>Unduh PDF dan buka WhatsApp</button></div></div></div>
<div class="act"><button type="button" id="wabatal">Tutup</button><button type="button" id="watandai">Tandai sudah terkirim</button></div></form>`; WA.showModal();
  try {
    const blob = await laporanPDF(document.querySelector('.pages'), (i, n) => { if (me == waRun) $('wafile').textContent = `Menyiapkan halaman ${i} dari ${n}`; }); if (me != waRun) return;
    waFile = new File([blob], namaPdf(), { type: 'application/pdf' }); let ok = false; try { ok = !!navigator.canShare?.({ files: [waFile] }); } catch { } $('wafile').textContent = 'Bagikan PDF'; $('waweb').disabled = false; ok ? $('wafile').disabled = false : tanpaShare();
  } catch { if (me == waRun) { $('wafile').textContent = 'Bagikan PDF'; $('waket').textContent = 'PDF gagal disiapkan. Tutup lalu buka lagi.'; } }
}
const tanpaShare = () => { $('wafile').disabled = true; $('wafile').classList.remove('pri'); $('waweb').classList.add('pri'); $('waket').textContent = 'Browser ini tidak bisa berbagi file langsung. Pakai pilihan di bawah.'; };
WA.addEventListener('close', () => waRun++);
async function unduh(b) { const t = b.textContent; b.disabled = true; try { simpanBlob(await laporanPDF(document.querySelector('.pages'), (i, n) => b.textContent = `Menyusun halaman ${i} dari ${n}`), namaPdf()); toast('PDF terunduh.'); } catch { toast('PDF belum tersimpan. Coba klik sekali lagi.'); } b.disabled = false; b.textContent = t; }

/* ---------- Masuk dan navigasi ---------- */
function pintu(salah = '') {
  $('app').hidden = true; const p = $('pintu'); p.hidden = false; const ada = !!window.HUB_URL;
  p.innerHTML = `<form class="card"><h1>DNA Accounting Hub</h1><p class="dim">${ada ? 'Khusus tim akunting DNA Villa Management.' : 'Webapp sudah siap, tinggal disambungkan ke master data.'}</p>${ada ? `<label>Nama Anda<input id="lnama" autocomplete="name" required maxlength="40" value="${esc(localStorage.getItem('hub_nama') || '')}"></label><label>Kode akses<input id="lkode" type="password" autocomplete="current-password" required></label>` : ''}${salah ? `<div class="salah" role="alert">${esc(salah)}</div>` : ''}${ada ? '<button class="pri">Masuk</button>' : ''}</form>`;
  p.firstChild.onsubmit = async e => { e.preventDefault(); const b = p.querySelector('button'), nama = $('lnama').value.trim(), kode = $('lkode').value; b.disabled = true; b.textContent = 'Memeriksa'; try { const r = await api('masuk', { nama, kode }); sesi = { token: r.token, nama: r.nama }; sessionStorage.setItem('hub_sesi', JSON.stringify(sesi)); localStorage.setItem('hub_nama', nama); await mulai(); } catch (x) { pintu(x.message); } };
}
async function mulai() {
  try { await muat(); } catch (e) { if (!e.keluar) pintu(e.message); return; }
  $('pintu').hidden = true; $('app').hidden = false; $('siapa').textContent = sesi.nama + '.';
  const B = D.daftarBulan || Array.from({ length: 14 }, (_, i) => H.tambahBulan('Nov 2026', i)); if (!B.includes(bulan)) { bulan = B[0]; return mulai(); }
  $('bulan').innerHTML = B.map(b => `<option value="${esc(b)}" ${b == bulan ? 'selected' : ''}>${H.namaBulan(b)}</option>`).join(''); route();
}
function draw() {
  $('main').innerHTML = V[page](); for (const k in V) { const a = $('n-' + k); if (a) k == (page == 'laporan' || page == 'foto' ? 'fs' : page) ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); }
  const n = jumlahCek(); $('n-cek').innerHTML = 'Perlu dicek' + (n ? `<b>${n}</b>` : ''); zoom();
}
async function route() { if (!D) return; const h = location.hash.slice(1); page = V[h] ? h : 'upload'; st.batas = 25; st.pilih.clear(); if (page == 'laporan' || page == 'foto') { try { for (const k of page == 'foto' ? Object.keys(D.foto) : [kunciFoto(st.unit || D.unit[0][0])]) await ambilFoto(k); } catch (e) { if (e.keluar) return; } } draw(); scrollTo(0, 0); }
const isiForm = tr => Object.fromEntries([...tr.querySelectorAll('[data-k]')].map(i => [i.dataset.k, i.tagName == 'SELECT' ? i.value : i.value.trim() === '' ? '' : Baca.angka(i.value)?.n ?? NaN]));
document.addEventListener('click', e => {
  const b = e.target.closest('button'); if (!b || b.closest('#dlg,#pintu') || b.disabled) return; const d = b.dataset, c = i => D.cekB[+i];
  if (d.go) location.hash = d.go; else if (d.file !== undefined) pilihFile(d.file); else if (d.hapus) { ubah('batalUpload', { id: d.hapus }, 'Upload dibatalkan.'); }
  else if (d.cek) { st.cek = d.cek; st.batas = 25; st.pilih.clear(); draw(); } else if (b.id == 'lagi') { st.batas += 25; draw(); }
  else if (d.ya) tulis([pasangan(c(d.ya).reservasi, c(d.ya).mutasi)]); else if (d.pilihb) { const x = c(d.pilihb), u = x.mutasi.reduce((t, m) => t + m.masuk, 0), h = x.reservasi.reduce((t, r) => t + Cocok.harap(r), 0); dialogPilih([x.reservasi.find(r => r.id == x.id)], u < h * .95 ? x.mutasi : []); }
  else if (d.tunda) { const x = c(d.tunda), n = H.tambahBulan(bulan, 1); ubah('reservasi', { id: x.id, status: 'Ditunda', catatan: n }, 'Ditunda ke FS ' + H.namaBulan(n) + '.'); }
  else if (d.buang) ubah('reservasi', { id: c(d.buang).id, status: 'Tidak masuk' }, 'Booking tidak dimasukkan ke FS.');
  else if (d.lepas) { const r = D.res.find(r => r.id == d.lepas); r.status == 'Masuk' ? ubah('batalCocok', { id: d.lepas }, h => h.jumlah > 1 ? `${h.jumlah} booking dari transfer yang sama dikeluarkan dari master.` : 'Booking dikeluarkan dari master.') : ubah('reservasi', { id: d.lepas, status: '' }, 'Dibuka lagi.'); }
  else if (d.untuk) dialogPilih([], [D.mut.find(m => m.id == d.untuk)]); else if (d.biaya) dialogBiaya(D.mut.find(m => m.id == d.biaya));
  else if (d.ms) { if (!st.pilih.size) return toast('Centang barisnya dulu.'); const id = [...st.pilih]; st.pilih.clear(); ubah('mutasi', { id, status: d.ms }, `${id.length} baris ditandai ${d.ms.toLowerCase().replace('cv', 'CV')}.`); }
  else if (d.mu) ubah('mutasi', { id: [d.mu], status: '' }, 'Dibuka lagi.');
  else if (d.nota) { const [a, k] = d.nota.split(':'); ubah('nota', { aksi: a, kode: k }, a == 'setujui' ? 'Nota masuk ke petty cash.' : 'Persetujuan nota dibatalkan.'); }
  else if (d.notak) { const g = $('dlg'); g.onchange = g.oninput = null; g.innerHTML = `<h2>Kembalikan ke manager</h2><label>Alasan<input id="als" maxlength="200" placeholder="Misalnya: foto nota buram"></label><div class="akt"><button type="button" id="tutup">Batal</button><button type="button" class="pri" id="simpan">Kembalikan</button></div>`; g.onclick = x => { if (x.target.id == 'tutup') g.close(); if (x.target.id == 'simpan') $('als').value.trim() ? ubah('nota', { aksi: 'kembalikan', kode: d.notak, alasan: $('als').value }, 'Nota dikembalikan ke manager.') : toast('Tulis alasannya.'); }; g.showModal(); }
  else if (b.id == 'semuabebas' || b.id == 'semuapakai') { document.querySelectorAll('#tin select').forEach(s => { if (!s.value) s.value = b.id == 'semuabebas' ? 'Bebaskan' : 'Pakai'; }); toast('Belum tersimpan. Periksa lalu klik Simpan fee dan pajak.'); }
  else if (b.id == 'sinput') { const l = [...document.querySelectorAll('#tin tr[data-un]')].map(t => ({ unit: t.dataset.un, ...isiForm(t) })); if (l.some(x => Object.values(x).some(Number.isNaN))) return toast('Ada angka yang belum benar.'); if (l.some(x => !x.minimum && (x.abt !== '' || x.dispenda !== '' || x.setoran !== ''))) return toast('Pilih minimum fee untuk unit yang diisi.'); const k = l.filter(x => x.minimum); if (!k.length) return toast('Belum ada yang diisi.'); ubah('input', { bulan, baris: k }, `Tersimpan untuk ${k.length} unit.`); }
  else if (b.id == 'sbersama') { const l = [...document.querySelectorAll('#tbs tr[data-komp]')].map(t => ({ kompleks: t.dataset.komp, ...isiForm(t) })); if (l.some(x => Object.values(x).some(Number.isNaN))) return toast('Ada angka yang belum benar.'); const k = l.filter(x => ['gaji', 'bpjsTk', 'bpjsKes', 'keamanan'].some(n => x[n] !== '')); if (!k.length) return toast('Belum ada yang diisi.'); ubah('bersama', { bulan, baris: k }, `Tersimpan untuk ${k.length} kompleks.`); }
  else if (d.tab) { st.tab = d.tab; st.q = ''; draw(); } else if (d.unit) { st.unit = d.unit; draw(); document.querySelector(`[data-unit="${CSS.escape(d.unit)}"]`).focus({ preventScroll: true }); if (innerWidth <= 820) document.querySelector('.sheet').scrollIntoView(); }
  else if (b.id == 'appr') ubah('fs', { langkah: 'setujui', bulan, unit: [{ unit: st.unit, net: calc(st.unit).net }] }, 'FS disetujui.');
  else if (b.id == 'batalfs') ubah('fs', { langkah: 'batal', bulan, unit: [{ unit: st.unit }] }, 'Persetujuan dibatalkan.');
  else if (b.id == 'okall') { const u = D.unit.map(u => u[0]).filter(x => !why(x).length && !app(x)); ubah('fs', { langkah: 'setujui', bulan, unit: u.map(x => ({ unit: x, net: calc(x).net })) }, u.length + ' FS disetujui.'); }
  else if (b.id == 'lap') location.hash = 'laporan'; else if (b.id == 'pdf') unduh(b); else if (b.id == 'kirim') bukaWA(); else if (b.id == 'wabatal') WA.close();
  else if (b.id == 'wafile') navigator.share({ files: [waFile], text: $('wamsg').value }).catch(x => { if (x.name != 'AbortError') tanpaShare(); });
  else if (b.id == 'waweb') { open('https://wa.me/?text=' + encodeURIComponent($('wamsg').value), '_blank', 'noopener'); simpanBlob(waFile, namaPdf()); }
  else if (b.id == 'wasalin') { navigator.clipboard?.writeText($('wamsg').value).then(() => b.textContent = 'Pesan tersalin', () => { $('wamsg').select(); document.execCommand('copy'); }); }
  else if (b.id == 'watandai') { WA.close(); ubah('fs', { langkah: 'terkirim', bulan, unit: [{ unit: st.unit }] }, st.unit + ' ditandai sudah terkirim.'); }
  else if (d.foto) gantiFoto(d.foto); else if (b.id == 'segarkan') muat().then(() => { draw(); toast('Data terbaru sudah dimuat.'); }, x => x.keluar || toast(x.message));
  else if (b.id == 'keluar') { api('keluar').catch(() => { }); sesi = null; D = null; sessionStorage.removeItem('hub_sesi'); $('main').innerHTML = ''; pintu(); }
});
document.addEventListener('input', e => { if (e.target.id == 'cm') document.querySelectorAll('tr[data-t]').forEach(t => t.hidden = !t.dataset.t.includes(e.target.value.toLowerCase())); if (e.target.id == 'q' || e.target.id == 'fu') { e.target.id == 'q' ? st.q = e.target.value : st.fu = e.target.value; $('tb').innerHTML = tbl(); } });
document.addEventListener('change', e => { const t = e.target; if (t.id == 'bulan') { const l = bulan; bulan = t.value; st.pilih.clear(); st.cek = ''; muat().then(() => { localStorage.setItem('hub_bulan', bulan); draw(); }, x => { bulan = l; t.value = l; if (!x.keluar) toast(x.message); }); }
  if (t.dataset.m) { t.checked ? st.pilih.add(t.dataset.m) : st.pilih.delete(t.dataset.m); $('npilih').textContent = st.pilih.size + ' dipilih'; } if (t.id == 'semua') { document.querySelectorAll('tr:not([hidden]) [data-m]').forEach(x => { x.checked = t.checked; t.checked ? st.pilih.add(x.dataset.m) : st.pilih.delete(x.dataset.m); }); $('npilih').textContent = st.pilih.size + ' dipilih'; } });
document.addEventListener('dragover', e => { e.preventDefault(); $('drop')?.classList.add('over'); });
document.addEventListener('dragleave', () => $('drop')?.classList.remove('over'));
document.addEventListener('drop', e => { e.preventDefault(); $('drop')?.classList.remove('over'); if (D && !$('dlg').open) proses([...e.dataTransfer.files]); });
addEventListener('hashchange', route);
sesi && window.HUB_URL ? mulai() : pintu();
}
