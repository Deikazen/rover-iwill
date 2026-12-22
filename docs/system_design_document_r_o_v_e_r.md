# System Design Document: R.O.V.E.R

Dokumen ini menjelaskan arsitektur sistem, komponen, dan alur komunikasi data untuk sistem **R.O.V.E.R** yang beroperasi menggunakan infrastruktur jaringan nirkabel *multi-hop* dan dilengkapi dengan pencatatan telemetri serta *Quality of Service* (QoS).

---

## 1. Ikhtisar Arsitektur

![Diagram Arsitektur Sistem R.O.V.E.R](system-design-system-desgin.drawio.svg)

Arsitektur sistem ini dibagi menjadi **4 lapisan (layer) utama**:
1. **Client Layer** (Antarmuka Operator & Ground Control Station)
2. **Infrastruktur Jaringan Nirkabel Multi-Hop** (Backbone Komunikasi)
3. **Subsistem R.O.V.E.R** (Unit Robot dengan arsitektur *Dual-Controller*)
4. **Backend & QoS Telemetry Logger** (Laptop GCS & Basis Data)

---

## 2. Rincian Komponen per Lapisan

### 1. Client Layer (Next.js, React, Flutter)
Lapisan ini berfungsi sebagai pusat kendali (*Ground Control Station* / GCS) dan pemantauan bagi operator.
* **Web Dashboard (Laptop GCS):** Aplikasi berbasis web (Next.js / React) yang digunakan sebagai kendali utama.
* **Mobile Interface (Field Monitor & Backup):** Aplikasi berbasis mobile (Flutter) yang berfungsi untuk pemantauan di lapangan dan sebagai kendali cadangan.
* **ALFA Network AWUS036ACH (Sisi GCS):** Adaptor Wi-Fi *high-gain* yang menjadi jembatan komunikasi nirkabel antara GCS dan jaringan *multi-hop*.

### 2. Infrastruktur Jaringan Nirkabel Multi-Hop
Berfungsi sebagai tulang punggung (*backbone*) komunikasi jarak jauh untuk menghubungkan sisi GCS dengan sisi Rover melintasi beberapa titik area kampus/gedung.
* **Backbone Multi-Hop:** Terdiri dari **5 Node ESP32-C3 Mini** yang tersusun secara berantai:
  * **Node 5:** Gd. Rektorat (*Hop Awal* dari sisi GCS)
  * **Node 4:** Titik Kumpul
  * **Node 3:** Cafeteria
  * **Node 2:** Gd. Serba Guna
  * **Node 1:** LAB IWILL (*Hop Akhir* menuju sisi Rover)

### 3. Subsistem R.O.V.E.R (Dual-Controller)
Unit robot yang mengadopsi pendekatan *dual-controller* untuk memisahkan beban pemrosesan berat (video/jaringan) dari kontrol waktu nyata (*real-time* pergerakan/aktuator).
* **ALFA Network AWUS036ACH (Sisi Rover):** Adaptor Wi-Fi penerima di sisi robot yang terhubung ke jaringan *multi-hop*.
* **High-Level Controller (Raspberry Pi 4B):**
  * **Sistem Visual:** Mengelola input kamera/visual.
  * **Network & Video Processor:** Memproses *streaming* video dan manajemen paket jaringan.
  * *Koneksi:* Terhubung ke ALFA Network (Sisi Rover) melalui antarmuka **USB 3.0**.
* **Low-Level Controller (Mikrokontroler ESP32):**
  * **Motion & Telemetry Controller:** Menangani logika pergerakan robot dan pengambilan data telemetri dasar.
  * **Aktuator & Penggerak:** Komponen fisik (motor/penggerak) yang dikendalikan langsung oleh ESP32.
  * *Koneksi:* Terhubung ke jaringan Rover / ALFA Network menggunakan **Wi-Fi Lokal**.

### 4. Backend & QoS Telemetry Logger
Bertanggung jawab atas pencatatan log, penyimpanan data historis telemetri, dan metrik kualitas jaringan (QoS). Seluruh layanan backend berjalan **lokal di Laptop GCS operator** (tidak menggunakan server terpisah/cloud untuk API), sedangkan basis data disimpan di Supabase.
* **Backend REST API (SQLAlchemy):** Layanan *backend* yang berjalan di Laptop GCS operator dan menyediakan *endpoint* HTTP/REST API untuk menerima dan menyajikan data.
* **Supabase PostgreSQL & Storage:** Basis data relasional (PostgreSQL) berbasis cloud dan penyimpanan (*storage*) untuk menyimpan data telemetri, log QoS, serta aset pendukung lainnya.

---

## 3. Alur Komunikasi & Protokol Data

| Sumber | Tujuan | Protokol / Media | Jenis Data |
| :--- | :--- | :--- | :--- |
| **Web Dashboard & Mobile** | **ALFA Network (Sisi GCS)** | Lokal / Internal | Paket Kendali, Data QoS, & Live Video Stream |
| **ALFA Network (Sisi GCS)** | **Node 5 (Gd. Rektorat)** | Wi-Fi (*Hop Awal*) | Paket Kendali, QoS, & Video Stream |
| **Node 5 ↔ ... ↔ Node 1** | **Backbone Multi-Hop** | Nirkabel *Multi-Hop* | Forwarding paket data dua arah |
| **Node 1 (LAB IWILL)** | **ALFA Network (Sisi Rover)** | Wi-Fi (*Hop Akhir*) | Paket Kendali, QoS, & Video Stream |
| **ALFA Network (Sisi Rover)** | **Raspberry Pi 4B** | USB 3.0 | Video Stream & Data Jaringan |
| **ALFA Network (Sisi Rover)** | **Mikrokontroler ESP32** | Wi-Fi Lokal | Perintah Gerak & Data Telemetri |
| **Web Dashboard** | **Backend REST API (Laptop GCS)** | HTTP / REST API (lokal) | Pengiriman/Pengambilan Log QoS & Telemetri |
| **Mobile Interface** | **Backend REST API (Laptop GCS)** | HTTP / REST API (jaringan lokal) | Pengiriman/Pengambilan Log QoS & Telemetri |
| **Backend REST API (Laptop GCS)** | **Supabase (PostgreSQL)** | Database Connection (internet) | Operasi CRUD Data Telemetri & Storage |

---

## 4. Diagram Skema Database

![Diagram Skema Database R.O.V.E.R](<database-design-database-design.drawio (2).svg>)