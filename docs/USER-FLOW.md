# USER FLOW
## POS & Manajemen Minimarket

## 1. Login dan Pemilihan Role
1. Pengguna membuka halaman login.
2. Mengisi email/username dan password (tersedia tombol toggle lihat/sembunyikan password).
3. Sistem memvalidasi kredensial (pada frontend awal gunakan simulasi, dilengkapi 4 tombol masuk cepat role demo dan dropdown pemilih role di topbar).
4. Pengguna diarahkan ke dashboard sesuai role.
5. Pengguna dapat logout melalui menu profil.

## 2. Owner — Monitoring
1. Owner membuka Dashboard.
2. Melihat omzet, transaksi, estimasi laba kotor, dan stok menipis.
3. Memilih rentang tanggal untuk memperbarui ringkasan.
4. Membuka laporan penjualan atau persediaan.
5. Mengelola pengguna dan pengaturan minimarket bila diperlukan.

## 3. Admin — Pengelolaan Produk
1. Buka Produk.
2. Cari/filter produk atau pilih Tambah Produk.
3. Isi nama, SKU/barcode, kategori, satuan, harga modal, harga jual, stok minimum.
4. Simpan dan lihat detail produk.
5. Edit atau nonaktifkan produk; produk yang telah memiliki transaksi tidak dihapus permanen.

## 4. Kasir — Penjualan
1. Buka POS.
2. Cari produk melalui nama/SKU/barcode atau pilih kategori (di mobile menggunakan rail pill kategori horizontal `CategoryPillRail`).
3. Tambahkan produk ke keranjang (di mobile tersedia tombol lompat cepat ke keranjang saat ada item).
4. Ubah kuantitas atau hapus item.
5. Masukkan diskon bila memiliki izin.
6. Periksa subtotal dan total.
7. Pilih metode pembayaran: tunai, QRIS, debit, atau transfer.
8. Untuk tunai, masukkan nominal diterima dan lihat kembalian.
9. Konfirmasi pembayaran.
10. Sistem menampilkan transaksi berhasil dan struk.
11. Kasir dapat mencetak struk atau memulai transaksi baru.

**Alternatif:** stok tidak cukup → tampilkan pesan dan cegah penyelesaian; pembayaran kurang → minta nominal yang cukup; transaksi gagal → pertahankan keranjang agar dapat dicoba kembali.

## 5. Admin/Staff — Pembelian dan Penerimaan
1. Buka Pembelian lalu Buat Pembelian.
2. Pilih supplier.
3. Tambahkan produk, kuantitas, dan harga beli.
4. Simpan sebagai Draft atau tandai diterima sesuai alur.
5. Saat barang datang, masukkan kuantitas diterima.
6. Konfirmasi penerimaan.
7. Stok bertambah dan pergerakan stok tercatat.
8. Status pembelian menjadi Diterima Sebagian atau Selesai.

## 6. Admin/Staff — Penyesuaian Stok
1. Buka Stok.
2. Cari produk dan periksa stok sistem.
3. Pilih Penyesuaian Stok.
4. Masukkan jumlah perubahan dan alasan.
5. Tinjau dampak stok.
6. Konfirmasi.
7. Sistem mencatat nilai sebelum/sesudah, alasan, pengguna, dan waktu.

## 7. Admin — Supplier
1. Buka Supplier.
2. Tambah/edit nama, kontak, telepon, alamat, dan catatan.
3. Simpan.
4. Lihat riwayat pembelian supplier.

## 8. Owner/Admin — Transaksi dan Refund
1. Buka Transaksi.
2. Cari transaksi dengan nomor, tanggal, atau kasir.
3. Buka detail dan periksa item serta pembayaran.
4. Jika diizinkan, mulai pembatalan/refund dengan alasan.
5. Konfirmasi tindakan.
6. Catat transaksi pembalik/retur dan pergerakan stok sesuai kebijakan.
7. Transaksi asli tetap tersimpan untuk audit.

## 9. State UI yang Wajib
- Loading saat data sedang dimuat.
- Empty state ketika belum ada data.
- Error state dengan tindakan coba lagi.
- Success feedback setelah simpan/konfirmasi.
- Confirmation dialog untuk hapus/nonaktifkan, refund, dan penyesuaian stok.
- Form validation untuk field wajib, angka negatif, duplikasi SKU/barcode, dan kuantitas.
