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
| Domain | `cli/src/domain/leave.ts` — tipler, hata sınıfları, tarih ve gün kuralları |
| Application | `cli/src/application/` — `LeaveService`, `LeaveRepository` ve `BackupStore` arayüzleri |
| Infrastructure | `cli/src/infrastructure/` — JSON dosyası ve bellek içi depo |
| Interface | `cli/src/leave-cli.ts` — `leave` komutu |

- **Veri:** `.leave/data.json` (çalışılan klasörde) ya da `LEAVE_DATA_FILE`. Bakiye, talep durumu ve
  elle yapılan bakiye değişikliklerinin geçmişi ve eklenen tatiller tek yazmada birlikte saklanır.
  Sabit ulusal tatiller domain katmanındadır, dosyaya yazılmaz.
- **Yedek:** Depo, var olan dosyayı her kayıttan önce `<veri dosyası>.backups/` klasörüne kopyalar ve en yeni 20 yedeği
  tutar. Geri yükleme aynı yoldan yazar, böylece kendisi de yedeklenir.
- **Bilinen sınırlar:** `--manager` ve iptalde `--employee` beyana dayanır, kimlik doğrulama yoktur. Aynı anda çalışan iki
  komuttan son yazan kazanır; yerel ve tek kullanıcılı kullanım içindir.
