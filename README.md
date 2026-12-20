# Node.js — Ödev 2

Express, Mongoose ve MongoDB Atlas ile iletişim kayıtlarını okuyan REST API.

## 1. Yerel kurulum

Proje klasörünü VS Code ile aç. Git Bash terminalinde:

```bash
npm ci
cp .env.example .env
```

`.env` dosyasını **yalnızca kendi bilgisayarında** doldur:

```dotenv
PORT=3000
MONGODB_USER=kendi_veritabani_kullanicin
MONGODB_PASSWORD=kendi_veritabani_sifren
MONGODB_URL=cluster0.ornek.mongodb.net
MONGODB_DB=contacts
```

- MongoDB Atlas'ta Database Access bölümündeki **veritabanı kullanıcısını** kullan; Atlas giriş hesabını değil.
- MONGODB_URL için Atlas Connect → Drivers bağlantısındaki yalnızca küme adresini al (örneğin cluster0.ornek.mongodb.net). mongodb+srv://, kullanıcı adı, şifre, slash ve sorgu parametreleri ekleme.
- MONGODB_DB seçtiğin gerçek veritabanının adıyla aynı olmalı.
- Şifreyi gerçek haliyle yaz. Noktalama karakterleri bağlantı URL'si oluşturulurken kodlanır. .env içinde # veya boşluk gibi karakterler varsa değeri tırnakla yaz.
- .env dosyasını hiçbir zaman GitHub'a gönderme. .env.example yalnızca boş örnek değerler içermelidir.

Ödev Atlas Network Access'te 0.0.0.0/0 erişimini istiyor. Bu ayar her IP adresinden bağlantı denemesine izin verir; eğitim kümesinde benzersiz güçlü bir şifre, sadece bu veritabanı için gerekli yetkiler ve yapay veri kullan. Ödev sonrası erişimi daralt. Gerçek kişisel verileri bu eğitim API'sinde kullanma.

## 2. Öğretmenin verdiği verileri yükle

GoIT'ten contacts.json dosyasını indir. MongoDB Compass ile Atlas kümesine bağlan; .env dosyasındaki MONGODB_DB adlı veritabanında **contacts** adlı koleksiyonu oluştur. Koleksiyonda Add Data → Import JSON or CSV ile indirilen JSON'u içeri al. Dosya daha önce aktarıldıysa tekrar içeri alma.

Bu projede öğretmenin JSON veri dosyası verilmediği için yapay bir dosyayla onun yerine geçmedik. Veriyi ayrıca yüklemek gerekiyor.

## 3. Çalıştır ve test et

```bash
npm run dev
```

Terminalde önce MongoDB bağlantısı, sonra sunucu mesajı görünmeli.

| Metot | URL                                                     | Beklenen                           |
| ----- | ------------------------------------------------------- | ---------------------------------- |
| GET   | http://localhost:3000/contacts                          | 200, kişiler dizisi                |
| GET   | http://localhost:3000/contacts/GERCEK_ID                | 200, tek kişi                      |
| GET   | http://localhost:3000/contacts/000000000000000000000000 | Kayıt yoksa 404, Contact not found |
| GET   | http://localhost:3000/random                            | 404, Not found                     |

GERCEK_ID yerine ilk isteğin sonucundaki _id değerini yaz. Geçersiz ObjectId doğrulaması bu ödevin kapsamı dışındadır.

```bash
npm run lint
npm run format:check
npm test
```

Otomatik testler HTTP sunucusunu ayağa kaldırır, MongoDB sorgularını taklit eder ve model doğrulamasını kontrol eder. Gerçek Atlas bağlantısı ve içe aktarılmış veri ayrıca yukarıdaki Postman testleriyle doğrulanmalıdır.

## 4. GitHub

GitHub'da nodejs-hw-mongodb adlı yeni boş depo oluştur (README, .gitignore ve lisans ekleme). ZIP'ten çıkan proje klasöründe:

```bash
git init -b hw2-mongodb
git add .
git status
git commit -m "Implement MongoDB contacts API"
git remote add origin https://github.com/simsekzeynep/nodejs-hw-mongodb.git
git push -u origin hw2-mongodb
```

git status çıktısında .env ve node_modules görünmemeli. Depoyu daha önce oluşturup klonladıysan git init ve remote add komutlarını tekrarlama; doğru dalda çalış.

## 5. Render

1. Render hesabında New → Web Service seçip GitHub deposunu bağla.
2. Branch: hw2-mongodb.
3. Runtime: Node, Instance Type: Free (hesabında sunuluyorsa).
4. Build Command: npm ci
5. Start Command: npm start
6. Environment bölümüne MONGODB_USER, MONGODB_PASSWORD, MONGODB_URL ve MONGODB_DB değerlerini gir. PORT'u Render otomatik verebilir.
7. Deploy et, logları kontrol et. Render'dan gelen URL'nin sonuna /contacts ekleyerek dört GET senaryosunu tekrar test et. Kök rota tanımlı olmadığından / tek başına 404 dönmesi beklenir. Sağlık kontrolü yolu gerekiyorsa /contacts kullanılabilir.

Mentora GitHub hw2-mongodb dalı ve çalışan Render bağlantısı teslim edilir. Gerçek Atlas/Render testleri tamamlanmadan ödevi teslim edilmiş sayma.

## Mimari

- src/index.js — ortam değişkenlerini yükler, önce veritabanına bağlanır, sonra sunucuyu başlatır.
- src/server.js — Express kurulumu, middleware, rotalar, 404 ve 500 hata yanıtları.
- src/db/initMongoConnection.js — MongoDB bağlantısı.
- src/db/models/contact.js — iletişim şeması ve Mongoose modeli; koleksiyon adı contacts.
- src/services/contacts.js — veritabanı sorguları.
- src/controllers/contacts.js — HTTP isteklerinin işlenmesi ve yanıtlar.
- test/server.test.js — gerçek yerel HTTP istekleri ve taklit edilen MongoDB sorgularıyla kabul testleri.

Akış: HTTP request → controller → service → model → MongoDB → JSON response.

## Kaynaklar

- [Render: Express deployment](https://render.com/docs/deploy-node-express-app)
- [Render: Web Services](https://render.com/docs/web-services)
- [MongoDB Atlas: IP access list](https://www.mongodb.com/docs/atlas/security/ip-access-list/)
