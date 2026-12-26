# İnteraktif 3D Halay Simülasyonu

WebGL2 ve Three.js tabanlı, 2-kemik IK el kenetlenmesi, Verlet mendil bez fiziği, 3 aşamalı Web Audio müzik/ritim analizi, Davulcu & Zurnacı müzisyenleri, oynanabilir 6. karakter ve `.glb` avatar retargeting destekli etkileşimli 3D Halay deneyimi.

## Hızlı Başlatma (Windows)# İnteraktif 3D Halay Simülasyonu

WebGL2 ve Three.js tabanlı, tarayıcıda çalışan etkileşimli 3D Halay sahnesi. 5 dansçı, Davulcu & Zurnacı ve oynanabilir 6. karakter ile müziğe senkronize halay deneyimi sunar.

## Öne Çıkan Özellikler

- **Gerçekçi Halay Mekaniği:** 2-kemik ters kinematik (IK) ile omuz omuza el kenetlenmesi, yerden kalkan adım animasyonları ve Verlet bez fiziği ile dalgalanan mendil.
- **3 Aşamalı Müzik Senkronizasyonu:** Web Audio API frekans/ritim analizi sayesinde giriş (fırtına) → hazırlık → zurna & davul ile tam halay geçişi.
- **Müzisyenler & Etkileşim:** Ritime uyumlu çalan Davulcu ve Zurnacı, orta sehpadaki kırmızı başlat/durdur butonu ve halaya katılabilen oyuncu karakteri.
- **Özelleştirme & `.glb` Desteği:** Arayüzdeki **Yüz, GLB & Müzik** paneli üzerinden anlık yüz ayarı, özel müzik (`.mp3`/`.wav`) ve harici `.glb` 3D avatar yükleme desteği.
- **Kamera & Atmosfer:** 1./3. şahıs ve sinematik kamera açıları, 3 farklı ışık modu, 4096px gölgeler ve `NaN` korumalı post-processing hattı.

## Kurulum ve Çalıştırma

### Windows (Tek Tık)
Klasördeki `OYUNU_BASLAT.bat` dosyasına çift tıklayın. Gerekli paketleri kontrol eder, yerel sunucuyu başlatır ve tarayıcıyı otomatik açar.

### Manuel Çalıştırma
```bash
git clone [https://github.com/Akdenizelectronic/interaktif-halay-3d.git](https://github.com/Akdenizelectronic/interaktif-halay-3d.git)
cd interaktif-halay-3d
npm install
npm run dev
## Kontroller
- **W A S D:** Yürüme
- **Fare Sürükle:** Etrafa bakma
- **E veya Kırmızı Butona Tıkla:** Müziği ve halayı başlat / durdur
- **J:** Halaya katıl / Halaydan ayrıl
- **V:** 1. Şahıs / 3. Şahıs kamera geçişi
- **H:** Arayüzü gizle / göster
