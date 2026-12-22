# ROVER IWILL Mobile

Aplikasi Flutter untuk mengendalikan rover melalui backend FastAPI yang sama
dengan dashboard web.

## Persiapan

Pastikan sudah terpasang:

- Flutter SDK dan Android Studio (untuk emulator atau driver Android)
- Git
- Python dan dependency backend
- HP/emulator dan komputer berada di jaringan yang sama

Cek instalasi Flutter:

```powershell
flutter doctor
```

## Menjalankan aplikasi

Buka PowerShell dari folder `rover_mobile`:

```powershell
cd C:\Users\Sifat\OneDrive\Desktop\rover-iwill\rover_mobile
flutter pub get
flutter devices
```

Jalankan ke device tertentu:

```powershell
flutter run -d windows
flutter run -d chrome
flutter run -d <DEVICE_ID_ANDROID>
```

Untuk HP Android, aktifkan **Developer options** dan **USB debugging**, lalu
sambungkan HP dengan kabel USB. Jalankan `flutter devices` untuk mendapatkan
`DEVICE_ID_ANDROID`.

## Menjalankan backend

Backend harus dijalankan lebih dulu. Buka terminal baru dari root project:

```powershell
cd C:\Users\Sifat\OneDrive\Desktop\rover-iwill\backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install fastapi uvicorn sqlalchemy psycopg2-binary python-dotenv requests websockets
python main.py
```

Backend listen di port `8000` dan sudah disiapkan untuk menerima koneksi dari
HP melalui jaringan lokal. Jika Windows Firewall menampilkan dialog, izinkan
Python pada jaringan Private.

## Konfigurasi koneksi di aplikasi

Di aplikasi, buka ikon pengaturan lalu isi:

- **URL backend**: IP komputer yang menjalankan backend, contoh `http://192.168.1.10:8000`
- **IP Raspberry Pi**: alamat Pi untuk video, contoh `10.42.0.1`

Jangan gunakan `127.0.0.1` dari HP karena alamat itu menunjuk ke HP sendiri,
bukan komputer developer.

Setelah disimpan, tekan ikon link untuk menghubungkan ESP32. ESP32 tetap
menggunakan konfigurasi backend `192.168.1.132:81`.

## Validasi sebelum commit

```powershell
flutter analyze
flutter test
flutter build apk --debug
```

## Membuat branch dan push ke GitHub

Jalankan dari root repository, bukan dari folder `rover_mobile`:

```powershell
cd C:\Users\Sifat\OneDrive\Desktop\rover-iwill
git status
git switch -c feat/rover-mobile-dashboard
git add backend/main.py rover_mobile
git commit -m "feat: add rover mobile dashboard"
git push -u origin feat/rover-mobile-dashboard
```

Setelah push selesai, buka repository GitHub dan buat Pull Request dari branch
`feat/rover-mobile-dashboard` ke `main`.

Jika branch tersebut sudah ada, gunakan:

```powershell
git switch feat/rover-mobile-dashboard
git pull origin feat/rover-mobile-dashboard
```
