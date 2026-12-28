# Alan Dili ve İş Kuralları

## Ürün Hedefi
Temel İK izin yönetim süreçlerini (talep, onay, bakiye takibi) dijitalleştirmek ve otomatize etmek.

## Temel Terimler
- **İzin Talebi (Leave Request):** Çalışanın izin kullanmak için oluşturduğu başvuru.
- **Onay Akışı (Approval Workflow):** Talebin onaylanma veya reddedilme süreci.
- **Bakiye (Balance):** Çalışanın kalan izin hakkı.
- **Çalışan (Employee):** Sistem kullanıcısı.
- **Yönetici (Manager):** İzin taleplerini onaylama yetkisi olan kişi.

## İzin Talebi Yaşam Döngüsü
1.  **Taslak (Draft):** Talep oluşturuldu ancak henüz gönderilmedi.
2.  **Beklemede (Pending):** Talep yönetici onayına sunuldu.
3.  **Onaylandı (Approved):** Talep yönetici tarafından onaylandı.
4.  **Reddedildi (Rejected):** Talep yönetici tarafından reddedildi.
5.  **Tamamlandı (Finalized):** Onaylanan talep sisteme işlendi ve bakiye düşüldü.

## Talep Kuralları
- Çalışanın beklemede veya tamamlanmış bir talebiyle tarihi çakışan yeni talep reddedilir; reddedilmiş talepler yeni talebi engellemez.

## Çalışan Kuralları
- Çalışan kimliği tekildir; kayıtlı bir kimlik yeniden eklenemez.
- Başlangıç bakiyesi sıfır veya pozitif tam sayıdır.
- Her yeni çalışanın bir yöneticisi vardır ve çalışan kendi yöneticisi olamaz.

## Hassas Alanlar
- **Bakiye Hesaplama:** İzin bakiyelerinin doğru hesaplanması ve negatif bakiyeye düşülmemesi kritiktir.
- **Yetkilendirme:** Sadece yöneticiler başkalarının taleplerini onaylayabilir.
