# IMPLEMENTATION PLAN
## POS & Manajemen Minimarket

## Prinsip Eksekusi
Frontend dikerjakan dan divalidasi lebih dahulu. Tidak ada pekerjaan database/backend sebelum pengguna menyetujui UI secara eksplisit. Agent wajib berhenti pada setiap approval gate.

## Phase 0 — SOT Review & Frontend Setup *(Selesai)*
- Baca `AGENTS.md` dan seluruh dokumen dalam `docs/`.
- Konfirmasi asumsi yang berdampak besar; jangan memperluas scope.
- Setup Next.js + TypeScript + Tailwind CSS.
- Buat struktur layout, routing, design tokens, komponen dasar, dan mock data.
- Tidak membuat backend, database, migration, atau API.

**Output:** aplikasi Next.js dapat dijalankan dengan shell/layout dasar.

## Phase 1 — Frontend MVP *(Selesai)*
Urutan implementasi:
1. Login mock (dengan toggle lihat password) dan role switch untuk preview.
2. App shell persisten (`PersistentShell`): sidebar sticky steady, topbar dengan toggle Light/Dark Mode, dan Native Mobile Bottom Tab Bar + drawer.
3. Dashboard owner/admin (KPI, grafik 7 hari responsif, stok menipis, transaksi terbaru).
4. POS kasir: katalog, pencarian/barcode, `CategoryPillRail`, cart, diskon mock, pembayaran, kembalian, receipt preview.
5. Produk dan kategori (pagination + dual-view card di mobile).
6. Persediaan, stock movement, dan penyesuaian mock.
7. Supplier dan pembelian/penerimaan mock.
8. Daftar/detail transaksi dan refund mock.
9. Laporan.
10. Pengguna dan pengaturan.
11. Skeleton loading, Optimistic UI, empty/error/success states, dan mobile responsive autoscale.

Gunakan mock data lokal dan service abstraction. Semua aksi hanya simulasi di browser; tampilkan feedback yang realistis tanpa mengklaim transaksi persisten.

**Output:** frontend MVP lengkap, navigasi role-aware, seluruh alur utama dapat didemokan.

## Gate A — Validasi Frontend *(Selesai)*
- Build, typecheck, dan verifikasi UI telah selesai.
- Akun/role demo dan alur MVP siap digunakan.
- Lanjut ke Phase 2 & 3 pada project terpisah `MinimartPOS-API`.

## Phase 2 — Database *(Dikerjakan di `MinimartPOS-API`)*
- Finalisasi keputusan tertunda pada DATABASE-SPEC.
- Buat schema/migration MySQL dan seed dummy data.
- Review constraint, relasi, index, dan transaksi atomik.
- Jalankan uji integritas database.
**Gate B:** minta persetujuan schema sebelum backend.

## Phase 3 — Backend REST API *(Dikerjakan di `MinimartPOS-API` setelah Gate B disetujui)*
- Buat project backend terpisah Node.js + Express.js + TypeScript.
- Implementasi auth, role/permission, validasi, service, repository, dan endpoint sesuai API-SPEC.
- Implementasi transaksi penjualan/penerimaan stok secara atomik.
- Tambahkan audit log dan test API.

## Phase 4 — Integrasi dan QA
- Ganti mock service frontend dengan HTTP client.
- Uji alur role, POS, pembayaran, stok, pembelian, refund, dan laporan.
- Uji error handling, keamanan akses, dan responsive.
- Dokumentasikan cara setup dan deployment.

## Definition of Done — Frontend
- Semua halaman MVP tersedia.
- Alur utama dapat disimulasikan tanpa backend.
- Responsive desktop/tablet dan layout kasir.
- Komponen konsisten dan tidak ada placeholder rusak.
- Loading, empty, error, success, dan confirmation states tersedia.
- Build dan typecheck berhasil.
- Tidak ada koneksi database/API nyata.
- Pengguna telah menerima preview untuk validasi.
