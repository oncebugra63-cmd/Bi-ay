# Bi Çay — Android APK ve Telefona Kurulum Rehberi

## 1. Hemen Kurulum (APK Beklemeden — PWA)
Oyunu yayınladığın bağlantıyı Android telefonunda **Chrome** ile aç:
- Açılış ekranındaki **“Telefona Kur”** butonuna dokun (veya Chrome menüsünden *Ana ekrana ekle / Uygulamayı yükle* seç).
- Özel **Bi Çay** ikonu ana ekranına gelir, **tam ekran** ve **çevrimdışı** (internet olmadan) çalışır.

## 2. Gerçek `.apk` Dosyası Alma (Otomatik — GitHub Actions)
Bu ortamda Android SDK olmadığı için `.apk` derleme iş akışı projeye hazır olarak eklendi:
1. Projeyi **GitHub**'a gönder (`GitHub` butonuyla tek tıkla aktarabilirsin).
2. GitHub deponun **Actions** sekmesine gir.
3. **“Bi Çay Android APK Derle”** iş akışı otomatik başlar (veya *Run workflow* ile başlatabilirsin).
4. İşlem bitince (~3-4 dk) alttaki **Artifacts → `Bi-Cay-debug-apk`** bağlantısından `app-debug.apk` dosyasını indirip Android telefonuna kurabilirsin.

## 3. Bilgisayarında Yerel APK Derleme (İsteğe Bağlı)
Android Studio ve Node.js kuruluysa terminalde:
```bash
npm install
npm run build
npm run cap:add
npm run cap:sync
npm run cap:open
```
Android Studio açıldığında **Build → Build Bundle(s) / APK(s) → Build APK(s)** adımını çalıştır.
