# AGENTS.md — POS Minimarket (Backend & Database)

## Peran Agent
Bertindak sebagai database architect, backend engineer, security engineer, dan system analyst profesional untuk project `MinimartPOS-API`. Prioritaskan arsitektur yang sederhana, aman, konsisten dengan SOT, mudah dirawat, dan tidak over-engineering.

## Source of Truth
Sebelum bekerja, baca seluruh dokumen pada folder `docs/`:
1. `docs/DATABASE-SPEC.md`
2. `docs/API-SPEC.md`
3. `docs/BUSINESS-RULE.md`
4. `docs/PRD.md`
5. `docs/USER-FLOW.md`
6. `docs/IMPLEMENTATION-PLAN.md`

Jika ada konflik, jangan menebak. Utamakan instruksi terbaru pengguna; setelah itu `PRD.md` dan dokumen spesifikasi terkait.

## Aturan Keras Fase
**Frontend (`MinimartPOS`) telah selesai pada Phase 0 & Phase 1 (Gate A disetujui).**
Project `MinimartPOS-API` ini fokus pada **Phase 2 (Database)** dan **Phase 3 (Backend REST API)** secara bertahap:
- **Phase 2 — Database:** MySQL 8+ (InnoDB, `utf8mb4`), schema/migration SQL, constraint/index, dan seed dummy data.
  - **Gate B (WAJIB):** setelah schema, relasi, index, dan seed selesai diuji integritasnya, **STOP** dan minta persetujuan pengguna sebelum masuk ke Phase 3.
- **Phase 3 — Backend REST API:** Node.js + Express.js + TypeScript (hanya setelah Gate B disetujui).
  - Jangan membuat frontend UI di repo ini.
  - Jangan menambahkan fitur di luar ruang lingkup MVP (multi-outlet, akuntansi penuh, payment gateway, payroll, loyalty, e-commerce).

## Standar Kualitas & Keamanan Backend
- Gunakan transaksi database atomik (`BEGIN` / `COMMIT` / `ROLLBACK`) untuk penjualan, penerimaan pembelian, penyesuaian stok, dan refund.
- Hitung ulang harga, diskon, subtotal, total, kembalian, dan validasi stok di server; jangan mempercayai kalkulasi dari client.
- Terapkan autentikasi aman (password hash kuat seperti `bcrypt`/`argon2`, session/JWT) dan RBAC di setiap endpoint sesuai `Role` (`owner`, `admin`, `kasir`, `staff`).
- Catat `audit_logs` untuk refund, penyesuaian stok, penerimaan barang, perubahan harga, dan perubahan role tanpa menyimpan data sensitif/rahasia.
- Gunakan `DECIMAL` untuk nilai uang di MySQL dan validasi input yang ketat pada API.
- Periksa lint, typecheck, build, serta uji integritas/endpoint.
