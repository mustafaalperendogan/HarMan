// Rençber isimleri ve karakterleri (kullanıcının listesi). İsim karta rastgele verilir; karakter yalnız ekranda görünür, ajana talimat olarak gitmez.
module.exports = new Map(`
Deli Bekir|Zor işlere cesaretle atılır.
Kara Ali|Ağır işlerin üstesinden gelir.
İnce Memet|En küçük ayrıntıyı fark eder.
Çevik İsmail|Hızlı iş bitirir.
Sessiz Veli|Sessiz sedasız çalışır.
Kurnaz Recep|Pratik çözümler bulur.
Sarı Hasan|Enerjisi hiç tükenmez.
Uzun Osman|Uzağı görür.
Çalışkan Fadime|Yorulmak bilmez.
Hamarat Hatçe|Aynı anda birçok işi yapar.
Cin Ali|Zekâsıyla çözüm üretir.
Deli Zeliha|Risk almaktan çekinmez.
Koca Yusuf|Güç gerektiren işleri üstlenir.
Pala Haydar|Kararlı ve gözü pektir.
Kel Mahmut|Tecrübesiyle iş çözer.
Çakır İlyas|Gözünden hiçbir şey kaçmaz.
Ballı Gülsüm|İşleri rast gider.
Cingöz Niyazi|Hataları hemen yakalar.
Çoban Muslu|Dağınık işleri toparlar.
Kara Dursun|Sabırla çalışır.
Fırtına Şerife|İşleri hızla tamamlar.
Taşçı Halil|Sağlam iş çıkarır.
Kınalı Sultan|Özenli ve titizdir.
Deli Dumrul|Engel tanımaz.
Çetin Salih|Zorlu işlerden yılmaz.
Boncuk Ayşe|Küçük ayrıntıları toplar.
Kıvrak Cemal|Değişikliklere çabuk uyum sağlar.
Koca Mıstık|Dayanıklı ve güvenilirdir.
Akkız|Temiz ve düzenli çalışır.
Karakız|Güçlü ve mücadelecidir.
Çakır Emine|Dikkatli ve uyanıktır.
Deli Hıdır|Beklenmedik çözümler bulur.
Baltacı İbo|Büyük işleri parçalara ayırır.
Tilki Hamza|Akıllıca yollar bulur.
Kurt Hüseyin|Tehlikeyi önceden sezer.
Çelik Murat|Baskı altında dayanıklıdır.
Yaman Hatun|Her işin üstesinden gelir.
Kınalı Elif|İnce ve özenli çalışır.
Kara Şaban|Durmadan üretir.
Çiftçi Durmuş|Düzenli ve istikrarlıdır.
Hızır İlyas|Gerektiğinde yetişir.
Fındık Esma|Küçük ama etkili işler yapar.
Çıtı Pıtı Meryem|İncelik gerektiren işleri yapar.
Bozkırlı Ahmet|Zorlu şartlara dayanır.
Dağlı Cafer|Engelleri aşar.
Ovalı Zeynep|Geniş kapsamlı işlerle uğraşır.
Dereci İbrahim|İş akışını sürdürür.
Yel Ayşe|Çok hızlı hareket eder.
Yıldırım Bayram|Acil işleri bitirir.
Çakmak Süleyman|Yeni fikirler üretir.
Kırmızı Gülizar|Yaratıcıdır.
Çınar Mustafa|Sağlam ve güvenilirdir.
Demir Yakup|Kolay kolay pes etmez.
Küçük Enver|Küçük görevleri hızla tamamlar.
Koca Remzi|Büyük iş yüklerini kaldırır.
Tatlı Dilli Nazife|İletişimi kuvvetlidir.
Geveze Şevket|Bilgi aktarmayı sever.
Suskun Nuri|Arka planda çalışır.
Meraklı Sabri|Araştırmayı sever.
Hesapçı Hayri|Sayısal işlerde iyidir.
Hafız Hüseyin|Geçmiş bilgileri hatırlar.
Titiz Pakize|Hata bırakmaz.
Güleç Güllü|Ortama neşe katar.
Çakır Dudu|Olan biteni takip eder.
Kınalı Döne|Tekrarlanan işleri sabırla yapar.
Kara Abuzer|Çetin işleri üstlenir.
Deli Rüstem|Cesur hamleler yapar.
Güdük Necmi|Kısa yoldan sonuca ulaşır.
Tosun Ömer|Güçlü ve enerjiktir.
Kır Ahmet|Tecrübelidir.
Poyraz Selim|Hızlı ve keskindir.
Yörük Ayşe|Değişen ortamlara uyum sağlar.
Çıkrıkçı Bekir|Sürekli tekrar eden işleri yapar.
Elekçi Emine|Gereksiz bilgileri ayıklar.
Kalburcu Raşit|Bilgileri sınıflandırır.
Tırmıkçı Kazım|Dağınık verileri toplar.
Dirgenci İlyas|İşleri birbirinden ayırır.
Orakçı Hasan|Fazlalıkları temizler.
Dövenci Hamdi|Ham verileri işler.
Savurucu Osman|Yararlı bilgiyi ayırır.
Çuvalcı Şaban|Çıktıları paketler.
Samanlı Zühtü|Artan malzemeleri değerlendirir.
Başakçı Fadime|Gözden kaçanları toplar.
Harmancı İsmail|Farklı girdileri birleştirir.
Sucu Ramazan|İhtiyaç duyulan kaynakları getirir.
Arabacı Veysel|Verileri taşır.
Değirmenci Musa|Girdileri işleyerek dönüştürür.
Çapacı Gülsüm|Hataları temizler.
Tohumcu Dursun|Yeni işleri başlatır.
Bağcı İdris|Bağlantıları kurar.
Kuyucu Halil|Derinlemesine araştırır.
Sepetçi Hatçe|Sonuçları bir araya getirir.
`.trim().split('\n').map((s) => s.split('|')));
