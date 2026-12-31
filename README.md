# DNA Accounting Hub

Webapp akunting DNA Villa Management: upload rekening koran dan GuestPro, pencocokan booking, FS owner, dan laporan PDF.

Repo dan situs ini **hanya berisi kode**. Data keuangan, data tamu, dan kode akses tidak pernah disimpan di sini. Semua data berada di sheet master milik DNA dan dibaca lewat skrip penghubung (Google Apps Script) yang memeriksa kode akses di server.

- `config.js`: alamat skrip penghubung
- `js/baca.js`: pembaca file GuestPro, bank, dan payout
- `js/cocok.js`: pencocokan reservasi dengan uang masuk
- `js/hitung.js`: hitungan FS, sama dengan sheet Rekap
- `js/laporan.js`: laporan PDF
- `js/app.js`: halaman

Pustaka pihak ketiga: SheetJS (Apache 2.0), jsPDF (MIT), html2canvas (MIT).
