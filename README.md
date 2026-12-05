# CariPro — Bulut Cari Hesap & Finans Takip Sitesi

Firebase Authentication + Cloud Firestore altyapısına sahip, çoklu para birimli (**TRY / USD / EUR**), kurulumsuz çalışan modern cari hesap takip web uygulaması.

## Özellikler
- **Bulut Senkronizasyonu (Firebase Auth + Firestore):** Tüm cihazlarda anlık (`onSnapshot`) canlı senkronizasyon ve kullanıcıya özel izole veri güvenliği (`firestore.rules`).
- **Yönetici Girişi & Hızlı Demo Modu:** Firebase yapılandırıldığında E-posta/Şifre ile bulut yönetici girişi; yapılandırılmadan önce ise varsayılan `admin123` şifresiyle hazır örnek verilerle tam yerel kullanım (sonradan tek tıkla buluta aktarım).
- **Cari Hesap Kartları:** Müşteri, Tedarikçi veya Her İkisi kartları; vergi bilgileri, risk limiti doluluk takibi, açılış bakiyesi ve yürüyen bakiyeli ekstre.
- **Fatura, Tahsilat, Ödeme & Dekontlar:** Otomatik KDV hesaplama, belge no, vade tarihi, kasa/banka bağlantısı.
- **Vade Takibi & Gecikmiş Ödeme Uyarıları:** Gecikmiş alacaklar, gecikmiş borçlar, 30 gün içinde vadesi gelenler ve tek tıkla **"Tahsil Et / Ödeme Yap"** kapama akışı.
- **Kasa & Banka + Çoklu Para Birimi:** TRY, USD, EUR kasa/banka kartları, güncel döviz kuru çevrimi ve hesaplar arası dövizli virman.
- **Grafikli Raporlama & Dışa Aktarım:** Aylık nakit akışı, likidite dağılımı, alacak yaşlandırma grafikleri; **PDF Cari Ekstre** yazdırma ve **Excel (`.xlsx`)** dışa aktarım + JSON yedekleme.

## Yerel Çalıştırma (Build Gerektirmez)
Proje klasöründe yerleşik Ruby veya Python sunucusu ile hemen açabilirsiniz:

```bash
cd /Users/mozkan/.gemini/antigravity/scratch/cari-hesap-takip
ruby -run -e httpd . -p 8080
# veya Python kuruluysa:
# python3 -m http.server 8080
```

Ardından tarayıcıda `http://localhost:8080` adresini açın.

## Firebase Kurulumu (Çoklu Cihaz Bulut Modu)
1. [Firebase Console](https://console.firebase.google.com/) üzerinde yeni bir proje oluşturun.
2. **Authentication > Sign-in method** bölümünden **Email/Password** sağlayıcısını etkinleştirin.
3. **Firestore Database** oluşturun ve bu klasördeki `firestore.rules` kurallarını **Firestore > Rules** sekmesine yapıştırıp yayınlayın (veya Firebase CLI ile `firebase deploy --only firestore:rules,hosting` çalıştırın).
4. **Project Settings > General > Your apps > Web app** bölümünden `firebaseConfig` bilgilerinizi kopyalayın.
5. Bu bilgileri doğrudan uygulamanın giriş ekranındaki **Firebase Bulut > Ayarla** butonundan yapıştırıp kaydedebilir **veya** `js/firebase-config.js` dosyasındaki `DEFAULT_FIREBASE_CONFIG` nesnesine yazabilirsiniz.
6. Uygulamadan **İlk Yönetici Hesabı Oluştur** ile yönetici e-posta ve şifrenizi oluşturun; isterseniz **Ayarlar > Yerel Verileri Buluta Aktar** ile yerel verilerinizi buluta taşıyabilirsiniz.
