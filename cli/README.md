# @anewdev/create-anew

ANEW into a project, and up to date, with one command. ANEW is an AI-native engineering
workspace: specs, plans, independent review and evidence gates for AI coding agents
(<https://github.com/engindemirog/ai-native-engineering-workspace>).

```sh
npx @anewdev/create-anew init        # add ANEW to this project, connect your AI tool
npx @anewdev/create-anew upgrade     # a newer release, on the branch chore/anew-<tag>
npx @anewdev/create-anew status      # the project's own ./scripts/status (any script)
```

Needs Node ≥ 20, git and a POSIX shell — on Windows, [Git for Windows](https://git-scm.com/download/win)
(PowerShell and cmd work; the CLI finds its bash). The CLI only fetches, asks once and runs the
release's own `scripts/adopt`, `scripts/upgrade` and `scripts/init`: nothing is committed.

## Options

| | |
|---|---|
| `init [<folder>]` / `init <tool>` | target folder (default: here, or the git work tree's top); a tool name connects it where ANEW already is |
| `--tool <name>` | `claude-code`, `github-copilot`, `cursor`, `codex`, `generic` — default: the one the project already uses |
| `--to <tag>` / `--to latest` | the release (default: the CLI's own version; `latest` = the newest release tag) |
| `--from <git url>` | another source: a mirror, a GitLab copy, a local path |
| `--yes` | no questions — required without a terminal (CI) |

- `npx @anewdev/create-anew@2.2.1 …` pins the CLI and so the release; `npx @anewdev/create-anew@latest`
  is the newest published CLI, `--to latest` the newest release tag.
- Installed globally (`npm i -g @anewdev/create-anew`) the commands are `anew` and `create-anew`.
- Why scoped: npm refused the unscoped name `create-anew` as too close to `create-a-new`.
- PowerShell 5.1 with scripts blocked (`npx.ps1 cannot be loaded`): run `npx.cmd @anewdev/create-anew init`.
- Git Bash on Windows without a terminal for questions: `winpty npx @anewdev/create-anew init`, or `--yes`.
- Without Node: `curl -fsSL https://raw.githubusercontent.com/engindemirog/ai-native-engineering-workspace/<tag>/install.sh | sh -s -- <tag>`.

## Developing and publishing (maintainers)

`npm ci && npm test` — the tests run against a local release source built from this repository
(no network). `npm run pack` builds `dist/anew.cjs` and the tarball; try it with
`npx --package ./anewdev-create-anew-<v>.tgz create-anew init --yes --from <repo path>` (npx runs a bare tarball path as a file, not as a package) in an empty repository.

Publishing is by hand, one npm version per ANEW release tag (the version in `package.json` equals
`.anew-version`), and only after the tag `v<v>` exists — the CLI fetches its own version's tag:
`npm login`, `npm run pack`, look into the tarball (`tar -tzf anewdev-create-anew-<v>.tgz`:
`package/dist/anew.cjs`, `package/README.md`, `package/package.json`), `npm publish` (public by
`publishConfig`). Then check it from the registry: `npx @anewdev/create-anew@<v> --version`.

## İzin yönetimi: `leave`

Depo kökünde `npm --prefix cli run build` sonrası:

```sh
node cli/dist/leave.cjs employee add --id emp-2 --name "Ayşe Demir" --email ayse@example.com --balance 14 --manager mgr-1
node cli/dist/leave.cjs employee list
node cli/dist/leave.cjs employee update --id emp-2 --manager mgr-2
node cli/dist/leave.cjs employee update --id emp-2 --balance 20 --reason "Yıllık hak eklendi"
node cli/dist/leave.cjs employee history --id emp-2
node cli/dist/leave.cjs request create --employee emp-1 --start 2026-06-01 --end 2026-06-03 --type "Yıllık İzin"
node cli/dist/leave.cjs request list --manager mgr-1
node cli/dist/leave.cjs request approve <talep> --manager mgr-1
node cli/dist/leave.cjs request reject <talep> --manager mgr-1 --reason "Yoğun dönem"
node cli/dist/leave.cjs request history --employee emp-1
node cli/dist/leave.cjs request cancel <talep> --employee emp-1
node cli/dist/leave.cjs request revoke <talep> --manager mgr-1 --reason "Proje ertelendi"
node cli/dist/leave.cjs balance --employee emp-1
node cli/dist/leave.cjs holiday add --date 2026-05-27 --name "Kurban Bayramı"
node cli/dist/leave.cjs holiday list --year 2026
node cli/dist/leave.cjs holiday remove --date 2026-05-27
node cli/dist/leave.cjs report absences --start 2026-06-01 --end 2026-06-30
node cli/dist/leave.cjs report balances --manager mgr-1
node cli/dist/leave.cjs backup list
node cli/dist/leave.cjs backup restore --id <yedek>
```

Hesaplar (isteğe bağlı; kurulumdan sonra her komut giriş ister):

```sh
node cli/dist/leave.cjs setup --id hr-1
node cli/dist/leave.cjs login --id hr-1
node cli/dist/leave.cjs account add --id mgr-1 --role Yönetici
node cli/dist/leave.cjs account list
node cli/dist/leave.cjs account reset --id mgr-1
node cli/dist/leave.cjs account remove --id mgr-1
node cli/dist/leave.cjs account password
node cli/dist/leave.cjs audit list --start 2026-06-01 --end 2026-06-30
node cli/dist/leave.cjs logout
```

- İlk çalıştırma örnek çalışan `emp-1` (15 gün, yöneticisi `mgr-1`) ile başlar; veri `.leave/data.json`
  dosyasında saklanır (`LEAVE_DATA_FILE` ile değiştirilebilir).
- Veri dosyasını elle düzenlerseniz BOM'suz UTF-8 olarak kaydedin; başka kodlamadaki dosya reddedilir ve
  değiştirilmez.
- Veri dosyası yokken ilk komut `holiday add` ise örnek `emp-1` kaydedilmez; önce çalışan ekleyin.
- Veri dosyası yokken `employee add` ile eklenen ilk çalışan örnek `emp-1`'in yerine geçer; dosya varsa
  mevcut çalışanlar ve talepler korunur.
- Kayıtlı bir kimlik yeniden eklenemez; bakiye sıfır veya pozitif tam sayıdır; çalışan kendi yöneticisi
  olamaz. Çalışan silme bu sürümde yoktur.
- `employee update` yalnız verilen alanları değiştirir; biri geçersizse hiçbiri uygulanmaz. `--balance` yeni
  bakiyenin kendisidir ve `--reason` ister; değişiklikler `employee history` ile görülür (zaman UTC).
- Yönetici değişince bekleyen talepler yeni yöneticiye geçer.
- Yalnız iş günleri sayılır: cumartesi, pazar ve tatiller bakiyeden düşmez. Kural bütün izin türlerinde aynıdır;
  içinde iş günü olmayan talep açılamaz. Yarım gün tatiller tam iş günü sayılır.
- Tarihi sabit ulusal tatiller hazırdır. Dini bayramları her yıl `holiday add` ile girin; girilmeyen bayram iş
  günü sayılır.
- Bekleyen talep onaylandığı andaki tatil listesine göre hesaplanır. Tatil listesi sonradan değişse de onaylanmış talebin
  günü ve bakiyeler aynı kalır; önceki sürümde onaylananlar düşülen takvim günüyle görünür.
- Önceki sürümler bu dosyayı açar ama yine takvim günü düşer; aynı veri dosyasında iki sürümü birlikte kullanmayın.
- Beklemede veya tamamlanmış bir taleple tarihi çakışan yeni talep reddedilir.
- Çalışan yalnız kendi bekleyen talebini iptal edebilir; bakiye değişmez, talep "İptal Edildi" olarak kayıtta kalır
  ve tarihleri yeniden kullanılabilir. Talep numaraları `request history` ile görülür.
- Onaylanmış izni yalnız talepte kayıtlı yönetici `request revoke` ile iptal edebilir; neden zorunludur, başlamış ve
  geçmiş izinler de iptal edilebilir. Onayda düşülen gün bir kez iade edilir. Bakiyeyi bu izin için daha önce elle
  düzelttiyseniz iptal günü ikinci kez ekler; komutun gösterdiği yeni bakiyeyi kontrol edin.
- İptal içeren veri dosyasını, iptali tanımayan önceki sürümler "bozuk" diye reddeder, değiştirmez. Çalışan iptalini
  tanıyan ilk sürüm (spec 0006) yönetici iptalini açar ama günü yanlış gösterebilir.
- `report absences` aralığa en az bir günü düşen onaylanmış izinleri gösterir; gün sayısı iznin tamamınındır.
  `report balances` kalan bakiyeyi ve henüz düşülmemiş bekleyen günleri gösterir. `--manager` verilirse yalnız güncel
  yöneticisi o olan çalışanlar görünür. Raporlar veriyi değiştirmez.
- Veriyi değiştiren her komut önce dosyanın kopyasını `<veri dosyası>.backups` klasörüne alır (varsayılan:
  `.leave/data.json.backups/`); en yeni 20 yedek tutulur. Yedek alınamazsa komut hata verir ve veri değişmez.
- `backup restore` dosyanın tamamını değiştirir: yedekten sonraki talepler, onaylar, çalışanlar, tatiller ve bakiyeler
  birlikte geri gider. Önceki durum yeni yedek olarak saklanır; ona dönerek geri yüklemeyi geri alabilirsiniz.
- Yedekler de kişisel veri içerir: `LEAVE_DATA_FILE` ile başka yer seçerseniz yedek klasörünü de koruyun ve git'e
  eklemeyin. Yedekler aynı disktedir, disk arızasına karşı korumaz.
- **Kurulumdan önce** `--manager` ve `--employee` beyana dayanır. `setup` ilk İK hesabını açar; sonrasında izin talebi
  komutları giriş yapan kişi adına çalışır, bu seçenekler yazılmayabilir, başkasının kimliği yazılırsa komut reddedilir.
- Roller: Çalışan, Yönetici, İK. Herkes kendi talebini açar ve iptal eder. Onay, ret ve `request revoke` yalnız talebin
  Yönetici rolündeki yöneticisinindir; İK onun yerine karar veremez. Bakiye ve talep geçmişini kişinin kendisi, güncel
  yöneticisi ve İK görür. Hesapları yalnız İK yönetir.
- İK'nın verdiği parola geçicidir; kişi `account password` ile değiştirmeden başka komut çalıştıramaz. Rol değiştirmek için
  hesabı silip yeniden açın. Son İK hesabı silinemez; İK parolası unutulursa komutla kurtarılamaz.
- Oturum 8 saat sürer ve hesap başına tektir. Anahtarı ev klasöründeki `.leave/session.json` dosyasındadır
  (`LEAVE_SESSION_FILE` ile değiştirilebilir; oturum dosyası olmayan dolu bir dosyayı gösterirse `login` hata verir). Aynı işletim sistemi kullanıcısını paylaşanlar işi bitince `logout` yapmalıdır.
- Parola gizli sorulur. Terminal algılanmazsa (bazı Git Bash pencereleri) PowerShell kullanın; betikler `--password-stdin` ile
  parolaları satır satır, UTF-8 olarak girdiden verebilir.
- **Koruma sınırı:** hesaplar `<veri dosyası>.accounts.json` dosyasındadır, yedeklenmez. Bu dosyalara yazabilen biri veriyi elle
  değiştirebilir, hesap dosyasını silerek ya da veri dosyasına sabit bağlantı (hard link) açarak girişi aşabilir. Dosyaları okuyabilen biri de
  veriyi ya da bir yedeği başka klasöre kopyalayıp girişsiz açabilir. Giriş, yalnız asıl veri üzerinde başkası adına
  işlemi önler; dosyaları korumak için klasörün işletim sistemi izinlerini kısıtlayın.
- **Kurulumdan sonra** diğer komutları kim çalıştırabilir:

  | Komut | Çalışan | Yönetici | İK |
  |---|---|---|---|
  | `employee add`, `update`, `list`, `history` | — | — | evet |
  | `report absences`, `report balances` | — | kendi ekibi | herkes |
  | `holiday list` | evet | evet | evet |
  | `holiday add`, `holiday remove` | — | — | evet |
  | `backup list`, `backup restore` | — | — | evet |

- **İşlem kaydı:** Kurulumdan sonra veriyi veya hesapları değiştiren her işlem, kimin hesabıyla ve ne zaman yapıldığıyla
  kaydedilir; giriş, çıkış ve reddedilen denemeler kaydedilmez. `audit list` İK'ya hepsini, Yönetici'ye kendini ve ekibini,
  Çalışan'a kendini ilgilendirenleri gösterir; tatil ve yedekten dönüş kayıtlarını herkes görür. Tarihler yerel güne göredir.
- Kayıt `<veri dosyası>.audit.jsonl` dosyasındadır, kişisel veri içerir, süresiz saklanır ve yedeklenmez; yedekten dönmek onu
  geri almaz. Kayıt yazılamaz veya bozulursa değişiklik yapan komutlar durur. Dosyaya yazabilen biri kaydı değiştirebilir
  veya silebilir; bu fark edilmez.
- **Kalan sınır:** İK, hesapları ve çalışanları yönettiği için bir iznin onaylanmasını kendisi sağlayabilir: bir Yönetici
  hesabını sıfırlayıp onun adına giriş yapabilir ya da yeni bir Yönetici hesabı açıp çalışanı ona bağlayabilir. Bu
  engellenmez, `audit list` ile görülür. Kayıt hesabı gösterir, kullanan kişiyi değil: sıfırlanan hesapla verilen onay
  yöneticinin adıyla, öncesindeki sıfırlama İK'nın adıyla görünür. İK kendi bakiyesini de değiştirebilir, bu
  değişiklik nedeniyle birlikte `employee history` çıktısında görünür.
