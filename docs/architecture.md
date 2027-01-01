# Mimari ve Sınırlar

## Mimari Stil
Bu proje **Basitleştirilmiş Temiz Mimari (Clean Architecture)** prensiplerini takip eder. Kodun iş mantığı (domain), dış dünyadan ve teknik detaylardan (CLI, dosya sistemi, dış servisler) izole edilmiştir.

### Katmanlar
1.  **Domain (Alan):** İş kuralları, varlıklar (Entities) ve arayüz tanımları (Interfaces). Hiçbir dış bağımlılığı yoktur.
2.  **Application (Uygulama):** Kullanım senaryoları (Use Cases) ve uygulama mantığı.
3.  **Infrastructure (Altyapı):** Dış servis entegrasyonları, dosya sistemi erişimi ve veri tabanı adaptörleri.
4.  **Interface (Arayüz):** CLI komutları, çıktı formatlayıcılar ve kullanıcı etkileşimi.

## Bağımlılık Kuralları
- Bağımlılıklar her zaman içeriye doğrudur: `Interface -> Application -> Domain` ve `Infrastructure -> Application -> Domain`.
- **Domain** katmanı asla başka bir katmana bağımlı olamaz.
- Modüller arası sıkı bağlardan (tight coupling) kaçınılmalı, bağımlılıklar arayüzler üzerinden yönetilmelidir.

## İzin Modülü (`cli/src/`)
| Katman | Yer |
|---|---|
| Domain | `cli/src/domain/` — `leave.ts`: tipler, hata sınıfları, tarih ve gün kuralları; `account.ts`: rol, parola ve oturum kuralları |
| Application | `cli/src/application/` — `LeaveService`, `AccountService`, erişim kuralları (`access-policy.ts`) ve depo arayüzleri |
| Infrastructure | `cli/src/infrastructure/` — JSON dosyaları, bellek içi depo, oturum dosyası ve parola özeti (scrypt) |
| Interface | `cli/src/leave-cli.ts` — `leave` komutu; `cli/src/password-prompt.ts` — gizli parola girişi |

- **Veri:** `.leave/data.json` (çalışılan klasörde) ya da `LEAVE_DATA_FILE`. Bakiye, talep durumu ve
  elle yapılan bakiye değişikliklerinin geçmişi ve eklenen tatiller tek yazmada birlikte saklanır.
  Sabit ulusal tatiller domain katmanındadır, dosyaya yazılmaz.
- **Yedek:** Depo, var olan dosyayı her kayıttan önce `<veri dosyası>.backups/` klasörüne kopyalar ve en yeni 20 yedeği
  tutar. Geri yükleme aynı yoldan yazar, böylece kendisi de yedeklenir.
- **Hesap ve oturum:** Hesaplar `<veri dosyası>.accounts.json` dosyasındadır ve yedeğe girmez. Dosya yoksa kurulum yapılmamıştır,
  komutlar girişsiz çalışır; bozuksa hiçbir veri komutu çalışmaz. Oturum anahtarı kullanıcının ev klasöründedir, hesap dosyası
  yalnız özetini tutar.
- **Erişim:** Her komut tanımı bir erişim kuralı taşır; komut çalışmadan önce denetlenir, `LeaveService` denetimleri de sürer.
- **İşlem kaydı:** Servisler her değişikliği `audit-recorder.ts` üzerinden yazar: önce `<veri dosyası>.audit.jsonl` dosyasına satır
  eklenir, sonra değişiklik yapılır, hata olursa satır geri alınır. Ani kapanmada yapılmamış bir işlemin kaydı kalabilir,
  kayıtsız değişiklik kalmaz. Hesap dosyası, işlem kaydı ve yedekler veri dosyası olarak açılamaz.
- **Bilinen sınırlar:** Dosyalara yazabilen biri girişi aşabilir. İK, sıfırladığı ya da yeni açtığı bir Yönetici
  hesabıyla izin onaylayabilir; engellenmez, işlem kaydında görünür. Aynı anda çalışan iki komuttan son yazan kazanır.
