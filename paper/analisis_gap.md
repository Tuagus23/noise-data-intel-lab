# Analisis gap 2020–2025: filter low-pass pada suhu Intel Lab

Tahap 1 dari rencana paper, 26 Desember 2026. Dasarnya 21 paper yang dibaca penuh (8 memakai dataset Intel Lab) dan uji awal pada data proyek ini.

## Kesimpulan

**Gap yang disarankan:** paper terdahulu menguji filter dengan noise buatan yang besarnya tidak pernah diukur, dan membandingkan filter tanpa menyamakan penanganan tepi sinyal.

Uji awal pada 53 mote menunjukkan akibatnya:

- **Besar noise menentukan parameter.** Noise asli sekitar 0,01 °C, sedangkan proyek ini memakai 0,5 °C. Jendela Moving Average (MA) terbaik bergeser dari 1 sampel (tanpa filter) menjadi 41 sampel.
- **Kebijakan tepi menentukan pemenang.** Pada σ 0,5 °C, MA unggul di pipeline sekarang. Setelah tepi disamakan, Butterworth unggul di 46–47 dari 50 mote.
- **Jenis filter hanya faktor sekunder.** Dengan tepi yang sama, selisih RMSE keduanya 3–10% untuk σ 0,01–1 °C.

Kesimpulan laporan proyek saat ini, "RMSE terendah berasal dari `MA_window_41`", perlu diubah sebelum masuk paper.

## Gap dan buktinya

### Gap 1. Besar noise diasumsikan, tidak diukur (gap utama)

Tidak satu pun dari paper berikut mengukur noise asli data suhu Intel Lab:

| Paper | Noise buatan | Alasan besarnya |
|---|---|---|
| [Ji (2023)](https://arxiv.org/abs/2401.00133) | Gaussian, σ 1–8 °C | tidak dijelaskan |
| [Safaei dkk. (2022)](https://doi.org/10.1002/spe.3020) | Gaussian, σ 5; 7,5; 10 | tidak dijelaskan |
| [He dkk. (2022)](https://doi.org/10.3390/s22051992) | Gaussian, varians 20 (σ ≈ 4,5) | tidak dijelaskan |
| [Ahmad & Alkhammash (2024)](https://doi.org/10.3390/s24155046) | offset −3 sampai +3 | meniru sensor yang tidak presisi |
| [Torkamani dkk. (2025)](https://arxiv.org/abs/2509.19056)* | Gaussian, SNR 10 dB | tidak ditemukan |
| [Jian dkk. (2023)](https://arxiv.org/abs/2308.06949)* | Gaussian, 5% energi sinyal | tidak ditemukan |
| Proyek ini | Gaussian, σ 0,5 °C | asumsi simulasi |

\* Baru dibaca sebagian (pendahuluan dan eksperimen).

Hasil ukur dari bacaan mentah proyek, sebelum resampling:

| Penaksir σ noise | Median 53 mote | Kuartil 1–3 | Maksimum |
|---|---:|---:|---:|
| Selisih orde 1 | 0,0187 °C | 0,0103–0,0288 | 0,0942 |
| Selisih orde 2 | 0,0099 °C | 0,0072–0,0184 | 0,0920 |
| Selisih orde 3 | 0,0088 °C | 0,0070–0,0196 | 0,0934 |

Selisih orde 1 masih memuat perubahan suhu nyata, sehingga cenderung terlalu besar. Tidak ada mote yang mencapai 0,1 °C. Penaksir ini hanya menangkap noise yang berubah antarbacaan, bukan drift atau bias kalibrasi. [Alam dkk. (2020)](https://doi.org/10.3390/s20041011) memberi petunjuk searah: hanya 10% selisih antarbacaan berurutan yang lebih dari 0,1.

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

Pada tingkat noise asli, MA-41 merusak sinyal di sebagian besar mote. Pada σ 0,01–0,02 °C, sinyal acuan sendiri memuat noise sebesar itu. RMSE MA-41 di sana (0,057) jauh di atasnya, jadi arah kesimpulan ini aman, tetapi selisih kecil antarfilter di dua baris pertama belum bisa dipercaya.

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
- [Scholl dkk. (2023)](https://doi.org/10.3390/s23083798) menyebut MA sebagai kemungkinan lanjutan.

Ketiganya tidak menguji apakah penghalusan itu membuang sinyal asli. Saya juga belum menemukan perbandingan MA dengan Butterworth pada dataset ini.

### Gap 4. Pemilihan parameter tanpa ground truth belum diuji pada suhu WSN

[Sadeghi & Behnia (2018)](https://arxiv.org/abs/1808.10489) menurunkan rumus jendela optimum. Untuk MA, jendela sebanding dengan σ^0,4 jika sinyalnya mulus. Pada data proyek pangkatnya 0,72 (median; kuartil 0,59–0,84), dan lebih dari 0,4 di semua 53 mote.

[Haeri dkk. (2021)](https://doi.org/10.1109/lcsys.2020.3040111) memilih jendela dari Allan variance, tetapi hanya mengujinya pada sinyal sintetis. [Coraggio dkk. (2023)](https://doi.org/10.21203/rs.3.rs-3284948/v1) menguji Butterworth pada suhu air tanpa acuan bersih, lalu mengakui bahwa RMSE terhadap sinyal noisy menyesatkan.

Jendela optimum juga berbeda jauh antarsensor: 3 sampai 71 sampel pada σ 0,1 °C. Satu parameter untuk semua mote tidak memadai.

### Temuan tambahan: asal nilai 122,153 °C

Seluruh 2.302.918 nilai suhu mote 1–54 jatuh tepat pada kisi −38,4 + 0,0098 × kode. Nilai 122,153 °C adalah kode 16383, yaitu nilai penuh 14 bit. Nilai itu muncul di 370.196 baris dengan tegangan median 2,18 V.

Ini bukti kuat bahwa nilai tersebut adalah kata digital yang jenuh, bukan suhu. Hubungan tegangan rendah dengan data rusak di Intel Lab sudah dilaporkan [Sharma dkk. (2010)](https://doi.org/10.1145/1754414.1754419), jadi yang bisa diklaim hanya penjelasan kodenya. Konstanta −38,4 dan 0,0098 masih perlu dirujuk ke datasheet sensor.

## Uji tandingan

Pencarian teks penuh OpenAlex 2020–2025 untuk mencoba membantah gap:

| Kata kunci | Hasil |
|---|---:|
| "Intel Berkeley" + Butterworth | 1 (artikel survei) |
| "Intel Lab" + motes + Butterworth | 0 |
| "Mica2Dot" + Butterworth | 0 |
| "Intel Berkeley" + "Allan variance" | 0 |
| "Intel Lab Data" + "122.153" | 0 |

Indeks ini tidak mencakup semua paper, terutama yang berbayar. Pesaing terdekat yang harus dikutip:

- [Zhang A. dkk. (2024)](https://doi.org/10.1145/3698821) menguji penghalus EWMA pada suhu Intel Lab, tetapi untuk nilai yang diganti acak, bukan noise sensor.
- [Antczakowa & Ciołek (2025)](https://doi.org/10.64972/jaat.2025v3.203p15e:188-202) memakai graph neural network untuk denoising. Indeks teksnya memuat Intel Berkeley, Kalman, dan wavelet, tetapi tidak memuat MA atau Butterworth.
- [Zhebka dkk. (2025)](https://ceur-ws.org/Vol-4004/paper13.pdf) menguji suhu ruangan dengan noise buatan, dengan pembanding median dan Kalman.
- [Sharifi dkk. (2022)](https://doi.org/10.5194/nhess-22-411-2022) memvariasikan enam tingkat noise, untuk data longsor.

**Jangan diklaim sebagai baru:** efek tepi, perbandingan MA dengan Butterworth secara umum, penyamaan cutoff, variasi tingkat noise, penambahan noise Gaussian ke Intel Lab, pemilihan jendela lewat Allan variance, serta hubungan tegangan rendah dengan data rusak.

## Usulan arah paper

**Judul kerja:** *Noise Level Sets the Parameter, Edge Handling Picks the Winner: Re-evaluating Moving-Average and Butterworth Smoothing on 53 Intel Lab Temperature Sensors*

**Pertanyaan penelitian**

1. Berapa besar noise asli suhu Intel Lab, dan seberapa jauh dari noise yang dipakai paper terdahulu?
2. Bagaimana parameter optimum berubah dari σ 0,01 sampai 2 °C?
3. Berapa selisih MA–Butterworth yang tersisa setelah kebijakan tepi dan bandwidth −3 dB disamakan?
4. Bisakah parameter tiap sensor diprediksi tanpa ground truth?

**Eksperimen yang perlu ditambahkan**

| Eksperimen | Alasan |
|---|---|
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

Kirimkan PDF-nya jika Anda punya akses. Empat baris pertama paling menentukan karena bisa mengubah klaim di atas.

| Paper | Kenapa penting | Kendala |
|---|---|---|
| [Antczakowa & Ciołek (2025)](https://doi.org/10.64972/jaat.2025v3.203p15e:188-202) | denoising pada Intel Lab | akses terbuka, koneksi ditutup situs |
| [Njoya dkk. (2022)](https://doi.org/10.1109/access.2022.3213671) | Intel Lab, memuat istilah *smoothing* dan *moving average* | akses terbuka di IEEE Xplore, belum dibuka |
| [Tay (2021)](https://doi.org/10.1016/j.sigpro.2021.108302) dan [Tay & Jiang (2021)](https://doi.org/10.1109/tcsii.2020.3017800) | denoising jaringan sensor, dataset belum diketahui | berbayar |
| [Ganev dkk. (2024)](https://doi.org/10.1109/electronica63645.2024.11146194) | pengukuran noise sensor suhu murah | berbayar |
| [Rosero-Montalvo dkk. (2022)](https://doi.org/10.3390/info13050241) | Butterworth untuk sensor IoT | akses terbuka, unduhan otomatis ditolak |
| [Purnamasari dkk. (2021)](https://doi.org/10.1051/e3sconf/202132802007) | MA pada data suhu | akses terbuka, unduhan otomatis ditolak |
| [Alam dkk. (2022)](https://doi.org/10.24036/jtev.v8i1.114543) | MA, low-pass, dan EMA pada sensor suhu tubuh | akses terbuka, berkas dari situs kosong |
| [Maddipatla & Brennan (2024)](https://doi.org/10.23919/acc60939.2024.10644319) | jendela MA dari Allan variance | akses terbuka, koneksi ditutup situs |
| [Seba dkk. (2024)](https://doi.org/10.1007/s42452-024-05633-7) | fault buatan pada Intel Lab | akses terbuka, unduhan otomatis ditolak |
| [Liu dkk. (2022)](https://doi.org/10.1016/j.applthermaleng.2021.117630) | perbandingan enam filter pada parameter optimumnya | berbayar |

## Cara pencarian dan batasannya

- **Sumber:** Consensus (empat pencarian, 360 entri sebelum duplikat dibuang), pencarian web, arXiv, dan OpenAlex, dibatasi 2020–2025. Karya di luar rentang itu hanya dipakai sebagai latar.
- **Full text:** diambil dari sumber legal, yaitu PubMed Central, arXiv, situs penerbit akses terbuka, dan repositori penulis.
- **Batasan:** ini penelusuran terarah, bukan tinjauan sistematis PRISMA. "Belum ditemukan" berlaku untuk sumber di atas. Scopus, IEEE Xplore, dan ScienceDirect belum ditelusuri langsung.
- **Uji awal:** semua angka berasal dari `pilot_gap.py` dan tersimpan di `pilot_gap.json`, dengan noise Gaussian putih.
- **Matriks lengkap:** `matriks_literatur.csv` memuat 39 paper dengan status baca, data, metode, noise, dan penanganan tepi. `referensi.bib` memuat sitasinya, dengan metadata dari Crossref dan arXiv.
- **Bantuan AI:** penelusuran, pembacaan, dan uji awal dikerjakan dengan bantuan AI. Periksa kembali kutipan penting, dan cantumkan penggunaan AI sesuai aturan jurnal tujuan.
