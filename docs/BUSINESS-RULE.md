# BUSINESS RULES
## POS & Manajemen Minimarket

## 1. Produk
- SKU wajib diisi dan unik.
- Barcode opsional, tetapi jika diisi harus unik.
- Harga modal dan harga jual tidak boleh negatif.
- Harga jual yang lebih rendah dari harga modal boleh disimpan hanya dengan peringatan/izin sesuai kebijakan owner.
- Produk yang pernah digunakan dalam transaksi tidak dihapus permanen; ubah menjadi nonaktif.

## 2. Penjualan
- Transaksi hanya dapat diselesaikan jika keranjang berisi minimal satu item.
- Kuantitas setiap item harus bilangan positif.
- Stok harus cukup saat transaksi dikonfirmasi.
- Harga dan total dihitung ulang oleh backend pada fase API.
- Diskon hanya dapat diberikan oleh role yang memiliki izin; batas diskon dapat diatur owner.
- Total = subtotal - diskon item - diskon transaksi (dengan aturan urutan perhitungan yang konsisten).
- Pembayaran tunai harus >= total; kembalian = pembayaran - total.
- Pembayaran non-tunai harus memenuhi total sesuai kebijakan metode pembayaran.
- Transaksi selesai menghasilkan nomor invoice unik dan tidak boleh dihapus permanen.

## 3. Pembayaran
Metode awal: cash, QRIS, debit, transfer. Untuk pembayaran non-tunai, simpan referensi jika tersedia. MVP tidak memproses pembayaran melalui payment gateway.

## 4. Stok
- Stok bertambah melalui penerimaan pembelian atau penyesuaian positif yang berizin.
- Stok berkurang melalui penjualan atau penyesuaian negatif yang berizin.
- Setiap perubahan stok harus memiliki stock movement.
- Penyesuaian wajib menyertakan alasan.
- Stok tidak boleh negatif.
- Peringatan stok menipis aktif saat stok <= minimum_stock.
- Perubahan master produk tidak boleh mengubah histori transaksi.

## 5. Pembelian
- Pembelian harus memiliki supplier dan minimal satu item.
- Draft belum memengaruhi stok.
- Stok bertambah hanya ketika barang diterima/dikonfirmasi.
- Penerimaan parsial mencatat kuantitas diterima dan sisa yang belum diterima.
- Pembelian selesai jika seluruh kuantitas yang dipesan telah diterima atau diselesaikan melalui prosedur yang disetujui.
- Pembelian dibatalkan tidak boleh menghapus histori penerimaan yang sudah terjadi.

## 6. Refund dan Pembatalan
- Hanya role berizin yang dapat melakukan refund/pembatalan.
- Alasan wajib dicatat.
- Transaksi asli dipertahankan; buat catatan refund/pembalik.
- Pengembalian barang ke stok hanya dilakukan jika barang secara fisik layak dijual kembali dan dikonfirmasi petugas.
- Kebijakan refund parsial perlu dikunci sebelum implementasi backend.

## 7. Role dan Otorisasi
- Owner: seluruh izin.
- Admin: operasional; pengaturan sensitif mengikuti konfigurasi.
- Kasir: transaksi penjualan dan akses transaksi terbatas.
- Staff: fungsi persediaan/penerimaan yang diberikan.
- Backend harus memeriksa izin pada setiap aksi sensitif; kontrol UI bukan pengganti keamanan.

## 8. Laporan
- Omzet dihitung dari transaksi selesai dikurangi refund yang valid.
- Transaksi draft/gagal/batal tidak masuk omzet.
- Estimasi laba kotor = nilai penjualan bersih - harga modal snapshot item; bukan laba bersih akuntansi.
- Produk terlaris dihitung dari kuantitas item pada transaksi selesai dikurangi retur.
- Laporan persediaan memakai stok terkini dan nilai biaya sesuai kebijakan costing yang ditetapkan.

## 9. Audit
Catat pengguna, waktu, aksi, entitas, nilai penting sebelum/sesudah untuk refund, penyesuaian stok, penerimaan, perubahan harga, dan perubahan role. Hindari menyimpan data rahasia dalam log.
