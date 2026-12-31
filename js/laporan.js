// Laporan FS owner, A4. laporan(d) menerima hasil Hitung.fs satu unit dan mengembalikan halaman sebagai HTML.
{
const rp=n=>(n<0?'−':'')+'Rp '+Math.abs(Math.round(n)).toLocaleString('id-ID'),nm=n=>Math.round(n).toLocaleString('id-ID');
// Huruf kapital di awal setiap kata untuk judul, label dan isi tabel. Kata sambung dan satuan tetap kecil. Kalimat utuh ditandai kal() agar tidak ikut diubah.
const KECIL=new Set('dan di ke dari untuk yang pada per sampai dengan atau kg'.split(' ')),kal=t=>'\u0001'+t;
const kapital=t=>t.replace(/(^|[\s(\/-])([a-z]+)/g,(m,a,k,i)=>KECIL.has(k)&&t.slice(0,i).trim()?m:a+k[0].toUpperCase()+k.slice(1));
const rapi=h=>h.replace(/>([^<>]+)(?=<|$)/g,(m,t)=>'>'+(t.includes('\u0001')?t.replace(/\u0001/g,''):kapital(t)));

const esc=t=>String(t??'').replace(/[&<>"\u0001]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\u0001':''}[c]));
window.sampul=d=>{const {villa,bulan,per,foto,hal}=d;
return rapi(`<img class="lg" src="img/logo.png" alt="DNA Villa Management"><img class="ph" src="${foto}" alt="Foto Villa ${esc(villa)}"><div class="tx"><h2>Laporan Bulanan<br>Villa ${esc(villa).replace(/\S*\d\S*/g,'<span class="ang">$&</span>')}</h2><p>${bulan}</p></div>
<div class="in"><div><h3>Tentang laporan</h3><p><span>Villa</span><b>${esc(villa)}</b></p><p><span>Periode</span><b>${per}</b></p><p><span>Penerima</span><b>Pemilik villa</b></p></div><div><h3>Isi laporan</h3><p><span>Ringkasan bulan ini</span><b>2</b></p><p><span>Rincian keuangan</span><b>${hal>3?'3 sampai '+hal:3}</b></p></div></div>`)};

const BL='Jan Feb Mar Apr Mei Jun Jul Agu Sep Okt Nov Des'.split(' '),tg=t=>t?`${+t.slice(8,10)} ${BL[+t.slice(5,7)-1]}`:'';
window.laporan=d=>{
const {villa,bulan,per,foto,c,draf}=d,P=[],pct=(c.rate*100).toLocaleString('id-ID',{maximumFractionDigits:2});
// Menginap lintas bulan: hanya malam di bulan ini yang dihitung.
const mal=(i,o)=>{if(!i||!o)return 0;const A=Hitung.awal(c.bulan),Z=Hitung.geser(Hitung.akhir(c.bulan),1),m=Hitung.malam(i>A?i:A,o<Z?o:Z);return m>0?m:Hitung.malam(i,o)};
const book=c.book.map(b=>({i:b[4],o:b[5],s:b[2],k:/^GP-/.test(b[3])?'':b[3],a:+b[6]||0})).sort((x,y)=>x.i<y.i?-1:1);
const exp=c.petty.map(p=>({d:p[2],t:p[3],c:p[5],id:/^N-/.test(p[8])?p[8]:'',b:p[6],a:+p[4]||0})).sort((x,y)=>x.d<y.d?-1:1).concat(c.lain.map(([t,a])=>({d:'',t,c:'Bulanan',id:'',b:'',a})));
const malam=book.reduce((t,b)=>t+mal(b.i,b.o),0);
const top=t=>`<div class="top"><img src="img/logo.png" alt="DNA Villa Management"><span class="lab">${t}</span></div>`;
const bar=(o,t,k='')=>Object.entries(o).sort((a,b)=>b[1]-a[1]).slice(0,9).map(([a,b])=>`<div class="br ${k}"><div><span>${esc(a)}</span><span>${nm(b)}</span></div><i style="width:${Math.min(100,Math.max(2,b/t*100))}%"></i></div>`).join('')||'<p>Tidak ada</p>';
P.push(top('Ringkasan')+`<h2>ringkasan bulan ini</h2><div class="hero"><div><span class="lab" style="color:#F7F5EF">Hasil Bersih Pemilik</span><div class="big">${rp(c.net)}</div></div><p>${bulan}<br>${book.length} reservasi, ${malam} malam terisi</p></div>
<div class="trio"><div>Pendapatan<div class="big">${rp(c.r)}</div></div><div>Biaya<div class="big">${rp(c.c)}</div></div><div>Management fee${c.mn?', minimum':' '+pct+'%'}<div class="big">${rp(c.fee)}</div></div></div>
<section class="two"><div><h3>Pendapatan per sumber</h3>${bar(c.src,c.r||1)}</div><div><h3>Biaya per kategori</h3>${bar(c.cat,c.c||1,'c')}</div></section>`);
// Rincian dipecah ke beberapa halaman menurut tinggi baris yang sebenarnya.
const T1=['Pendapatan reservasi','<tr><th>Check-in<th>Check-out<th class="num">Malam<th>Sumber<th>Kode booking<th class="num">Uang diterima',book.map(b=>`<tr><td>${tg(b.i)}<td>${tg(b.o)}<td class="num">${mal(b.i,b.o)||''}<td>${esc(b.s)}<td>${kal(esc(b.k))}<td class="num">${nm(b.a)}`).concat(`<tr class="sum"><td colspan="2">Total<td class="num">${malam}<td><td><td class="num">${nm(c.r)}`)];
const T2=['Biaya villa','<tr><th>Tanggal<th>Keterangan<th>Kategori<th>Kode nota<th class="num">Jumlah',exp.map(p=>`<tr><td style="white-space:nowrap">${tg(p.d)}<td>${esc(p.t)}<td>${esc(p.c)}<td>${p.id?kal(esc(p.id)):p.b=='Bank CV'?'Rekening bank':''}<td class="num">${nm(p.a)}`).concat(`<tr class="sum"><td colspan="4">Total<td class="num">${nm(c.c)}`)];
const akhir=`<section style="margin-top:24px"><h3>Hasil akhir</h3><table><tbody><tr><td>Pendapatan<td class="num">${nm(c.r)}<tr><td>Biaya villa<td class="num">−${nm(c.c)}<tr><td>Management fee${c.mn?', minimum':`, ${pct}% dari pendapatan`}<td class="num">−${nm(c.fee)}<tr class="sum"><td style="font-size:16px">Hasil bersih pemilik<td class="num" style="font-size:16px">${rp(c.net)}</table></section>`;
const uk=document.createElement('article');uk.className='pg';uk.style.cssText='position:absolute;left:-9999px;top:0;transform:none;height:auto;overflow:visible';document.body.append(uk);
const tinggi=h=>{uk.innerHTML=rapi(h);return uk.getBoundingClientRect().height},MAKS=1123-64;
const sek=(t,j,r,l)=>`<section style="margin-top:26px"><h3>${t}${l?', lanjutan':''}</h3><table><thead>${j}</thead><tbody>${r.join('')}</tbody></table></section>`;
let isi=top('Rincian')+'<h2>rincian keuangan</h2>';const tutup=()=>{P.push(isi);isi=top('Rincian')};
for(const [t,j,rs] of [T1,T2]){let mulai=0;while(mulai<rs.length){let n=0,lo=1,hi=rs.length-mulai;while(lo<=hi){const m=(lo+hi)>>1;if(tinggi(isi+sek(t,j,rs.slice(mulai,mulai+m),mulai))<=MAKS){n=m;lo=m+1}else hi=m-1}
if(n==rs.length-mulai-1&&n>1)n--;if(n<Math.min(2,rs.length-mulai)){tutup();continue}isi+=sek(t,j,rs.slice(mulai,mulai+n),mulai);mulai+=n;if(mulai<rs.length)tutup()}}
if(tinggi(isi+akhir)>MAKS)tutup();isi+=akhir;P.push(isi);uk.remove();
const n=P.length+1,dr=draf?'<div class="draf">Draf, FS belum disetujui</div>':'';
const html=[`<div class="shell"><article class="pg cover">${dr}${sampul({villa,bulan,per,foto,hal:n})}</article></div>`,...P.map((h,i)=>`<div class="shell"><article class="pg">${dr}${rapi(h)}<div class="foot"><span>Villa ${esc(villa)}, ${bulan}</span><span>Halaman ${i+2} dari ${n}</span></div></article></div>`)];
return{html:html.join(''),n}};

// Menggambar semua halaman ke satu file PDF.
window.laporanPDF=async(root,tick)=>{await document.fonts.ready;const {jsPDF}=window.jspdf,pdf=new jsPDF({unit:'px',format:[794,1123],hotfixes:['px_scaling'],compress:true}),ps=[...root.querySelectorAll('.pg')];
for(const [i,p] of ps.entries()){tick(i+1,ps.length);const cv=await html2canvas(p,{scale:2,logging:false,width:794,height:1123,onclone:(doc,e)=>{e.style.transform='none';e.parentElement.style.cssText='width:794px;height:1123px;overflow:visible;box-shadow:none'}});if(i)pdf.addPage([794,1123]);pdf.addImage(cv.toDataURL('image/jpeg',.9),'JPEG',0,0,794,1123)}
return pdf.output('blob')};
}
