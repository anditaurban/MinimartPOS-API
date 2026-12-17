# MinimartPOS-API

Backend REST API & Database MySQL untuk aplikasi POS & Manajemen Minimarket (`MinimartPOS`).

## Status Fase
- **Phase 2 — Database MySQL:** Selesai & disetujui (Gate B).
- **Phase 3 — Backend REST API (Node.js + Express.js + TypeScript):** Selesai.

## Prasyarat
- Node.js 18+
- MySQL 8+ atau MariaDB 10.4+ (contoh: XAMPP MySQL)

## Cara Menjalankan
1. Salin `.env.example` menjadi `.env` dan sesuaikan kredensial MySQL serta `JWT_SECRET`:
   ```bash
   cp .env.example .env
   ```
2. Install dependencies dan siapkan database:
   ```bash
   npm install
   npm run db:reset
   ```
3. Jalankan server development atau build produksi:
   ```bash
   npm run dev        # http://localhost:4000/api/v1
   npm run build
   npm start
   ```
4. Jalankan verifikasi kode & uji integrasi:
   ```bash
   npm run typecheck
   npm test
   ```

## Akun Demo Seed
Seluruh akun demo pada `001_seed_data.sql` menggunakan password `password`:
- `owner` (`owner@minimartpos.local`)
- `admin` (`admin@minimartpos.local`)
- `kasir1` (`kasir@minimartpos.local`)
- `staff1` (`staff@minimartpos.local`)
