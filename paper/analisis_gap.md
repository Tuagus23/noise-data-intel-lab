# Analisis gap 2020–2025: filter low-pass pada suhu Intel Lab

Tahap 1 dari rencana paper, 26 Desember 2026. Dasarnya 21 paper yang dibaca penuh (8 memakai dataset Intel Lab), 11 paper yang dibaca pada bagian relevannya, dan uji awal pada data proyek ini.

## Kesimpulan

**Gap yang disarankan:** belum ditemukan paper yang membandingkan Moving Average (MA) dan Butterworth pada suhu Intel Lab dengan besar noise yang ditaksir dari datanya dan penanganan tepi yang disamakan.

Uji awal pada 53 mote menunjukkan mengapa keduanya penting:

- **Besar noise menentukan parameter.** Noise antarbacaan sekitar 0,01 °C, sedangkan proyek ini memakai 0,5 °C. Jendela MA terbaik bergeser dari 1 sampel (tanpa filter) menjadi 41 sampel.
- **Kebijakan tepi menentukan pemenang.** Pada σ 0,5 °C, MA unggul di pipeline sekarang. Setelah tepi disamakan, Butterworth unggul di 46–47 dari 50 mote.
- **Jenis filter hanya faktor sekunder.** Dengan tepi yang sama, selisih RMSE keduanya 3–10% untuk σ 0,01–1 °C.

Kesimpulan laporan proyek saat ini, "RMSE terendah berasal dari `MA_window_41`", perlu diubah sebelum masuk paper.

## Gap dan buktinya

### Gap 1. Besar noise ditetapkan sendiri atau tercampur perubahan suhu (gap utama)

Paper berikut menambahkan noise ke suhu Intel Lab. Datasetnya sama, tetapi besarnya berbeda sampai beberapa orde, dan tidak satu pun berasal dari pengukuran noise pada dataset ini:

| Paper | Peran noise | Besar | Dasar pemilihan |
|---|---|---|---|
| [Ji (2023)](https://arxiv.org/abs/2401.00133) | galat ukur | σ 1–8 °C | tidak dijelaskan |
| [Sandberg & Chehreghani (2025)](https://arxiv.org/abs/2502.01226)* | galat ukur | σ 0,7 °C | sekitar 5% varians sinyal |
| [Yang dkk. (2022)](https://doi.org/10.1098/rspa.2021.0781)* | galat ukur | σ 0,0001 | "noise kecil" |
| [Torkamani & Zayyani (2021)](https://doi.org/10.1109/tcsii.2020.3045217)* | galat ukur | SNR sekitar 7 dB | tidak ditemukan |
| [Torkamani dkk. (2025)](https://arxiv.org/abs/2509.19056)* | galat ukur | SNR 10 dB | tidak ditemukan |
| [Jian dkk. (2023)](https://arxiv.org/abs/2308.06949)* | galat ukur | 5% energi sinyal | tidak ditemukan |
| [Safaei dkk. (2022)](https://doi.org/10.1002/spe.3020) | outlier buatan | σ 5; 7,5; 10 | tidak dijelaskan |
| [He dkk. (2022)](https://doi.org/10.3390/s22051992) | data rusak buatan | varians 20 (σ ≈ 4,5) | tidak dijelaskan |
| [Ahmad & Alkhammash (2024)](https://doi.org/10.3390/s24155046) | anomali buatan | offset −3 sampai +3 | meniru sensor yang tidak presisi |
| Proyek ini | galat ukur | σ 0,5 °C | asumsi simulasi |

\* Dibaca pada bagian relevannya saja.

Dua paper sudah menaksir noise dari datanya. Keduanya wajib dikutip, dan taksirannya memuat hal lain selain noise sensor:

- [Liesegang dkk. (2021)](https://doi.org/10.1109/tcomm.2021.3112206) menganggap suhu tetap selama 45 menit. Noise mereka adalah sisa bacaan terhadap rata-rata jendela itu. Nilainya tidak dilaporkan.
- [Kharkovskii dkk. (2020)](https://arxiv.org/abs/2002.09670) menaksir varians 0,0597 (σ ≈ 0,24 °C) dari model spasial 41 sensor. Taksiran seperti ini kemungkinan memuat beda kalibrasi antarsensor dan variasi suhu setempat.

Hasil ukur dari bacaan mentah proyek, sebelum resampling:

| Penaksir σ noise | Median | Kuartil 1–3 | Maksimum |
|---|---:|---:|---:|
| Selisih orde 1 (53 mote) | 0,0187 °C | 0,0103–0,0288 | 0,0942 |
| Selisih orde 2 (53 mote) | 0,0099 °C | 0,0072–0,0184 | 0,0920 |
| Selisih orde 3 (53 mote) | 0,0088 °C | 0,0070–0,0196 | 0,0934 |
| Sisa rata-rata 45 menit, cara Liesegang (52 mote) | 0,1108 °C | 0,0620–0,1809 | 0,4654 |

Cara 45 menit memberi angka 11 kali lebih besar daripada selisih orde 2. Hanya sekitar 2% variansnya berasal dari noise antarbacaan. Sisanya variasi lambat, yaitu perubahan suhu yang justru harus dipertahankan filter.

Penaksir selisih punya batas: ia menangkap noise yang berubah antarbacaan, bukan drift atau bias kalibrasi. Selisih orde 1 juga masih memuat perubahan suhu nyata. [Alam dkk. (2020)](https://doi.org/10.3390/s20041011) mengutip petunjuk searah: di tiga sensor, hanya 10% selisih antarbacaan berurutan yang lebih dari 0,1.

Pengaruhnya terhadap parameter terbaik, dengan tepi kedua filter disamakan (RMSE rata-rata 53 mote, 10 realisasi noise):

| σ noise | Tanpa filter | MA terbaik | Butterworth orde 2 terbaik | Mote yang memburuk jika memakai MA-41 |
|---:|---:|---|---|---:|
| 0,01 °C | 0,0100 | tanpa filter (0,0100) | 0,01 Hz (0,0090) | 51/53 |
| 0,02 °C | 0,0200 | 3 sampel (0,0146) | 0,005 Hz (0,0141) | 40/53 |
| 0,05 °C | 0,0500 | 7 sampel (0,0259) | 0,003 Hz (0,0249) | 24/53 |
| 0,1 °C | 0,1000 | 9 sampel (0,0403) | 0,002 Hz (0,0388) | 11/53 |
| 0,2 °C | 0,2000 | 21 sampel (0,0611) | 0,001 Hz (0,0584) | 1/53 |
| 0,5 °C | 0,5000 | 41 sampel (0,1101) | 0,0004 Hz (0,1029) | 0/53 |
| 1 °C | 1,0001 | 51 sampel (0,1827) | 0,0003 Hz (0,1649) | 0/53 |

Salah taksir noise mengubah keputusan: pada σ 0,1 °C jendela terbaiknya 9 sampel, sedangkan pada σ 0,01 °C lebih baik tanpa MA. Pada σ 0,01–0,02 °C, MA-41 merusak sinyal di sebagian besar mote. Sinyal acuan sendiri memuat noise sebesar itu. RMSE MA-41 di sana (0,057) jauh di atasnya, jadi arah kesimpulan ini aman, tetapi selisih kecil antarfilter di dua baris pertama belum bisa dipercaya.

### Gap 2. Penanganan tepi tidak disamakan saat filter dibandingkan

Pipeline proyek mengisi tepi MA dengan mengulang nilai ujung (*replicate*) dan tepi Butterworth dengan cermin terbalik (*odd*). Hasil pada σ 0,5 °C, 50 mote dengan minimal 300 sampel:

| Kebijakan tepi | RMSE MA | RMSE Butterworth | Butterworth lebih baik di |
|---|---:|---:|---:|
| Pipeline sekarang: MA *replicate*, Butterworth *odd* | **0,1092** | 0,1113 | 13/50 mote |
| Keduanya *replicate* | 0,1092 | **0,1023** | 47/50 mote |
| Keduanya *even* (cermin) | 0,1041 | **0,0999** | 46/50 mote |
| Keduanya *odd* | 0,1224 | **0,1113** | 47/50 mote |

Dengan pad Butterworth 200 sampel arahnya tetap sama (35, 47, dan 44 dari 50 mote).

Di literatur, delapan paper yang dibaca penuh membandingkan filter pada deret waktu. Hanya [Sharifi dkk. (2022)](https://doi.org/10.5194/nhess-22-411-2022) yang menjelaskan cara menangani ujung. [Crenna dkk. (2021)](https://doi.org/10.3390/s21134580) mengukur galat tepi, tetapi tidak menyebut cara mengisinya.

### Gap 3. Penghalusan dipakai pada Intel Lab tanpa dievaluasi

- [Mishra dkk. (2025, HEXADWSN)](https://doi.org/10.3390/fi17110520) memakai MA 3 titik "untuk menghaluskan fluktuasi jangka pendek".
- [Mishra dkk. (2025, Markov)](https://arxiv.org/abs/2511.00481) merata-ratakan data per jam dengan alasan serupa.

Keduanya tidak menguji apakah penghalusan itu membuang sinyal asli. Saya juga belum menemukan perbandingan MA dengan Butterworth pada dataset ini. [Scholl dkk. (2023)](https://doi.org/10.3390/s23083798) menyarankan MA juga, tetapi untuk menghaluskan indikator kualitas data, bukan suhu.

### Gap 4. Pemilihan parameter tanpa ground truth belum diuji pada suhu WSN

[Sadeghi & Behnia (2018)](https://arxiv.org/abs/1808.10489) menurunkan rumus jendela optimum. Untuk MA, jendela sebanding dengan σ^0,4 jika sinyalnya mulus. Pada data proyek pangkatnya 0,72 (median; kuartil 0,59–0,84), dan lebih dari 0,4 di semua 53 mote.

[Haeri dkk. (2021)](https://doi.org/10.1109/lcsys.2020.3040111) memilih jendela dari Allan variance, tetapi hanya mengujinya pada sinyal sintetis. [Coraggio dkk. (2023)](https://doi.org/10.21203/rs.3.rs-3284948/v1) menguji Butterworth pada suhu air tanpa acuan bersih, lalu menyimpulkan bahwa RMSE saja tidak cocok untuk memilih filter.

Jendela optimum juga berbeda jauh antarsensor: 3 sampai 71 sampel pada σ 0,1 °C. Satu parameter untuk semua mote tidak memadai.

### Temuan tambahan: asal nilai 122,153 °C

Seluruh 2.302.918 nilai suhu mote 1–54 jatuh tepat pada kisi −38,4 + 0,0098 × kode. Nilai 122,153 °C adalah kode 16383, yaitu nilai penuh 14 bit. Nilai itu muncul di 370.196 baris dengan tegangan median 2,18 V.

Ini bukti kuat bahwa nilai tersebut adalah kata digital yang jenuh, bukan suhu. Hubungan tegangan rendah dengan data rusak di Intel Lab sudah dilaporkan [Sharma dkk. (2010)](https://doi.org/10.1145/1754414.1754419), jadi yang bisa diklaim hanya penjelasan kodenya. Konstanta −38,4 dan 0,0098 masih perlu dirujuk ke datasheet sensor.

## Uji tandingan

Pencarian teks penuh OpenAlex untuk mencoba membantah gap:

| Kata kunci | 2020–2025 | 2026 |
|---|---:|---:|
| "Intel Berkeley" + Butterworth | 1 (artikel survei) | 0 |
| "Intel Lab" + motes + Butterworth | 0 | 0 |
| "Mica2Dot" + Butterworth | 0 | 0 |
| "Intel Berkeley" + "Allan variance" | 0 | 0 |
| "Intel Lab Data" + "122.153" | 0 | 0 |

Penelusuran serupa dengan kata "noise" menemukan Liesegang dkk. dan Kharkovskii dkk., sehingga Gap 1 dipersempit. Indeks ini tidak mencakup semua paper, terutama yang berbayar.

Pesaing terdekat lain yang harus dikutip:

- [Zhang A. dkk. (2024)](https://doi.org/10.1145/3698821) menguji penghalus EWMA pada suhu Intel Lab, tetapi untuk nilai yang diganti acak, bukan noise sensor.
- [Antczakowa & Ciołek (2025)](https://doi.org/10.64972/jaat.2025v3.203p15e:188-202) memakai graph neural network untuk denoising. Indeks teksnya memuat Intel Berkeley, Kalman, dan wavelet, tetapi tidak memuat MA atau Butterworth.
- [Zhebka dkk. (2025)](https://ceur-ws.org/Vol-4004/paper13.pdf) menguji suhu ruangan dengan noise buatan, dengan pembanding median dan Kalman.
- [Sharifi dkk. (2022)](https://doi.org/10.5194/nhess-22-411-2022) memvariasikan enam tingkat noise, untuk data longsor.
- [Kangethe dkk. (2026)](https://arxiv.org/abs/2607.19590) menambahkan noise σ 0,2–2 °C ke suhu Intel Lab. Rentangnya merujuk literatur WSN umum.
- [STGen (2026)](https://doi.org/10.3390/jsan15040063) mengalibrasi model suhu sintetis dengan 1,8 juta bacaan Intel Lab. Isinya belum terbaca, jadi perlu dicek apakah ia melaporkan besar noise.

**Jangan diklaim sebagai baru:** menaksir noise Intel Lab dari datanya, efek tepi, perbandingan MA dengan Butterworth secara umum, penyamaan cutoff, variasi tingkat noise, penambahan noise Gaussian ke Intel Lab, pemilihan jendela lewat Allan variance, serta hubungan tegangan rendah dengan data rusak.

## Usulan arah paper

**Judul kerja:** *Noise Level Sets the Parameter, Edge Handling Picks the Winner: Re-evaluating Moving-Average and Butterworth Smoothing on 53 Intel Lab Temperature Sensors*

**Pertanyaan penelitian**

1. Berapa noise tiap sensor Intel Lab setelah perubahan suhu dipisahkan, dan seberapa jauh dari asumsi serta taksiran paper terdahulu?
2. Bagaimana parameter optimum berubah dari σ 0,01 sampai 2 °C?
3. Berapa selisih MA–Butterworth yang tersisa setelah kebijakan tepi dan bandwidth −3 dB disamakan?
4. Bisakah parameter tiap sensor diprediksi tanpa ground truth?

**Eksperimen yang perlu ditambahkan**

| Eksperimen | Alasan |
|---|---|
| Beberapa penaksir noise dibandingkan (selisih, Allan variance, sisa 45 menit) | klaim utama bergantung pada angka ini |
| Sapuan σ dengan minimal 30 ulangan | uji awal baru memakai 10 |
| Bandwidth −3 dB disamakan | di uji awal optimumnya sudah berdekatan (MA-41: 3,5×10⁻⁴ Hz; Butterworth: 3,2×10⁻⁴ Hz) |
| Noise berkorelasi dan kuantisasi | noise sensor belum tentu Gaussian putih |
| Galat tepi dari sinyal panjang yang dipotong | acuan tepi yang lebih jujur, mengikuti [Xiao & Burghoff (2025)](https://arxiv.org/abs/2507.07347) |
| Tambah Savitzky-Golay dan Kalman smoother | pembanding yang kemungkinan besar diminta reviewer |
| Uji berpasangan dengan mote sebagai unit | simpangan baku antar-ulangan tidak mewakili variasi antarsensor |
| Dataset suhu kedua | Safaei, Ahmad, dan Mishra sama-sama menyebut dataset lain sebagai pekerjaan lanjutan |

## Yang harus diperbaiki sebelum menulis

1. **Asumsi σ 0,5 °C.** Jadikan salah satu titik uji, bukan kondisi utama.
2. **Kebijakan tepi.** Samakan untuk kedua filter, lalu jalankan ulang sapuan parameter. Laporan proyek benar bahwa keunggulan MA berasal dari ujung sinyal, tetapi penyebabnya cara mengisi tepi, bukan sifat MA.
3. **Sinyal acuan.** Sebanyak 36.456 dari 36.509 titiknya hasil interpolasi linear ke grid 31 detik, yang ikut menghaluskan noise. Laporkan dampaknya.
4. **Ketidakpastian.** Laporkan selang kepercayaan antarsensor.

## Paper yang belum bisa dibaca penuh

Kirimkan PDF-nya jika Anda punya akses. Lima baris pertama paling menentukan karena bisa mengubah klaim di atas.

| Paper | Kenapa penting | Kendala |
|---|---|---|
| [STGen (2026)](https://doi.org/10.3390/jsan15040063) | model suhu dikalibrasi dari Intel Lab | akses terbuka, unduhan otomatis ditolak |
| [Antczakowa & Ciołek (2025)](https://doi.org/10.64972/jaat.2025v3.203p15e:188-202) | denoising pada Intel Lab | akses terbuka, koneksi ditutup situs |
| [Njoya dkk. (2022)](https://doi.org/10.1109/access.2022.3213671) | Intel Lab, memuat istilah *smoothing* dan *moving average* | akses terbuka, unduhan otomatis ditolak IEEE |
| [Tay (2021)](https://doi.org/10.1016/j.sigpro.2021.108302) dan [Tay & Jiang (2021)](https://doi.org/10.1109/tcsii.2020.3017800) | denoising jaringan sensor, dataset belum diketahui | berbayar, versi penulis di Figshare masih diembargo |
| [Ganev dkk. (2024)](https://doi.org/10.1109/electronica63645.2024.11146194) | pengukuran noise sensor suhu murah | berbayar |
| [Rosero-Montalvo dkk. (2022)](https://doi.org/10.3390/info13050241) | Butterworth untuk sensor IoT | akses terbuka, unduhan otomatis ditolak |
| [Purnamasari dkk. (2021)](https://doi.org/10.1051/e3sconf/202132802007) | MA pada data suhu | akses terbuka, unduhan otomatis ditolak |
| [Alam dkk. (2022)](https://doi.org/10.24036/jtev.v8i1.114543) | MA, low-pass, dan EMA pada sensor suhu tubuh | akses terbuka, berkas dari situs kosong |
| [Maddipatla & Brennan (2024)](https://doi.org/10.23919/acc60939.2024.10644319) | jendela MA dari Allan variance | akses terbuka, koneksi ditutup situs |
| [Seba dkk. (2024)](https://doi.org/10.1007/s42452-024-05633-7) | fault buatan pada Intel Lab | akses terbuka, unduhan otomatis ditolak |
| [Liu dkk. (2022)](https://doi.org/10.1016/j.applthermaleng.2021.117630) | perbandingan enam filter pada parameter optimumnya | berbayar |
| [Gupta dkk. (2027, sudah terbit daring)](https://doi.org/10.1016/j.array.2026.101613) | kalibrasi mandiri diuji pada Intel Lab | akses terbuka, situs belum dibuka |

## Cara pencarian dan batasannya

- **Sumber:** Consensus (empat pencarian, 360 entri sebelum duplikat dibuang), pencarian web, arXiv, dan OpenAlex, dibatasi 2020–2025. Terbitan setelahnya dicek hanya untuk mencari pesaing baru. Karya sebelum 2020 hanya dipakai sebagai latar.
- **Full text:** diambil dari sumber legal, yaitu PubMed Central, arXiv, situs penerbit akses terbuka, dan repositori penulis.
- **Batasan:** ini penelusuran terarah, bukan tinjauan sistematis PRISMA. "Belum ditemukan" berlaku untuk sumber di atas. Scopus, IEEE Xplore, dan ScienceDirect belum ditelusuri langsung.
- **Uji awal:** semua angka berasal dari `pilot_gap.py` dan tersimpan di `pilot_gap.json`, dengan noise Gaussian putih.
- **Matriks lengkap:** `matriks_literatur.csv` memuat 48 paper dengan status baca, data, metode, noise, dan penanganan tepi. Untuk 32 paper yang dibaca, ada juga tautan versi yang dibaca dan bagian kuncinya. `referensi.bib` memuat sitasinya, dengan metadata dari Crossref dan arXiv.
- **Bantuan AI:** penelusuran, pembacaan, dan uji awal dikerjakan dengan bantuan AI. Periksa kembali kutipan penting, dan cantumkan penggunaan AI sesuai aturan jurnal tujuan.
