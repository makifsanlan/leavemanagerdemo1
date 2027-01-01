# Alan Dili ve İş Kuralları

## Ürün Hedefi
Temel İK izin yönetim süreçlerini (talep, onay, bakiye takibi) dijitalleştirmek ve otomatize etmek.

## Temel Terimler
- **İzin Talebi (Leave Request):** Çalışanın izin kullanmak için oluşturduğu başvuru.
- **Onay Akışı (Approval Workflow):** Talebin onaylanma veya reddedilme süreci.
- **Bakiye (Balance):** Çalışanın kalan izin hakkı.
- **İş Günü (Working Day):** Cumartesi, pazar ve resmi tatil olmayan gün.
- **Tatil (Holiday):** Tarihi sabit ulusal tatil ya da komutla eklenen gün (dini bayram, iş yeri tatili).
- **Çalışan (Employee):** Sistem kullanıcısı.
- **Yönetici (Manager):** İzin taleplerini onaylama yetkisi olan kişi.

## İzin Talebi Yaşam Döngüsü
1.  **Taslak (Draft):** Talep oluşturuldu ancak henüz gönderilmedi.
2.  **Beklemede (Pending):** Talep yönetici onayına sunuldu.
3.  **Onaylandı (Approved):** Talep yönetici tarafından onaylandı.
4.  **Reddedildi (Rejected):** Talep yönetici tarafından reddedildi.
5.  **Tamamlandı (Finalized):** Onaylanan talep sisteme işlendi ve bakiye düşüldü.
6.  **İptal Edildi (Cancelled):** Çalışan bekleyen talebini geri çekti ya da yönetici onaylanmış izni iptal etti. Son durumdur.

## Talep Kuralları
- Çalışanın beklemede veya tamamlanmış bir talebiyle tarihi çakışan yeni talep reddedilir; reddedilmiş ve iptal edilmiş talepler yeni talebi engellemez.
- Çalışan yalnız kendi talebini ve yalnız beklemedeyken iptal edebilir; iptal bakiyeyi değiştirmez.
- Onaylanmış izni yalnız talepte kayıtlı yönetici, nedeniyle iptal edebilir; onayda düşülen gün bakiyeye bir kez iade edilir. Başlamış ve geçmiş izinler de iptal edilebilir.

## Gün Sayısı Kuralları
- İzin, bütün türlerde iş günü olarak sayılır; iş günü içermeyen talep açılamaz ve onaylanamaz.
- Bekleyen talebin günü onay anındaki tatil listesine göre hesaplanır; düşülen gün taleple saklanır ve değişmez.
- Tatil eklemek veya silmek bakiyeyi ve onaylanmış talebi değiştirmez.
- Bu kuraldan önce onaylanan talepler takvim günüyle düşülmüştür ve öyle görünür.

## Çalışan Kuralları
- Çalışan kimliği tekildir; kayıtlı bir kimlik yeniden eklenemez.
- Başlangıç bakiyesi sıfır veya pozitif tam sayıdır.
- Her yeni çalışanın bir yöneticisi vardır ve çalışan kendi yöneticisi olamaz.
- Çalışan kimliği değiştirilemez; güncelleme ya bütünüyle uygulanır ya da hiçbir şeyi değiştirmez.
- Bakiyenin elle değiştirilmesi neden ister; eski ve yeni değer, neden ve zaman kaydedilir.
- Yönetici değişince bekleyen talepler yeni yöneticiye geçer, karara bağlanmış talepler değişmez.

## Rapor Kuralları
- İzin raporu yalnız onaylanıp bakiyeden düşülmüş ("Tamamlandı") izinleri gösterir.
- Ekip, çalışanın güncel yöneticisine göredir; izni eski yönetici onaylamış olsa da çalışan yeni ekibinde görünür.
- Bekleyen gün bakiyeden düşülmez, ayrı gösterilir.

## Yedek Kuralları
- Veriyi değiştiren her işlemden önce verinin yedeği alınır; yedek alınamazsa işlem yapılmaz.
- Geri yükleme bütün veriyi yedekteki haline döndürür, tek kayıt geri alınamaz; önceki durum yeni yedek olur.

## Hesap Kuralları
- Her hesabın tek rolü vardır: Çalışan, Yönetici veya İK. İlk İK hesabını kurulum açar, diğerlerini İK yönetir; son İK hesabı silinemez.
- Kurulumdan sonra kişi yalnız kendi adına işlem yapar. Karar vermek Yönetici rolü ister; İK, kendi hesabıyla yönetici yerine karar veremez (kalan sınır: `docs/architecture.md`).
- Bakiye ve talep geçmişini kişinin kendisi, güncel yöneticisi ve İK görür.
- İK'nın verdiği parola geçicidir; sahibi değiştirmeden başka işlem yapamaz.
- Çalışan kayıtlarını, bakiye düzeltmeyi, tatil değişikliğini ve yedekleri yalnız İK yönetir; tatil listesi herkese açıktır.
- Raporda İK herkesi, Yönetici yalnız güncel ekibini görür; Çalışan rolü rapor göremez.

## İşlem Kaydı Kuralları
- Kurulumdan sonra veriyi veya hesapları değiştiren her işlem kaydedilir; kaydı yazılamayan işlem yapılmaz.
- Kayıt silinmez, değiştirilmez ve yedekten dönünce geri gitmez; parola ve neden içermez.
- İK hepsini, Yönetici kendini ve ekibini, Çalışan kendini ilgilendirenleri görür; tatil ve yedekten dönüş herkese açıktır.

## Hassas Alanlar
- **Bakiye Hesaplama:** İzin bakiyelerinin doğru hesaplanması ve negatif bakiyeye düşülmemesi kritiktir.
- **Yetkilendirme:** Sadece yöneticiler başkalarının taleplerini onaylayabilir. Bekleyen talebi yalnız sahibi, onaylanmış izni yalnız yöneticisi iptal edebilir.
