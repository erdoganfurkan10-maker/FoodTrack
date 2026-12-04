# FoodTrack®

Erdo'nun kişisel kalori takip uygulaması (PWA). Erdo ekosisteminin **Track serisinden**, [SportTrack®](https://github.com/erdoganfurkan10-maker/SportTrack) ile aynı tasarım dilinde.
iPhone'da Safari → Paylaş → **Ana Ekrana Ekle** ile kurulur.

**Fikir:** Kesinlik değil tutarlılık. Kaba ama düzenli giriş (±100–200 kcal) yeter; aramak yok, yediklerin kendiliğinden öne çıkar.

## Sayfalar
- **Bugün**: büyük kalori halkası (yenen ortada, altta kalan / hedef); yana kaydırınca karbonhidrat · yağ · protein. Hedefe ulaştığın eklemede halka pizzaya dönüşür. Saate ve alışkanlığa göre değişen 6 kart: dokun = ekle, basılı tut = porsiyon / gram seç. "Diğer yiyecekler" ile tüm liste. Bugün yediklerin 4 satırlık kaydırmalı alanda.
- **Listem**: tüm yiyecekler kategorilere göre; dokununca kalori, gram, makrolar. Üstte **Ekle**: yeni yiyecek ya da malzemelerden tarif.
- **Ayarlar**: kişisel bilgiler, günlük hedef, yiyecek kalorileri, yedek.

Sayfalar arası yana kaydırarak ya da alt menüde parmağı kaydırarak geçilir (SportTrack 3.8 ile aynı geçiş).

## Veri
Yiyecek veri tabanı `foods.js` içinde (kalori, gram, protein / karbonhidrat / yağ). Kayıtlar sadece cihazda (`localStorage`); uygulamayı ana ekrandan silmek veriyi de siler, Ayarlar → Yedek ile dışa aktar.

## Yeni sürüm yayınlarken
`sw.js` içindeki `CACHE` adını artır (`foodtrack-v11` → `foodtrack-v12`). Telefonda "Yeni sürüm hazır → Yenile" bildirimi çıkar.
