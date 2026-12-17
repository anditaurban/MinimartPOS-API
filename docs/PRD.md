# Product Requirements Document (PRD)
## POS & Manajemen Minimarket

**Status:** Gate A Selesai (Frontend MVP Disetujui) — Siap Phase 2 & 3 di `MinimartPOS-API`  
**Versi:** 1.1  
**Bahasa aplikasi:** Indonesia  
**Mata uang:** Rupiah (IDR)

## 1. Ringkasan Produk
Aplikasi web POS Minimarket membantu pemilik dan tim operasional mengelola penjualan, produk, persediaan, pembelian, pengguna, dan laporan dalam satu aplikasi. Produk dibangun bertahap dengan pendekatan frontend-first. Tahap awal hanya menghasilkan antarmuka Next.js menggunakan mock data; database dan backend tidak boleh dibuat sebelum UI disetujui pengguna.

## 2. Tujuan
- Mempercepat transaksi kasir dan mengurangi kesalahan pencatatan.
- Menyediakan informasi stok yang konsisten.
- Memudahkan pencatatan pembelian dan penerimaan barang.
- Memberikan laporan operasional yang mudah dipahami owner.
- Memisahkan frontend dan backend agar dapat dikembangkan serta diuji secara independen.

## 3. Pengguna dan Hak Akses
| Role | Kapabilitas |
|---|---|
| Owner | Akses seluruh modul, laporan, pengaturan, dan manajemen pengguna |
| Admin | Operasional produk, stok, pembelian, supplier, transaksi, dan laporan |
| Kasir | POS, transaksi miliknya, pencarian produk, dan cetak struk |
| Staff | Melihat produk/stok, mencatat penerimaan atau penyesuaian stok sesuai izin |

Akses bersifat role-based. UI boleh menampilkan variasi menu berdasarkan role mock; enforcement keamanan sesungguhnya wajib dilakukan backend pada fase API.

## 4. Ruang Lingkup MVP
### 4.1 Dashboard
- Ringkasan omzet hari ini, jumlah transaksi, estimasi laba kotor, dan produk menipis.
- Grafik penjualan sederhana berdasarkan periode.
- Daftar transaksi terbaru dan notifikasi stok minimum.

### 4.2 POS / Kasir
- Pencarian produk berdasarkan nama, SKU, atau barcode.
- Kategori produk dan daftar produk.
- Keranjang: tambah/kurangi kuantitas, hapus item, dan subtotal.
- Diskon transaksi/item dengan batasan izin.
- Pembayaran tunai, QRIS, debit, dan transfer.
- Hitung kembalian untuk pembayaran tunai.
- Simpan transaksi selesai, tampilkan ringkasan, dan tampilan struk siap cetak.
- Validasi stok dan kuantitas pada UI mock; validasi final dilakukan backend.

### 4.3 Produk & Kategori
- CRUD produk dan kategori.
- SKU/barcode unik, nama, satuan, harga modal, harga jual, stok, stok minimum, status aktif.
- Dukungan gambar produk opsional.
- Penanda produk aktif/nonaktif dan stok menipis.

### 4.4 Persediaan
- Riwayat pergerakan stok.
- Stok masuk dari penerimaan pembelian.
- Penyesuaian stok dengan alasan (rusak, hilang, koreksi, kedaluwarsa, lainnya).
- Peringatan stok minimum.
- Tidak mengizinkan stok negatif pada aturan bisnis normal.

### 4.5 Pembelian & Supplier
- CRUD supplier.
- Pembuatan catatan pembelian/pesanan sederhana.
- Penerimaan barang memperbarui stok.
- Status pembelian: Draft, Diterima Sebagian, Selesai, Dibatalkan.
- Harga beli dan kuantitas dicatat untuk estimasi nilai persediaan.

### 4.6 Transaksi
- Daftar transaksi, detail, filter tanggal/status/kasir/metode bayar.
- Pembatalan/refund melalui alur terotorisasi; transaksi selesai tidak dihapus permanen.
- Cetak ulang struk sesuai izin.

### 4.7 Laporan
- Penjualan berdasarkan periode.
- Ringkasan metode pembayaran.
- Produk terlaris.
- Estimasi laba kotor berdasarkan harga modal yang tercatat.
- Ringkasan stok dan stok minimum.
- Ekspor CSV dapat dipertimbangkan setelah MVP; bukan prasyarat frontend awal.

### 4.8 Pengguna & Pengaturan
- Manajemen akun dan role.
- Profil minimarket, informasi struk, preferensi tampilan.
- Pengaturan metode pembayaran dan batas diskon dasar.

## 5. Di Luar Ruang Lingkup MVP
- Multi-cabang dan konsolidasi antar-outlet.
- Akuntansi penuh, pajak kompleks, payroll, loyalty/point, e-commerce, aplikasi mobile native.
- Integrasi payment gateway atau perangkat kasir khusus.
- Sinkronisasi offline multi-terminal.
Fitur tersebut hanya dipertimbangkan jika kebutuhan bisnis telah tervalidasi.

## 6. Navigasi Utama
Dashboard; POS; Transaksi; Produk; Kategori; Stok; Pembelian; Supplier; Laporan; Pengguna; Pengaturan. Menu ditampilkan sesuai role.

## 7. Kebutuhan Non-Fungsional
- Responsive untuk desktop, tablet, dan layar mobile/kasir (autoscale dual-view & Bottom Tab Bar pada mobile).
- Mendukung tema **Light Mode** dan **Dark Mode**.
- Alur POS mengutamakan kecepatan, keterbacaan, dan sedikit interaksi (termasuk Optimistic UI & skeleton loading).
- Form memiliki validasi, empty state, loading state, error state, dan konfirmasi aksi destruktif.
- Tabel data dilengkapi pencarian, filter, dan pagination.
- Format angka konsisten: `Rp` dan pemisah ribuan Indonesia.
- Aksesibilitas dasar: label form, fokus keyboard, kontras memadai.
- Keamanan autentikasi, otorisasi, audit, dan validasi server menjadi tanggung jawab backend.
- Data transaksi harus dapat ditelusuri dan tidak dihapus permanen.

## 8. Kriteria Penerimaan MVP
- Setiap role melihat navigasi dan halaman sesuai matriks akses.
- Kasir dapat menyelesaikan alur simulasi transaksi dari pencarian produk hingga struk.
- Admin dapat mengelola produk, kategori, supplier, pembelian, dan stok pada prototipe.
- Owner dapat membaca ringkasan dashboard dan laporan.
- Semua halaman memiliki state utama (normal, kosong, loading, error).
- Tidak ada koneksi database/API nyata pada fase frontend.
- UI disetujui pengguna sebelum pekerjaan database dimulai.

## 9. Tahapan dan Gerbang Persetujuan
1. **Phase 0 — SOT & setup:** baca seluruh dokumen, konfirmasi asumsi bila diperlukan.
2. **Phase 1 — Frontend only:** Next.js + mock data; implementasi seluruh layar MVP. *(Selesai di repo `MinimartPOS`)*
3. **Gate A — Validasi UI:** hentikan pekerjaan setelah frontend siap ditinjau. Tunggu persetujuan/perubahan pengguna. *(Selesai)*
4. **Phase 2 — Database:** setelah persetujuan UI, finalisasi schema MySQL dan dummy data. *(Dikerjakan di repo/folder terpisah `MinimartPOS-API`)*
5. **Gate B — Validasi database:** tunggu persetujuan schema.
6. **Phase 3 — Backend API:** Node.js + Express.js, integrasi autentikasi, validasi, dan API. *(Dikerjakan di `MinimartPOS-API`)*
7. **Phase 4 — Integrasi & QA:** hubungkan frontend ke API, uji alur end-to-end.

## 10. Prinsip Produk
Sederhana, operasional, konsisten, minim klik, tidak over-engineering. Jangan menambah modul di luar ruang lingkup tanpa persetujuan.
