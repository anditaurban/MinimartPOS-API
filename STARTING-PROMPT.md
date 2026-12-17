# STARTING PROMPT — POS MINIMARKET (PHASE 2 & PHASE 3)

Baca `AGENTS.md` dan seluruh dokumen di folder `docs/` terlebih dahulu. Dokumen tersebut adalah Source of Truth project `MinimartPOS-API`.

## Konteks
Phase 0 & Phase 1 (Frontend MVP) telah selesai di repository terpisah `MinimartPOS` dan disetujui pada **Gate A**. Saat ini kita masuk ke **Phase 2 (Database)** dan dilanjutkan **Phase 3 (Backend REST API)** setelah **Gate B** disetujui.

## Tugas Saat Ini: Phase 2 — Database MySQL
1. Review `docs/DATABASE-SPEC.md`, `docs/BUSINESS-RULE.md`, dan `docs/API-SPEC.md`.
2. Konfirmasikan atau tetapkan keputusan yang tertunda pada `DATABASE-SPEC.md` Bagian 7 (misal `BIGINT UNSIGNED` vs `UUID`, format nomor dokumen, kebijakan retur parsial, detail retensi audit log).
3. Buat struktur project dasar `MinimartPOS-API` serta file schema/migration MySQL 8+ (`InnoDB`, `utf8mb4`) dan seed dummy data yang selaras dengan kebutuhan MVP frontend.
4. Pastikan seluruh foreign key, unique constraint (`sku`, `barcode`, `username`/`email`, `invoice_number`, `purchase_number`, `adjustment_number`), index pencarian/filter, serta kolom snapshot di `sale_items` tersedia.
5. Uji integritas schema/migration dan seed data.

## Approval Gate B (WAJIB)
Setelah Phase 2 selesai:
1. Ringkas tabel, relasi, constraint, dan keputusan teknis yang diambil.
2. Jelaskan cara menjalankan migration & seed database.
3. **STOP dan tunggu persetujuan eksplisit pengguna (Gate B) sebelum memulai Phase 3 (Express.js REST API).**
