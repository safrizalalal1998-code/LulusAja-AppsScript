function halamanLulusAjaV2_() {
  return HtmlService.createHtmlOutputFromFile('LulusAjaV2')
    .setTitle('LulusAja • Ruang belajar')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

// LulusAja 2 — identitas hanya ditentukan oleh server.
function laOwner_(){return "safrizalalal1998@gmail.com"}
function laWho_(){return (Session.getActiveUser().getEmail()||'').trim().toLowerCase()}

// Database privat untuk uji integrasi. Tidak menulis DATABASE_ID lama.
// Basis produksi terpisah dari uji.
const LA2_STAGE_='PROD';
function laStoreKey_(){if(!['PILOT','PROD'].includes(LA2_STAGE_))throw Error('Lingkungan tidak dikenal.');return 'LA2_'+LA2_STAGE_+'_DB'}
function laDatabaseHeader_(sh){return sh&&sh.getRange(1,1,1,4).getValues()[0].join('|')==='Jenis|ID|Data JSON|Diperbarui'}
function laNewStore_(name){
 const db=SpreadsheetApp.create(name);db.setSpreadsheetTimeZone('Asia/Jakarta');
 const sh=db.getSheets()[0];sh.setName('Portal');sh.appendRow(['Jenis','ID','Data JSON','Diperbarui']);sh.setFrozenRows(1);
 sh.getRange('A1:D1').setBackground('#075644').setFontColor('#ffffff').setFontWeight('bold');
 sh.setColumnWidth(2,290);sh.setColumnWidth(3,500);sh.setColumnWidth(4,175);SpreadsheetApp.flush();
 if(!laDatabaseHeader_(sh))throw Error('Struktur tabel tidak cocok.');return db;
}
function laDb_(admin){
 const p=PropertiesService.getScriptProperties(),key=laStoreKey_(),id=p.getProperty(key);
 if(id){if(id===p.getProperty(LA2_STAGE_==='PILOT'?'LA2_PROD_DB':'LA2_PILOT_DB')||id===p.getProperty('DATABASE_ID'))throw Error('Database harus terpisah.');return SpreadsheetApp.openById(id)}
 if(!admin||LA2_STAGE_!=='PILOT')throw Error('Database belum tersedia. Hubungi pemilik.');
 const db=laNewStore_('LulusAja 2.0 • Uji integrasi');p.setProperty(key,db.getId());return db;
}
function laOpsStatus_(){
 const p=PropertiesService.getScriptProperties(),prod=p.getProperty('LA2_PROD_DB');
 return {prod:prod||null,separate:!!prod&&prod!==p.getProperty('LA2_PILOT_DB')&&prod!==p.getProperty('DATABASE_ID'),backup:JSON.parse(p.getProperty(laStoreKey_()+'_CHECK')||'null')};
}
function laPrepareStore_(source,sh,action){
 if(laWho_()!==laOwner_()||!laDatabaseHeader_(sh))throw Error('Pemeriksaan pemilik atau struktur gagal.');
 const p=PropertiesService.getScriptProperties(),key=laStoreKey_()+'_CHECK';
 if(action==='prepareStore'){
  if(LA2_STAGE_!=='PILOT')throw Error('Hanya dari pratinjau.');
  if(!p.getProperty('LA2_PROD_DB')){
   const db=laNewStore_('LulusAja 2.0 • Produksi');
   if(db.getId()===source.getId()||db.getSheetByName('Portal').getLastRow()!==1)throw Error('Periksa tabel produksi.');
   p.setProperty('LA2_PROD_DB',db.getId());
  }
  return;
 }
 if(action!=='backupStore')throw Error('Operasi tidak tersedia.');
 const last=laOpsStatus_().backup;if(last&&Date.now()-last.time<60000)return;
 const range=sh.getRange(1,1,sh.getLastRow(),4),rows=range.getValues();
 if(range.getFormulas().some(r=>r.some(Boolean)))throw Error('Periksa rumus pada tabel sebelum menyalin.');
 const check=data=>{const seen=new Set();for(const [k,id,json] of data.slice(1)){
  if(!k||!id||typeof json!=='string'||String(k).startsWith('=')||String(id).startsWith('=')||seen.has(k+'|'+id)||JSON.parse(json).id!==id)throw Error('Periksa baris dan ID data.');seen.add(k+'|'+id);
 }return JSON.stringify(data)};
 const reference=check(rows),label=Utilities.formatDate(new Date(),'Asia/Jakarta','yyyy-MM-dd HH.mm.ss');
 function clone_(name,values){const copy=laNewStore_('LulusAja • '+LA2_STAGE_+' • '+name+' '+label),target=copy.getSheetByName('Portal');
 if(values.length>target.getMaxRows())target.insertRowsAfter(target.getMaxRows(),values.length-target.getMaxRows());
 const dst=target.getRange(1,1,values.length,4);dst.setValues(values);SpreadsheetApp.flush();const data=dst.getValues();
 if(check(data)!==reference||copy.getId()===source.getId())throw Error('Isi salinan berbeda. Database aktif tidak diganti.');return {id:copy.getId(),data};}
 const backup=clone_('Cadangan',rows),restored=clone_('Uji pemulihan',backup.data);
 if(restored.id===backup.id)throw Error('Tujuan pemulihan tidak valid.');
 p.setProperty(key,JSON.stringify({time:Date.now(),rows:rows.length-1,backup:backup.id,restored:restored.id}));
}











function laSeed_(){return [
 ['TIU','Harga 4 map Rp18.000. Berapa harga 10 map dengan harga satuan yang sama?',['Rp36.000','Rp40.000','Rp42.000','Rp45.000','Rp48.000'],[0,0,0,5,0],'Bagi harga total dengan jumlah map. Rp18.000 ÷ 4 = Rp4.500 per map. Untuk 10 map, Rp4.500 × 10 = Rp45.000. Cek dengan cara lain. Delapan map berharga Rp36.000 dan dua map lagi Rp9.000.'],
 ['TWK','Dalam musyawarah warga, dua usulan berbeda mendapat dukungan sama. Apa langkah yang paling sesuai dengan semangat musyawarah?',['Membubarkan rapat','Menyerahkan keputusan kepada satu pihak','Mencari titik temu dengan mendengar alasan kedua pihak','Menghapus satu usulan tanpa diskusi','Mengabaikan peserta yang tidak setuju'],[0,0,5,0,0],'Dukungan sama kuat berarti hitungan suara belum memberi jalan keluar. Dengarkan alasan kedua pihak untuk menemukan kebutuhan bersama yang bisa dijadikan dasar usulan baru.'],
 ['TKP','Seorang warga meminta penjelasan ulang tentang berkas yang kurang. Bagaimana Anda merespons?',['Memintanya pulang tanpa penjelasan','Menunjuk papan informasi','Menjelaskan berkas yang kurang dan memastikan ia paham','Membacakan daftar umum','Menuliskan persyaratan yang kurang'],[1,2,5,3,4],'Penjelasan yang spesifik dan pemeriksaan pemahaman mengurangi kunjungan berulang.'],
 ['TIU','Jika 30% dari suatu bilangan adalah 54, berapa bilangan itu?',['120','150','160','180','200'],[0,0,0,5,0],'Jika 30% bernilai 54, maka 10% bernilai 54 ÷ 3 = 18. Sepuluh kali nilai itu memberi 100%, yaitu 180. Periksa dengan menghitung 0,3 × 180 = 54.'],
 ['TWK','Kegiatan yang menunjukkan persatuan di lingkungan majemuk adalah …',['Bekerja bersama lintas kelompok untuk membersihkan fasilitas umum','Membatasi rapat berdasarkan suku','Mendahulukan kerabat','Mengucilkan pendatang','Melarang kegiatan kelompok lain'],[5,0,0,0,0],'Perhatikan siapa yang ikut dan siapa yang memperoleh manfaat. Warga lintas kelompok bekerja bersama membersihkan fasilitas yang digunakan semua orang. Itulah wujud persatuan dalam kegiatan sehari-hari.'],
 ['TKP','Rekan menemukan kesalahan angka sebelum laporan tim dikirim. Apa tindakan Anda?',['Mengirim dahulu','Menyalahkan penyusun','Meminta rekan mengecek sendiri','Mengecek bersama sumber angka, memperbaiki, dan mencatat revisi','Memperbaiki angka setelah memeriksa sumber'],[1,2,3,5,4],'Verifikasi bersama dan pencatatan perubahan membantu menjaga keakuratan dan akuntabilitas.']
].map((q,i)=>({id:'s'+i,t:q[0],q:q[1],a:q[2],w:q[3],why:q[4]}))}
function laPracticeStats_(items,answers){
 const stats={};
 items.forEach((q,i)=>{
  const s=stats[q.t]||(stats[q.t]={attempted:0,blank:0,miss:0,points:0});
  const a=answers[i];
  if(!Number.isInteger(a)||a<0||a>=q.w.length){s.blank++;return}
  s.attempted++;s.points+=q.w[a];if(q.w[a]<5)s.miss++;
 });
 return stats;
}
function laScore_(qs,a){const scores={TIU:0,TWK:0,TKP:0};let total=0;qs.forEach((q,i)=>{let v=q.w[a[i]]||0;scores[q.t]+=v;total+=v});return {scores,total}}
function laPortal(action,input,session){
 if(!['backupStore','prepareStore','ownerOverview','ownerNote','schoolDesk','programRead','programChoose','programFinish','read','studyGoal','group','question','pack','member','schedule','cancel','order','approveStatic','repeat','start','review','answer','finish'].includes(action))throw Error('Perintah tidak tersedia.');
 const me=laAccess_(session);if(!me)return {loginNeeded:true};
 const admin=laIsOwner_(me,laWho_()),lock=LockService.getScriptLock();
 const maintenance=['backupStore','prepareStore'].includes(action);if(maintenance&&!admin)throw Error('Akses khusus pemilik.');
 const ownerAction=action==='ownerOverview'||action==='ownerNote';if(ownerAction&&!admin)throw Error('Akses khusus pemilik.');
 const mode='STATIC';if(action==='approveStatic'&&!admin)throw Error('Hanya pemilik dapat mengonfirmasi pembayaran.');
 const readOnly=['read','programRead','ownerOverview'].includes(action)&&PropertiesService.getScriptProperties().getProperty(laStoreKey_());
 if(!readOnly)lock.waitLock(12000);
 try{
 const db=laDb_(admin),sheet=db.getSheetByName('Portal');if(!sheet)throw Error('Tabel portal tidak tersedia.');
 if(maintenance){laPrepareStore_(db,sheet,action);return {ops:laOpsStatus_()}}
 // Cache hanya nomor baris. Isi jawaban selalu dibaca dari Sheets dan identitas diperiksa kembali.
 const shortRead=['answer','review','finish','repeat'].includes(action)&&input&&input.id==='self-free10';
 const cache=CacheService.getScriptCache(),attemptId=(input&&input.id||'')+'|'+me;
 const cacheKey='la3:'+LA2_STAGE_+':'+Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,attemptId));
 let rows=null;
 if(shortRead){let n=Number(cache.get(cacheKey));if(n>=2){const [kind,id,json]=sheet.getRange(n,1,1,3).getValues()[0];if(kind==='attempt'&&id===attemptId){let data=JSON.parse(json);if(data.who===me&&data.id===id&&data.h===input.id)rows=[{kind,id,data,row:n}]}}}
 const profileCache='laprofile:'+LA2_STAGE_+':'+Utilities.base64EncodeWebSafe(Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,me));
 if(rows){
  const n=Number(cache.get(profileCache));
  if(n>=2){const [kind,id,json]=sheet.getRange(n,1,1,3).getValues()[0];if(kind==='programProfile'&&id==='program|'+me)rows.push({kind,id,row:n,data:JSON.parse(json)});else rows=null}else rows=null;
 }
 if(action==='programRead'){
  const n=Number(cache.get(profileCache));
  if(Number.isSafeInteger(n)&&n>=2&&n<=sheet.getMaxRows()){
   const [kind,id,json]=sheet.getRange(n,1,1,3).getValues()[0];
   if(kind==='programProfile'&&id==='program|'+me){const data=JSON.parse(json);if(data.id===id&&data.program==='cpns')return {route:'cpns',owner:admin}}
  }
 }
 if(!rows)rows=sheet.getDataRange().getValues().slice(1).map(([kind,id,data],i)=>({kind,id,data:JSON.parse(data),row:i+2}));
 const idx=laPortalIndex_(rows),list=idx.list,find=idx.find;
 const now=Date.now(),uid=()=>Utilities.getUuid(),d=input||{};
 function ok(x,m){if(!x)throw Error(m||'Akses ditolak.')}
 function put(k,x){ok(!readOnly&&lock.hasLock(),'Muat ulang sebelum menyimpan.');let r=idx.row(k,x.id),j=JSON.stringify(x);ok(j.length<45000,'Ukuran data melebihi batas.');if(!r){ok(!shortRead,'Muat ulang sesi latihan.');r={kind:k,id:x.id,row:rows.length+2};rows.push(r);idx.add(r)}r.data=x;sheet.getRange(r.row,1,1,4).setValues([[k,x.id,j,new Date()]]);return x}
 const profileId='program|'+me;
 const profileRow=rows.find(x=>x.kind==='programProfile'&&x.id===profileId);if(profileRow&&!shortRead&&me.length<220)cache.put(profileCache,String(profileRow.row),7200);
 let profile=find('programProfile',profileId);
 if(action==='schoolDesk'){
  ok(profile&&profile.program==='school','Buka program Sekolah terlebih dahulu.');
  return laSchoolDesk_({me,admin,profile,list,find,put,d,uid,ok});
 }
 if(action==='programChoose'){
  const code=String(d.code||'');
  ok((d.program==='cpns'&&code==='')||(d.program==='pppk'&&['guru','teknis','kesehatan'].includes(code))||(d.program==='school'&&/^(?:[1-9]|1[0-2])$/.test(code)),'Program tidak tersedia.');
  profile=put('programProfile',{id:profileId,program:d.program,code});
 }
 if(['programRead','programChoose','programFinish'].includes(action)){
  if(action==='programFinish')ok(profile&&profile.program!=='cpns','Program berubah. Muat ulang halaman.');
  return {...laProgramView_(profile,find,put,action,d),owner:admin};
 }
 if(!ownerAction&&(!profile||profile.program!=='cpns'))return {programChanged:true};
 const str=(v,len=90)=>{ok(typeof v==='string'&&v.trim()&&v.length<=len,'Isi formulir belum lengkap atau terlalu panjang.');return v.trim()};
 const mail=v=>{let e=str(v,180).toLowerCase();ok(/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(e),'Email tidak valid.');return e};
 const own=g=>laOwnGroup_(g,me,admin),member=(g,e)=>g&&g.members.includes(e),groups=list('group'),leader=admin||groups.some(own);
 const freeBank=[{"id":"FREE10_0","t":"TIU","q":"Unit A menyelesaikan 72 dari 90 berkas. Unit B menyelesaikan 84 dari 120 berkas. Berapa selisih tingkat penyelesaian kedua unit?","a":["B unggul 12 poin persentase","B unggul 10 poin persentase","Kedua unit setara","A unggul 10 poin persentase","A unggul 12 poin persentase"],"w":[0,0,0,5,0],"why":"A mencapai 80% dan B mencapai 70%. Selisihnya 10 poin persentase. Ubah dulu masing-masing pecahan ke persen. Untuk membandingkan dua persentase, kurangkan nilainya."},{"id":"FREE10_1","t":"TWK","q":"Sebuah forum desa mengumumkan bahwa semua warga boleh menyampaikan pendapat. Namun, formulir usulan hanya tersedia lewat aplikasi yang sulit diakses sebagian warga. Apa perbaikan paling sesuai dengan tujuan forum?","a":["Perpanjang batas pengiriman lewat aplikasi","Sediakan jalur luring dengan kriteria penilaian sama","Tambahkan pengumuman di lebih banyak grup digital","Dahulukan usulan yang masuk paling awal","Minta setiap kepala keluarga memilih satu usulan"],"w":[0,5,0,0,0],"why":"Warga mendapat cara lain untuk menyampaikan usulan dengan standar yang setara. Pisahkan aturan yang berlaku sama dari kesempatan nyata untuk menggunakan hak tersebut."},{"id":"FREE10_2","t":"TKP","q":"Dua unit menunggu laporan yang sama. Anda menemukan angka yang tidak konsisten menjelang waktu pengiriman. Apa respons paling tepat?","a":["Tahan laporan sambil menunggu rapat mingguan","Pilih angka dari berkas yang tersimpan paling akhir","Beri tahu kedua unit dan verifikasi selisih dengan pemilik data","Kirim dulu lalu lakukan koreksi bila ada yang bertanya","Minta rekan memeriksa ulang sebelum laporan dibagikan"],"w":[3,2,5,1,4],"why":"Penerima mengetahui kendala dan sumber selisih diperiksa sebelum angka dipakai. Bandingkan dua sisi keputusan, yaitu akurasi data dan tanggung jawab kepada pengguna laporan."},{"id":"FREE10_3","t":"TIU","q":"Jika 5 buku seharga Rp60.000, berapa harga 8 buku dengan harga satuan yang sama?","a":["Rp84.000","Rp90.000","Rp96.000","Rp100.000","Rp108.000"],"w":[0,0,5,0,0],"why":"Satu buku seharga Rp12.000. Delapan buku berharga 8 × Rp12.000 = Rp96.000."},{"id":"FREE10_4","t":"TWK","q":"Dalam rapat kelas, semua anggota memperoleh kesempatan yang sama untuk berbicara. Tindakan mana yang paling mendukung musyawarah?","a":["Menolak pendapat yang berbeda","Membatasi pembicara pada ketua","Mengakhiri rapat tanpa keputusan","Membahas alasan setiap usulan sebelum mencapai kesepakatan","Mengikuti anggota yang paling senior"],"w":[0,0,0,5,0],"why":"Musyawarah memberi ruang bagi peserta untuk mempertimbangkan alasan sebelum mengambil keputusan bersama."},{"id":"FREE10_5","t":"TKP","q":"Rekan baru kesulitan memakai aplikasi layanan. Kamu sudah selesai dengan tugasmu. Apa tindakan yang paling membantu?","a":["Menyuruhnya mencari sendiri","Mengambil alih semua pekerjaannya","Menunjukkan langkahnya lalu mendampingi ia mencoba","Mengabaikannya","Menunggu sampai pekerjaan tertunda"],"w":[3,4,5,2,1],"why":"Pendampingan memberi kesempatan kepada rekan untuk berlatih dan bekerja mandiri."},{"id":"FREE10_6","t":"TIU","q":"Berapakah 15% dari 240?","a":["24","30","32","36","42"],"w":[0,0,0,5,0],"why":"10% dari 240 adalah 24 dan 5% adalah 12. Jumlahnya 36."},{"id":"FREE10_7","t":"TWK","q":"Kegiatan mana yang paling mencerminkan persatuan dalam keberagaman?","a":["Membatasi kerja bakti untuk satu kelompok","Membagi tugas berdasarkan kesediaan warga dari berbagai latar belakang","Mengabaikan usulan warga pendatang","Memisahkan kelompok menurut asal daerah","Memilih anggota berdasarkan hubungan keluarga"],"w":[0,5,0,0,0],"why":"Kerja bersama lintas kelompok untuk tujuan bersama memperkuat persatuan."},{"id":"FREE10_8","t":"TKP","q":"Antrean layanan memanjang karena gangguan sistem. Apa langkah awal yang paling tepat?","a":["Menutup meja tanpa keterangan","Meminta semua warga menunggu tanpa informasi","Menjanjikan waktu pulih yang belum diketahui","Melayani kenalan terlebih dahulu","Menjelaskan kendala, menjaga urutan antrean dan memeriksa alternatif layanan"],"w":[2,3,4,1,5],"why":"Informasi yang jujur, antrean yang tertib dan alternatif layanan membantu warga di tengah gangguan."},{"id":"FREE10_9","t":"TIU","q":"Semua arsip yang disahkan diberi nomor. Berkas X belum diberi nomor. Mana simpulan yang pasti benar?","a":["Berkas X telah disahkan","Berkas X belum disahkan","Berkas X hilang","Semua berkas belum disahkan","Semua berkas bernomor telah disahkan"],"w":[0,5,0,0,0],"why":"Pengesahan mengharuskan adanya nomor. Tanpa nomor, berkas X belum disahkan."}];
 const maxBank=[{"id":"MAX01_0","t":"TIU","topic":"Produktivitas","q":"Enam petugas memeriksa 270 berkas dalam 3 jam. Setelah satu jam, dua petugas pindah tugas. Berapa jam total untuk menyelesaikan 270 berkas jika laju tiap orang sama?","a":["3","3,5","4","4,5","5"],"w":[0,0,5,0,0],"why":"Setiap petugas menyelesaikan 15 berkas per jam. Jam pertama menghasilkan 90. Empat petugas menyelesaikan sisa 180 dalam 3 jam. Totalnya 4 jam."},{"id":"MAX01_1","t":"TIU","topic":"Rata-rata gabungan","q":"Rata-rata nilai 12 peserta adalah 76. Setelah 8 peserta lain bergabung, rata-rata menjadi 80. Berapa rata-rata delapan peserta baru?","a":["82","84","85","86","88"],"w":[0,0,0,5,0],"why":"Jumlah nilai awal 12 × 76 = 912. Jumlah akhir 20 × 80 = 1.600. Selisih 688 dibagi 8 menghasilkan 86."},{"id":"MAX01_2","t":"TIU","topic":"Persentase","q":"Setelah kenaikan 20% dan potongan 15% dari harga baru, harga akhir Rp306.000. Berapa harga awal?","a":["Rp290.000","Rp300.000","Rp305.000","Rp310.000","Rp320.000"],"w":[0,5,0,0,0],"why":"Faktor akhirnya 1,20 × 0,85 = 1,02. Harga awal Rp306.000 ÷ 1,02 = Rp300.000. Persentase memakai dasar harga berbeda."},{"id":"MAX01_3","t":"TIU","topic":"Kecepatan","q":"Bus menempuh 120 km dengan laju 60 km/jam lalu kembali di rute sama dengan laju 40 km/jam. Berapa kecepatan rata-rata seluruh perjalanan tanpa berhenti, dalam km/jam?","a":["44","45","46","48","50"],"w":[0,0,0,5,0],"why":"Total jarak 240 km dan waktu 2 + 3 = 5 jam. Bagi 240 dengan 5. Rata-rata biasa 50 keliru karena waktu tempuh berbeda."},{"id":"MAX01_4","t":"TIU","topic":"Perbandingan","q":"Perbandingan jumlah map merah dan biru 3 : 5. Setelah ditambah 12 map merah, perbandingannya menjadi 9 : 10. Berapa jumlah awal kedua warna?","a":["64","72","80","88","96"],"w":[5,0,0,0,0],"why":"Samakan bagian biru menjadi 10. Rasio awal 6 : 10 berubah ke 9 : 10. Selisih 3 bagian bernilai 12, maka 16 bagian awal bernilai 64."},{"id":"MAX01_5","t":"TIU","topic":"Himpunan","q":"Dari 80 peserta, 48 mengikuti kelas A, 42 mengikuti kelas B, dan 14 tidak mengikuti kelas mana pun. Berapa yang mengikuti tepat satu kelas?","a":["24","32","38","40","42"],"w":[0,0,0,0,5],"why":"Ada 66 peserta di gabungan kelas. Irisan 48 + 42 − 66 = 24 orang. Tepat satu kelas berarti 66 − 24 = 42 orang."},{"id":"MAX01_6","t":"TIU","topic":"Pola bilangan","q":"Deret 4, 9, 19, 39, 79, … mengikuti aturan yang sama setiap langkah berupa perkalian lalu penambahan tetap. Berapa bilangan berikutnya?","a":["149","157","159","161","169"],"w":[0,0,5,0,0],"why":"Setiap suku dikalikan dua lalu ditambah satu. Uji pada 19 × 2 + 1 = 39, lalu 79 × 2 + 1 = 159."},{"id":"MAX01_7","t":"TIU","topic":"Peluang","q":"Kotak berisi 4 kartu hijau dan 6 putih. Dua kartu diambil acak tanpa pengembalian. Berapa peluang keduanya hijau?","a":["2/15","4/25","1/5","4/15","2/5"],"w":[5,0,0,0,0],"why":"Peluang pertama 4/10. Setelah satu hijau diambil, tersisa 3 hijau dari 9 kartu. Kalikan 4/10 × 3/9 = 2/15."},{"id":"MAX01_8","t":"TIU","topic":"Aljabar","q":"Dua buku dan tiga pena berharga Rp39.000. Tiga buku dan dua pena berharga Rp46.000. Berapa harga satu buku dan satu pena?","a":["Rp14.000","Rp15.000","Rp16.000","Rp16.500","Rp17.000"],"w":[0,0,0,0,5],"why":"Jumlahkan kedua persamaan. Lima buku dan lima pena bernilai Rp85.000. Satu pasangan harganya Rp17.000."},{"id":"MAX01_9","t":"TIU","topic":"Laju kerja","q":"Pompa A mengisi bak kosong dalam 6 jam dan B dalam 4 jam. Keduanya bekerja bersama 2 jam lalu B dimatikan. Berapa menit tambahan yang dibutuhkan A?","a":["30","60","75","90","120"],"w":[0,5,0,0,0],"why":"Dalam dua jam terisi 2 × (1/6 + 1/4) = 5/6 bak. A mengisi sisa 1/6 dalam 1 jam atau 60 menit."},{"id":"MAX01_10","t":"TIU","topic":"Urutan","q":"Empat orang hadir pada waktu berbeda. Nia tiba sebelum Eko, Rudi setelah Eko, dan Lina di antara Nia dan Eko. Siapa yang tiba ketiga?","a":["Nia","Lina","Rudi","Eko","Tidak dapat ditentukan"],"w":[0,0,0,5,0],"why":"Urutkan hubungan yang paling ketat dahulu. Nia, Lina, Eko, lalu Rudi. Posisi ketiga ditempati Eko."},{"id":"MAX01_11","t":"TIU","topic":"Implikasi","q":"Jika arsip dipindai, maka salinan digital tersedia. Jika salinan digital tersedia, maka kode akses dibuat. Kode akses untuk arsip X belum dibuat. Apa yang pasti benar?","a":["Arsip X hilang","Arsip X belum dipindai","Arsip X rusak","Arsip X sudah dipindai","Kode akses terhapus"],"w":[0,5,0,0,0],"why":"Tanpa kode, salinan digital belum tersedia menurut aturan kedua. Aturan pertama kemudian memastikan arsip X belum dipindai."},{"id":"MAX01_12","t":"TIU","topic":"Penalaran kelompok","q":"Semua anggota tim P mengikuti pelatihan. Tidak seorang pun yang mengikuti pelatihan bertugas malam ini. Sebagian auditor adalah anggota tim P. Apa simpulan yang pasti?","a":["Semua auditor libur","Semua peserta pelatihan auditor","Tidak ada auditor dalam tim P","Semua petugas malam auditor","Sebagian auditor tidak bertugas malam ini"],"w":[0,0,0,0,5],"why":"Pilih auditor yang menjadi anggota P. Ia mengikuti pelatihan sehingga tidak bertugas malam ini. Informasi ini tidak mencakup seluruh auditor."},{"id":"MAX01_13","t":"TIU","topic":"Syarat perlu","q":"Ruang arsip hanya boleh dimasuki pemegang kartu aktif. Raka memegang kartu aktif. Berdasarkan informasi itu saja, apa yang diketahui?","a":["Raka sudah masuk","Raka pasti ditolak","Raka memenuhi syarat kartu, izin lain belum diketahui","Semua pemegang kartu sudah masuk","Raka petugas arsip"],"w":[0,0,5,0,0],"why":"Kartu aktif adalah syarat perlu. Aturan itu belum menjamin setiap pemegang kartu dapat masuk atau telah masuk."},{"id":"MAX01_14","t":"TIU","topic":"Penempatan","q":"A, B, C, dan D duduk berjajar. B tepat di kanan A. D berada di ujung kiri. C tidak bersebelahan dengan D. Siapa di ujung kanan?","a":["C","A","B","D","Tidak pasti"],"w":[5,0,0,0,0],"why":"Posisi kedua tidak bisa diisi C. B perlu A di kirinya sehingga B juga tidak bisa di posisi kedua. Urutan satu-satunya D, A, B, C."},{"id":"MAX01_15","t":"TIU","topic":"Evaluasi data","q":"Jumlah keluhan turun dari 40 menjadi 30 saat jumlah transaksi turun dari 2.000 menjadi 1.000. Apa simpulan yang paling tepat?","a":["Mutu layanan pasti naik","Rasio keluhan tetap","Rasio keluhan turun satu poin persentase","Rasio keluhan naik satu poin persentase","Keluhan naik 25%"],"w":[0,0,0,5,0],"why":"Rasio awal 40/2.000 = 2%, lalu 30/1.000 = 3%. Jumlah keluhan turun, tetapi proporsinya naik satu poin persentase."},{"id":"MAX01_16","t":"TIU","topic":"Jadwal","q":"Lima rapat A sampai E mengisi Senin hingga Jumat, satu rapat per hari. A hari Selasa, B tepat setelah A, C hari Jumat, dan D sebelum E. Kapan E?","a":["Senin","Selasa","Rabu","Kamis","Jumat"],"w":[0,0,0,5,0],"why":"Rapat A dan B memakai Selasa dan Rabu. C hari Jumat. Tersisa Senin dan Kamis. D lebih dulu sehingga E hari Kamis."},{"id":"MAX01_17","t":"TIU","topic":"Kekuatan bukti","q":"Sebuah kantor mengklaim sistem baru mempercepat layanan karena rata-rata waktu tunggu turun. Informasi mana paling penting untuk menilai apakah sistem baru penyebabnya?","a":["Warna logo baru","Jumlah poster kantor","Perubahan jumlah petugas dan volume pemohon pada kedua periode","Nama pengembang","Ukuran layar antrean"],"w":[0,0,5,0,0],"why":"Penambahan petugas atau penurunan jumlah pemohon dapat memperpendek antrean. Periksa faktor pembanding tersebut sebelum menarik simpulan sebab akibat."},{"id":"MAX01_18","t":"TIU","topic":"Negasi","q":"Apa negasi tepat dari pernyataan “Semua laporan sudah diperiksa dan disetujui”?","a":["Semua laporan ditolak","Ada laporan yang belum diperiksa atau belum disetujui","Tidak ada laporan yang diperiksa","Ada laporan yang sudah disetujui","Semua laporan belum disetujui"],"w":[0,5,0,0,0],"why":"Untuk membantah semua, cukup satu contoh. Pada contoh itu setidaknya satu syarat gagal, yaitu belum diperiksa atau belum disetujui."},{"id":"MAX01_19","t":"TIU","topic":"Pilihan bersyarat","q":"Tim harus memilih tepat dua dari K, L, M, N. Jika K dipilih, L wajib dipilih. L dan M tidak boleh bersama. Jika M dipilih, siapa yang harus mendampinginya?","a":["N","K","L","K atau L","Tidak ada pilihan"],"w":[5,0,0,0,0],"why":"M menyingkirkan L. K juga tidak dapat dipilih karena mensyaratkan L. Tersisa N sebagai satu-satunya pasangan."}];
 const nvBank=[{"id":"NV01_0","t":"TIU","topic":"Perbandingan","q":"Empat mesin identik menghasilkan 360 label dalam 3 jam. Jika laju tetap, berapa label yang dibuat 6 mesin dalam 5 jam?","a":["540","600","720","900","1.080"],"w":[0,0,0,5,0],"why":"Empat mesin selama tiga jam berarti 12 jam mesin. Setiap jam mesin menghasilkan 360 ÷ 12 = 30 label. Enam mesin selama lima jam menghasilkan 30 × 30 = 900 label."},{"id":"NV01_1","t":"TIU","topic":"Persentase bertingkat","q":"Harga tas Rp250.000 didiskon 20%, lalu didiskon lagi 10% dari harga setelah diskon pertama. Berapa yang dibayar?","a":["Rp175.000","Rp180.000","Rp185.000","Rp195.000","Rp200.000"],"w":[0,5,0,0,0],"why":"Diskon pertama menyisakan 80% × Rp250.000 = Rp200.000. Diskon berikutnya sebesar Rp20.000. Menjumlahkan kedua persen langsung keliru karena dasar perhitungannya berubah."},{"id":"NV01_2","t":"TIU","topic":"Rata-rata gabungan","q":"Rata-rata nilai 12 peserta adalah 75. Delapan peserta lain rata-rata 85. Berapa rata-rata semua peserta?","a":["78","80","81","82","79"],"w":[0,0,0,0,5],"why":"Jumlah nilai kedua kelompok adalah 12 × 75 + 8 × 85 = 1.580. Bagi dengan 20 peserta sehingga diperoleh 79. Nilai 80 hanya tepat jika kedua kelompok sama besar."},{"id":"NV01_3","t":"TIU","topic":"Kecepatan rata-rata","q":"Pengantar menempuh 60 km dengan kecepatan 40 km/jam dan kembali lewat rute yang sama dengan 60 km/jam. Tanpa berhenti, berapa kecepatan rata-rata pulang pergi?","a":["48 km/jam","45 km/jam","50 km/jam","52 km/jam","54 km/jam"],"w":[5,0,0,0,0],"why":"Waktu pergi 60 ÷ 40 = 1,5 jam dan waktu pulang 1 jam. Jarak 120 km dibagi 2,5 jam menghasilkan 48 km/jam. Kedua perjalanan memerlukan waktu berbeda."},{"id":"NV01_4","t":"TIU","topic":"Deret selisih","q":"Selisih antarsuku naik dengan jumlah tetap. Lengkapi deret 7, 11, 18, 28, 41, …","a":["54","55","57","58","60"],"w":[0,0,5,0,0],"why":"Selisihnya berturut-turut 4, 7, 10, 13. Setiap selisih bertambah 3, sehingga selisih berikutnya 16. Tambahkan ke suku terakhir untuk memperoleh 41 + 16 = 57."},{"id":"NV01_5","t":"TIU","topic":"Kerja bersama","q":"A dapat memeriksa seluruh arsip dalam 6 jam dan B dalam 12 jam. Jika mereka bekerja bersama dengan laju tetap tanpa tumpang tindih, berapa jam diperlukan?","a":["3","4","5","8","9"],"w":[0,5,0,0,0],"why":"Dalam satu jam A menyelesaikan 1/6 dan B menyelesaikan 1/12 pekerjaan. Jumlahnya 3/12 atau 1/4 pekerjaan per jam. Satu pekerjaan penuh membutuhkan empat jam."},{"id":"NV01_6","t":"TIU","topic":"Pecahan bertahap","q":"Sebanyak 2/5 koleksi buku dipinjam. Kemudian 1/3 dari buku yang tersisa dipindahkan. Jika masih ada 96 buku di rak, berapa jumlah semula?","a":["160","180","200","210","240"],"w":[0,0,0,0,5],"why":"Sesudah peminjaman tersisa 3/5 koleksi. Yang tetap di rak adalah 2/3 × 3/5 = 2/5 dari jumlah semula. Jadi jumlah semula 96 × 5 ÷ 2 = 240 buku."},{"id":"NV01_7","t":"TIU","topic":"Rasio","q":"Jumlah berkas A dan B semula berbanding 3 : 5. Setelah A menerima 12 berkas tambahan dan B tetap, rasionya 3 : 4. Berapa berkas B?","a":["80","60","72","90","100"],"w":[5,0,0,0,0],"why":"Misalkan A = 3x dan B = 5x. Kalikan silang (3x + 12)/(5x) = 3/4 sehingga 12x + 48 = 15x. Diperoleh x = 16 dan B = 5 × 16 = 80."},{"id":"NV01_8","t":"TIU","topic":"Sistem persamaan","q":"Harga 2 buku dan 3 pena Rp31.000. Harga 2 buku dan 1 pena Rp21.000. Berapa harga 3 buku dan 2 pena?","a":["Rp29.000","Rp31.000","Rp32.000","Rp34.000","Rp36.000"],"w":[0,0,0,5,0],"why":"Selisih Rp10.000 merupakan harga dua pena. Satu pena Rp5.000 sehingga dua buku Rp16.000. Tiga buku seharga Rp24.000 ditambah dua pena Rp10.000 menghasilkan Rp34.000."},{"id":"NV01_9","t":"TIU","topic":"Evaluasi data","q":"Bulan lalu 90 dari 120 aduan selesai. Bulan ini 126 dari 150 aduan selesai. Berapa kenaikan tingkat penyelesaian dalam poin persentase?","a":["6","8","9","12","36"],"w":[0,0,5,0,0],"why":"Bulan lalu 90/120 = 75%, sedangkan bulan ini 126/150 = 84%. Selisihnya 9 poin persentase. Angka 36 menunjukkan tambahan jumlah aduan yang selesai."},{"id":"NV01_10","t":"TIU","topic":"Analogi fungsi","q":"Kompas membantu menentukan arah. Alat mana yang berhubungan dengan tekanan udara melalui fungsi yang setara?","a":["Higrometer","Anemometer","Termometer","Altimeter","Barometer"],"w":[0,0,0,0,5],"why":"Hubungan yang dicari adalah alat dengan besaran yang ditunjukkannya. Barometer menunjukkan tekanan udara. Anemometer mengukur kecepatan angin dan higrometer mengukur kelembapan."},{"id":"NV01_11","t":"TIU","topic":"Analogi proses","q":"Benang diolah menjadi kain sebagaimana tanah liat diolah menjadi …","a":["Tungku","Pemahat","Gerabah","Cetakan","Pewarna"],"w":[0,0,5,0,0],"why":"Tentukan bahan awal dan barang hasil olahan. Tanah liat menjadi gerabah. Tungku dan cetakan membantu pembuatan benda itu sehingga perannya berbeda dari kain."},{"id":"NV01_12","t":"TIU","topic":"Silogisme","q":"Semua petugas loket mengikuti pelatihan. Sebagian petugas loket bekerja malam. Simpulan mana yang pasti benar?","a":["Sebagian peserta pelatihan bekerja malam","Semua pekerja malam petugas loket","Setiap peserta pelatihan bekerja malam","Tidak ada petugas loket yang bekerja siang","Semua peserta pelatihan petugas loket"],"w":[5,0,0,0,0],"why":"Ambil petugas loket yang bekerja malam. Karena semua petugas loket mengikuti pelatihan, kelompok kecil ini pasti termasuk peserta pelatihan. Tidak ada informasi bahwa seluruh peserta berasal dari loket."},{"id":"NV01_13","t":"TIU","topic":"Implikasi","q":"Jika laporan diterima sistem, nomor bukti terbit. Nomor bukti laporan R belum terbit. Dengan aturan tersebut tanpa pengecualian, apa yang pasti benar?","a":["R pasti ditolak permanen","R sudah diterima","R harus dicetak","R belum diterima sistem","R dikirim dua kali"],"w":[0,0,0,5,0],"why":"Jika R sudah diterima, nomor bukti harus ada. Karena nomor belum terbit, syarat diterima belum terpenuhi. Penyebabnya tidak diketahui sehingga penolakan permanen tidak dapat disimpulkan."},{"id":"NV01_14","t":"TIU","topic":"Urutan","q":"Rani tampil sebelum Sita. Tono tampil sesudah Sita dan sebelum Umar. Jika setiap orang tampil sekali, siapa yang tampil kedua?","a":["Rani","Sita","Tono","Umar","Tidak dapat ditentukan"],"w":[0,5,0,0,0],"why":"Gabungkan petunjuk menjadi satu urutan. Rani mendahului Sita, kemudian Tono dan terakhir Umar. Karena hanya ada empat orang, posisi kedua harus ditempati Sita."},{"id":"NV01_15","t":"TIU","topic":"Makna kontekstual","q":"Dalam kalimat “Tim menyaring usulan sebelum rapat pleno”, kata menyaring paling dekat maknanya dengan …","a":["Membacakan","Menggandakan","Menyeleksi","Menyetujui","Mengarsipkan"],"w":[0,0,5,0,0],"why":"Objeknya adalah usulan. Dalam konteks persiapan rapat, menyaring berarti memilih usulan menurut kriteria. Seleksi awal belum berarti usulan telah disetujui."},{"id":"NV01_16","t":"TIU","topic":"Batas kesimpulan","q":"Setelah jam buka perpustakaan diperpanjang, kunjungan sore meningkat. Pada minggu yang sama sekolah juga mengadakan lomba membaca. Kesimpulan paling didukung adalah …","a":["Lomba satu-satunya penyebab","Perpanjangan jam pasti sia-sia","Semua peserta lomba datang sore","Kunjungan pagi pasti turun","Kunjungan sore naik, tetapi pengaruh masing-masing perubahan belum terpisah"],"w":[0,0,0,0,5],"why":"Dua perubahan berlangsung pada minggu yang sama. Kenaikan kunjungan dapat dilaporkan, tetapi kita memerlukan pembanding untuk memisahkan kontribusi lomba dan jam buka."},{"id":"NV01_17","t":"TIU","topic":"Gagasan utama","q":"Desa memasang penampung air hujan. Warga memperbaiki saluran bocor dan memakai kembali air bilasan untuk menyiram tanaman. Apa gagasan utama paragraf?","a":["Cara memasang saluran","Upaya warga menghemat dan memanfaatkan air","Biaya tangki air","Perubahan musim tanam","Kewajiban menyiram tanaman"],"w":[0,5,0,0,0],"why":"Cari gagasan yang mencakup ketiga tindakan. Menampung hujan, memperbaiki kebocoran, dan memakai air kembali merupakan contoh pengelolaan air yang hemat. Pilihan tentang saluran hanya mencakup satu rincian."},{"id":"NV01_18","t":"TIU","topic":"Penalaran himpunan","q":"Tidak ada dokumen rahasia yang dipajang. Sebagian laporan audit dipajang. Pernyataan yang pasti benar adalah …","a":["Seluruh laporan audit terbuka","Semua dokumen terbuka dipajang","Tidak ada laporan yang rahasia","Sebagian laporan audit tidak rahasia","Semua laporan audit rahasia"],"w":[0,0,0,5,0],"why":"Laporan audit yang dipajang pasti berada di luar kelompok dokumen rahasia. Kesimpulan hanya berlaku untuk sebagian laporan yang diketahui dipajang. Laporan lain belum dijelaskan."},{"id":"NV01_19","t":"TIU","topic":"Konsistensi aturan","q":"Setiap peserta memilih tepat satu kelas, pagi atau sore. Kelas pagi hanya untuk peserta yang sudah mengikuti orientasi. Dina terdaftar sebagai peserta dan belum mengikuti orientasi. Di kelas mana Dina terdaftar?","a":["Sore","Pagi","Keduanya","Tidak di kelas mana pun","Tidak dapat ditentukan"],"w":[5,0,0,0,0],"why":"Orientasi merupakan syarat kelas pagi sehingga Dina tidak dapat memilihnya. Semua peserta mengambil tepat satu kelas dari dua pilihan, maka hanya kelas sore yang tersisa."}];
 const figNew=[{"id":"FIG01_0","t":"TIU","topic":"Rotasi berulang","q":"Setiap langkah memutar panah 45° searah jarum jam. Arah apa yang mengikuti ↑, ↗, →, ↘?","a":["↓","↙","←","↑","→"],"w":[5,0,0,0,0],"why":"Dari atas ke kanan diperlukan dua langkah. Dua langkah berikutnya membawa panah dari kanan melalui kanan bawah hingga tepat ke bawah.","feedback":["Dari kanan bawah, satu langkah 45° searah jarum jam berakhir di bawah.","Kiri bawah memerlukan dua langkah lagi dari kanan bawah.","Kiri baru dicapai tiga langkah setelah kanan bawah.","Atas mengulang arah awal sebelum siklus lengkap.","Kanan kembali satu langkah ke belakang."],"fig":["Rotasi berulang",["↑","↗","→","↘","?"]]},{"id":"FIG01_1","t":"TIU","topic":"Cermin mendatar","q":"Cerminkan deret ↗ ↓ ← terhadap garis horizontal di bawahnya. Baca bayangan dari kiri ke kanan.","a":["↖↓→","↘↑→","←↑↘","↘↑←","↗↑←"],"w":[0,0,0,5,0],"why":"Cermin mendatar membalik komponen atas dan bawah. Komponen kiri dan kanan tetap. Panah serong menjadi kanan bawah, panah kedua ke atas dan panah terakhir tetap ke kiri.","feedback":["Ini membalik kiri dan kanan setiap panah, bukan atas dan bawah.","Panah terakhir mendatar sehingga tidak perlu berbalik ke kanan.","Arah tiap panah sudah dicerminkan, tetapi urutan posisinya terbalik.","Komponen vertikal dua panah pertama berbalik. Panah mendatar tetap mengarah ke kiri.","Panah serong juga memiliki komponen vertikal. Ujungnya harus berpindah ke bawah."],"fig":["Cermin mendatar",["↗↓←","?"]]},{"id":"FIG01_2","t":"TIU","topic":"Dua perubahan","q":"Tukar posisi dua simbol lalu balik arah segitiga tanpa mengubah isian. Jika ▲○ menjadi ○▼, bagaimana dengan △●?","a":["●△","▼●","○▽","▽●","●▽"],"w":[0,0,0,0,5],"why":"Kerjakan satu aturan setiap kali. Setelah posisi ditukar, △● menjadi ●△. Balik ujung segitiga ke bawah sambil mempertahankan garis luarnya.","feedback":["Posisi sudah ditukar, tetapi segitiga masih menunjuk ke atas.","Posisi tidak ditukar dan segitiga berubah menjadi penuh.","Segitiga sudah benar, tetapi lingkaran harus tetap penuh.","Segitiga sudah dibalik, namun seharusnya ada di sebelah kanan.","Lingkaran penuh pindah ke kiri dan segitiga kosong menunjuk ke bawah."],"fig":["Dua perubahan",["▲○","○▼"],["△●","?"]]},{"id":"FIG01_3","t":"TIU","topic":"Pergeseran siklik","q":"Satu lingkaran penuh bergeser ke kanan dan kembali ke awal setelah posisi ketiga. Lanjutkan ●○○, ○●○, ○○●, ●○○.","a":["○○●","●○○","○●○","●●○","○○○"],"w":[0,0,5,0,0],"why":"Posisi penuh mengikuti siklus 1, 2, 3. Langkah keempat kembali ke posisi 1 sehingga langkah kelima sama dengan langkah kedua, yaitu tengah.","feedback":["Posisi ketiga masih dua langkah dari posisi pertama.","Ini mengulang langkah keempat tanpa berpindah.","Setelah kembali ke kiri, titik penuh bergerak satu posisi ke tengah.","Aturannya memindahkan satu isian, sehingga jumlah lingkaran penuh tidak bertambah.","Isian penuh tidak hilang ketika siklus dimulai kembali."],"fig":["Pergeseran siklik",["●○○","○●○","○○●","●○○","?"]]},{"id":"FIG01_4","t":"TIU","topic":"Rotasi dan isian","q":"Panah berputar 90° searah jarum jam dan isian berganti setiap langkah. Sesudah ↑○, →●, ↓○, ←●, apa pasangan selanjutnya?","a":["↓○","↑●","→○","↑○","←○"],"w":[0,0,0,5,0],"why":"Lacak kedua unsur secara terpisah. Dari kiri, panah berputar ke atas. Dari penuh, lingkaran kembali kosong. Empat putaran seperempat lingkaran mengembalikan posisi awal.","feedback":["Dari kiri ke bawah berarti berputar ke arah berlawanan.","Panah tepat, tetapi lingkaran tidak berganti isian.","Dari kiri ke kanan diperlukan setengah putaran.","Panah kembali ke atas setelah empat langkah dan lingkaran berubah menjadi kosong.","Isian tepat, tetapi panah masih sama dengan langkah sebelumnya."],"fig":["Rotasi dan isian",["↑○","→●","↓○","←●","?"]]}];
 const bank=laSkd_(),reading=laReading_(),diag=laDiag_(),quick=[{"id":"CEPAT01_1","t":"TWK","topic":"Kesetaraan","q":"Dua warga membawa berkas yang sama lengkapnya. Seorang kerabat pejabat meminta didahulukan. Apa dasar pelayanan yang adil?","a":["Jabatan kerabat","Besarnya sumbangan","Nomor antrean dan aturan prioritas resmi","Kedekatan dengan petugas","Urutan permintaan pejabat"],"w":[0,0,5,0,0],"why":"Aturan antrean berlaku sama bagi semua warga. Prioritas khusus mengikuti kriteria pelayanan yang diumumkan, misalnya kebutuhan aksesibilitas. Hubungan pribadi tidak memberi hak mendahului."},{"id":"CEPAT01_2","t":"TIU","topic":"Persentase bertingkat","q":"Harga sebuah buku naik 20%, lalu turun 20% dari harga baru. Berapa persen harga akhirnya terhadap harga awal?","a":["80%","96%","100%","104%","120%"],"w":[0,5,0,0,0],"why":"Misalkan harga awal Rp100. Setelah naik 20% harganya Rp120. Diskon 20% dari Rp120 adalah Rp24, sehingga tersisa Rp96. Persentase naik dan turun memakai dasar yang berbeda."},{"id":"CEPAT01_3","t":"TKP","topic":"Pelayanan publik","q":"Antrean memanjang saat sistem layanan terhenti. Tersedia prosedur cadangan resmi. Apa respons Anda?","a":["Menunggu tanpa memberi kabar","Meminta warga kembali besok","Mengumumkan gangguan lalu menunggu","Melapor dan memberi pembaruan berkala","Melapor, menjelaskan situasi, lalu menjalankan prosedur cadangan sesuai antrean"],"w":[1,2,3,4,5],"why":"Prosedur cadangan menjaga layanan tetap berjalan dan urutan tetap adil. Pelaporan membantu perbaikan sistem. Memberi kabar saja membantu mengurangi ketidakpastian, tetapi layanan masih tertunda. Bobot ini untuk latihan."}],focus=[{"id":"FOKUS01_0","t":"TWK","topic":"Musyawarah","q":"Dalam rapat desa, dua usulan memiliki biaya sama. Sebagian warga terdampak belum sempat berbicara. Langkah mana yang paling mencerminkan musyawarah?","a":["Menentukan pilihan melalui undian","Mendahulukan usulan ketua","Meminta warga terdampak menyampaikan alasan sebelum menimbang kedua usulan","Langsung menghitung suara peserta yang hadir","Menyerahkan seluruh keputusan kepada bendahara"],"w":[0,0,5,0,0],"why":"Biaya yang sama belum berarti dampaknya sama. Mendengar pihak terdampak memberi peserta rapat informasi untuk mempertimbangkan kepentingan bersama. Pemungutan suara sebelum pembahasan melewatkan informasi itu."},{"id":"FOKUS01_1","t":"TWK","topic":"Bahasa Indonesia","q":"Pilih kalimat efektif untuk pengumuman layanan.","a":["Bagi para pemohon diwajibkan membawa bukti pendaftaran.","Pemohon wajib membawa bukti pendaftaran.","Para pemohon-pemohon wajib membawa bukti pendaftaran.","Pemohon wajib untuk harus membawa bukti pendaftaran.","Kepada pemohon diharapkan agar supaya membawa bukti pendaftaran."],"w":[0,5,0,0,0],"why":"Pemohon adalah subjek yang jelas dan wajib membawa menyatakan kewajiban secara langsung. Pilihan A diawali kata depan sehingga subjek tidak jelas. Pilihan C, D, dan E mengulang penanda jamak atau kewajiban dan tujuan."},{"id":"FOKUS01_2","t":"TIU","topic":"Perbandingan","q":"Rasio buku fiksi dan nonfiksi adalah 3 banding 5. Setelah 12 buku fiksi ditambahkan, jumlah kedua jenis sama. Berapa jumlah buku semula?","a":["24","32","36","48","60"],"w":[0,0,0,5,0],"why":"Selisih 5 − 3 = 2 bagian setara dengan 12 buku. Satu bagian berarti 6 buku. Semula ada 8 bagian, yaitu 8 × 6 = 48 buku. Cek dengan 18 + 12 = 30 buku fiksi dan 30 buku nonfiksi."},{"id":"FOKUS01_3","t":"TIU","topic":"Penalaran logis","q":"Semua berkas yang lolos verifikasi diberi kode. Sebagian berkas berkode belum diarsipkan. Simpulan mana yang pasti benar?","a":["Sebagian berkas yang belum diarsipkan memiliki kode.","Semua berkas berkode lolos verifikasi.","Sebagian berkas yang lolos verifikasi belum diarsipkan.","Tidak ada berkas berkode yang diarsipkan.","Semua berkas yang belum diarsipkan lolos verifikasi."],"w":[5,0,0,0,0],"why":"Premis kedua memastikan ada berkas yang sekaligus berkode dan belum diarsipkan. Status verifikasinya tidak diketahui. Lolos verifikasi menjamin adanya kode, tetapi memiliki kode belum tentu berarti lolos verifikasi."},{"id":"FOKUS01_4","t":"TKP","topic":"Kerja sama","q":"Satu jam sebelum tenggat laporan, rekan menemukan angka yang berbeda di dua tabel. Anda memegang data sumber. Apa yang Anda lakukan?","a":["Mengirim data sumber tanpa penjelasan","Memilih angka yang lebih baru tanpa mengecek sumber","Mencocokkan angka bersama, mencatat koreksi, lalu memberi tahu penyusun laporan","Memeriksa sendiri dan hanya mengubah tabel milik saya","Mengirim hasil pemeriksaan kepada penyusun dan meminta konfirmasi"],"w":[2,1,5,3,4],"why":"Pemeriksaan bersama mengurangi risiko beda versi. Catatan koreksi membantu tim melacak alasan perubahan. Mengirim hasil pemeriksaan tetap membantu, tetapi perlu dipastikan kedua tabel mengikuti koreksi yang sama."},{"id":"FOKUS01_5","t":"TKP","topic":"Pelayanan inklusif","q":"Seorang warga kesulitan membaca formulir digital. Tersedia mode huruf besar dan meja pendampingan. Apa respons Anda?","a":["Meminta warga mengajak keluarga pada hari lain","Menunjukkan meja pendampingan tanpa menanyakan kebutuhannya","Membacakan semua data pribadi dengan suara keras di antrean","Menawarkan mode huruf besar dan menjelaskan cara memakainya","Menanyakan bantuan yang diinginkan, menawarkan tampilan besar atau pendampingan privat, lalu memastikan warga bisa melanjutkan"],"w":[2,3,1,4,5],"why":"Menanyakan kebutuhan memberi warga kendali atas bantuan yang diterima. Tampilan besar dapat cukup bagi sebagian orang. Pendampingan privat menjaga kerahasiaan jika bantuan tambahan diperlukan."}],sets=[{id:'free10',name:'CAT Gratis · 10 soal',minutes:10,price:0,ids:freeBank.map(x=>x.id)},{id:'diag01',name:'Diagnostik · Mulai di sini',minutes:15,price:0,ids:diag.map(q=>q.id)},{id:'cepat01',name:'Pemanasan · 60 detik',minutes:1,price:0,ids:quick.map(q=>q.id)},{id:'fokus01',name:'Latihan fokus · Penalaran dan layanan',minutes:6,price:0,ids:focus.map(q=>q.id)},{id:'baca01',name:'Baca cermat · Bukti dan simpulan',minutes:10,price:0,ids:reading.map(q=>q.id)},{id:'sikap01',name:'TKP · Bandingkan respons',minutes:6,price:0,ids:[0,9,16,24,36].map(i=>'SKD26v1TKP'+i)},{id:'fig01',name:'TIU Figural · Pola dan transformasi',minutes:10,price:0,ids:["SKD26v1TIU30","SKD26v1TIU31","SKD26v1TIU32","SKD26v1TIU33","SKD26v1TIU34","FIG01_0","FIG01_1","FIG01_2","FIG01_3","FIG01_4"]}].concat(laSets_(bank),[{"id":"nv01","name":"TIU Premium · Numerik dan verbal","minutes":25,"price":150000,"ids":["NV01_0","NV01_1","NV01_2","NV01_3","NV01_4","NV01_5","NV01_6","NV01_7","NV01_8","NV01_9","NV01_10","NV01_11","NV01_12","NV01_13","NV01_14","NV01_15","NV01_16","NV01_17","NV01_18","NV01_19"]},{id:'max01',name:'TIU Khusus · Penalaran lanjutan',price:0,minutes:30,ids:maxBank.map(q=>q.id)},{id:'speed05',name:'Tantangan kecepatan · 3 menit',minutes:3,price:0,ids:[maxBank[3],nvBank[12],maxBank[10],nvBank[4],maxBank[15]].map(x=>x.id)}]),questions=laSeed_().concat(list('question'),bank,diag,quick,focus,reading,figNew,nvBank,maxBank,freeBank),packs=[{id:'base',name:'Pemanasan SKD',minutes:6,ids:laSeed_().map(q=>q.id),price:0}].concat(list('pack'),sets);
 if(ownerAction)return laOwnerOverview_({list,find,put,ok,questions,packs,sets,mode,now,d,action});
 const byQ=new Map(questions.map(q=>[q.id,q])),pack=id=>packs.find(p=>p.id===id),qs=p=>p.ids.map(id=>byQ.get(id));
 const matches=laManualMatch_;
 const orders=list('order'),paid=id=>laTierAccess_(id,me,list('order'),pack);
 const allowed=p=>p.id==='free10'||(p.price&&!laMonthly_(p.id)?paid(p.id):paid(laLevel6_(p.id)));
 if(action==='group'){ok(leader);let name=str(d.name),manager=admin&&d.manager?mail(d.manager):me;ok(!groups.some(g=>g.manager===manager&&g.name.toLowerCase()===name.toLowerCase()),'Nama kelompok sudah ada.');put('group',{id:uid(),name,manager,members:[]})}
 if(action==='member'){let g=find('group',d.group);ok(own(g));let email=mail(d.email);// Bekukan daftar pada perubahan anggota pertama setelah jadwal dimulai.
 for(const h of list('schedule'))if(h.group===g.id&&!h.cancel&&h.start<=now&&!h.rosterAtStart)put('schedule',{...h,rosterAtStart:g.members.slice()});
 if(d.remove){ok(!list('schedule').some(h=>!h.cancel&&h.group===g.id&&h.start<=now&&h.end>now&&(h.rosterAtStart||g.members).includes(email)),'Peserta terdaftar pada jadwal yang sedang berlangsung.');g.members=g.members.filter(v=>v!==email)}else if(!member(g,email))g.members.push(email);put('group',g)}
 if(action==='question'){ok(admin);ok(!questions.some(x=>laNormItem_(x.q)===laNormItem_(d.q)),'Teks soal sudah ada. Periksa bank soal CPNS.');ok(/^[0-5](,[0-5]){4}$/.test(str(d.w).replace(/\s/g,'')),'Gunakan lima angka yang dipisahkan koma.');let w=str(d.w).split(',').map(Number),a=str(d.a,1600).split('\n').map(v=>str(v,300));ok(a.length===5&&new Set(a.map(laNormItem_)).size===5&&['TIU','TWK','TKP'].includes(d.t)&&w.length===5&&w.every(Number.isInteger)&&(d.t==='TKP'?[...w].sort().join()==='1,2,3,4,5':[...w].sort().join()==='0,0,0,0,5'),'Butuh 5 opsi unik dan bobot yang sesuai.');put('question',{id:uid(),t:d.t,q:str(d.q,1000),a,w,why:str(d.why,1000)})}
 if(action==='pack'){ok(admin);let ids=d.ids,minutes=Number(d.minutes),price=Number(d.price);ok(Array.isArray(ids)&&ids.length&&ids.length<=110&&new Set(ids).size===ids.length&&ids.every(id=>questions.some(q=>q.id===id))&&Number.isInteger(minutes)&&minutes>0&&minutes<=240&&Number.isInteger(price)&&price>=0&&price<=10000000,'Periksa pilihan soal, durasi, dan harga.');put('pack',{id:uid(),name:str(d.name),minutes,price,ids})}
 if(action==='schedule'){let g=find('group',d.group),p=pack(d.pack);ok(own(g)&&p);let start=Date.parse(d.start+':00+07:00'),end=Date.parse(d.end+':00+07:00');ok(g.members.length&&end>now&&end-start>=p.minutes*60000,'Pastikan ada peserta dan rentang waktu cukup.');ok(!list('schedule').some(h=>h.group===g.id&&h.pack===p.id&&h.start<end&&start<h.end&&!h.cancel),'Jadwal paket ini bertumpang tindih.');put('schedule',{id:uid(),group:g.id,pack:p.id,start,end,name:str(d.name)})}
 if(action==='cancel'){let h=find('schedule',d.id);ok(h&&own(find('group',h.group))&&h.start>now,'Hanya jadwal mendatang yang dapat dibatalkan.');h.cancel=true;put('schedule',h)}
 const rosterFor=h=>h.rosterAtStart||find('group',h.group).members;
 const practice=sets.map(p=>({id:'self-'+p.id,pack:p.id,name:p.name,practice:true,start:0,end:4102444800000}));
 const resolveOrderSchedule=id=>practice.find(x=>x.id===id&&['nv01','max01'].includes(x.pack))||find('schedule',id);
 if(action==='order'){
  ok(d.pack!=='max01','Paket Max sudah digabung ke dalam Premium Rp150.000/bulan. Pilih paket Premium.');
  const p=laOffer_(pack(d.pack),me,orders,now),h=resolveOrderSchedule(d.schedule);
  if(p&&p.id==='nv01'){
   ok(!paid('nv01'),'Akses Premium sudah aktif. Buka Latihan mandiri.');
   ok(!orders.some(o=>laManualMatch_(o)&&o.who===me&&o.pack!==p.id&&['max01','nv01'].includes(o.pack)&&o.status==='Menunggu'&&laLiveOrder_(o,now)),'Ada pesanan lain yang belum selesai. Buka Transaksi sebelum membeli.');
  }
  const plan=laPlanOrder_(me,p,h,orders,now,rosterFor,uid);
  if(plan.create)put('order',plan.order);
 }else if(action==='approveStatic'){
  const o=find('order',d.id),h=o&&resolveOrderSchedule(o.schedule);ok(h&&!h.cancel&&h.pack===o.pack&&h.end>now&&(h.practice||rosterFor(h).includes(o.who)),'Periksa perubahan jadwal sebelum mengesahkan pesanan.');
  const basePack=pack(o.pack);
  const expected=laApprovalPack_(basePack,o,orders,now);
  put('order',laManualApprove_(admin,o,expected,d,orders,now));
 }


























 const eligible=h=>h.practice||rosterFor(h).includes(me),managed=h=>!h.practice&&own(find('group',h.group));
 const all=list('schedule'),mine=h=>find('attempt',h.id+'|'+me);

 if(action==='studyGoal'){
   const target=Number(d.target);ok(Number.isInteger(target)&&target>=1&&target<=practice.length,'Pilih jumlah paket yang tersedia.');
   put('studyGoal',{id:'goal|'+me,target});
 }
 function report(h,r){let p=pack(h.pack),done=r&&(r.done||now>=r.until);return {who:r&&r.who,count:r?r.a.filter(v=>v>=0).length:0,size:p.ids.length,status:done?'Selesai':r?'Berlangsung':now>=h.end?'Tidak hadir':now<h.start?'Terjadwal':'Belum mulai',...(done?laScore_(qs(p),r.a):{})}}
 if(['start','answer','finish','review','repeat'].includes(action)){
   let h=find('schedule',d.id)||practice.find(x=>x.id===d.id);ok(h&&!h.cancel&&(eligible(h)||mine(h)));let p=pack(h.pack),q=qs(p),r=mine(h);ok(allowed(p),'Pilih Premium untuk membuka latihan ini.');
   if(p.id!=='free10'&&(!p.price||laMonthly_(p.id))){const grant=laActiveTier_(laLevel6_(p.id),me,orders,now);ok(grant,'Akses belum aktif atau sudah berakhir. Periksa paket bulanan.');if((!r||action==='repeat')&&grant.expiresAt&&grant.expiresAt<=now+60000*p.minutes)throw Error('Sisa akses kurang dari durasi latihan. Tunggu periode baru sebelum memulai.');}
   if(action==='repeat'){
     ok(h.practice&&r&&(r.done||now>=r.until)&&r.start===d.previous,'Sesi sudah berubah. Buka kembali daftar latihan.');
     const history=(r.history||[]).concat([{date:r.done||r.until,count:r.a.filter(v=>v>=0).length,...laScore_(q,r.a)}]).slice(-10);
     r=put('attempt',{edition:2,id:r.id,who:me,h:h.id,until:now+60000*p.minutes,start:now,a:q.map(()=>-1),flags:q.map(()=>false),version:r.version+1,history});
   }
   if(!r){ok(action==='start'&&Date.now()>=h.start&&Date.now()<h.end&&(!p.price||paid(p.id)),'Jadwal atau akses paket belum sesuai.');r=put('attempt',{edition:2,id:h.id+'|'+me,who:me,h:h.id,until:Math.min(h.end,now+60000*p.minutes),start:now,a:q.map(()=>-1),flags:q.map(()=>false),version:0})}
   if(!r.done&&Date.now()>=r.until){r.done=r.until;put('attempt',r)}
   if(!r.done&&['answer','finish'].includes(action)){
     ok(laSameAttempt_(r,d),'Jawaban sudah berubah. Muat kembali ujian.');
     if(action==='answer'){ok(Number.isInteger(d.i)&&q[d.i]&&Number.isInteger(d.v)&&d.v>=-1&&d.v<=4);r.a[d.i]=d.v;r.flags[d.i]=!!d.flag}else r.done=now;
     r.version++;put('attempt',r)
   }
   if(h.practice&&['start','review','repeat'].includes(action))cache.put(cacheKey,String(rows.find(x=>x.kind==='attempt'&&x.id===r.id).row),7200);
   let closed=now>=h.end||(h.practice&&!!r.done);
   if(h.practice&&r.edition===2&&(closed||action!=='answer'||!d.compact))q=laPracticeEdition_(q);
   return {now,name:h.name,id:h.id,end:h.end,until:r.until,a:r.a,flags:r.flags,version:r.version,done:!!r.done,summary:report(h,r),questions:action==='answer'&&!r.done&&d.compact===true?null:q.map(x=>closed?x:{q:x.q,t:x.t,a:x.a,...(x.fig?{fig:x.fig}:{})})};
 }
 const schedules=all.filter(h=>!h.cancel&&(managed(h)||eligible(h)||mine(h))).map(h=>{let g=find('group',h.group),p=pack(h.pack),r=mine(h);const {rosterAtStart,...publicSchedule}=h;return {...publicSchedule,groupName:g.name,canManage:managed(h),joined:eligible(h)||!!r,access:allowed(p),summary:report(h,r),roster:managed(h)?[...new Set(rosterFor(h).concat(list('attempt').filter(a=>a.h===h.id).map(a=>a.who)))].map(email=>({...report(h,find('attempt',h.id+'|'+email)),who:email})):[]}});
 return {me,admin,leader,stage:LA2_STAGE_,ops:admin?laOpsStatus_():null,studyGoal:(find('studyGoal','goal|'+me)||{}).target||0,paymentMethod:mode,googleFields:admin?laGoogleStatus_():[],accessTests:admin&&d.section==='Admin'?laPortalChecks_():null,demoDaily:admin?laDaily_(now):[],notebook:paid('nv01')?laNotes6_(practice,mine,pack,qs,allowed,now):[],monthlyTests:admin?laMonthlyChecks_():null,monthly:laMembership_(me,list('order'),now),tierTests:admin?laTierChecks_():null,flowTests:admin?laFlowChecks_():null,danaTests:admin?laManualChecks_():null,practice:practice.map(h=>{const r=mine(h);return {id:h.id,pack:h.pack,name:h.name,access:allowed(pack(h.pack)),finished:r&&(r.done||now>=r.until)?(r.done||r.until):0,limits:['TWK','TIU','TKP'].map(k=>5*qs(pack(h.pack)).filter(q=>q.t===k).length),previous:r?r.start:0,history:r&&r.history||[],summary:report(h,r),detail:r&&(r.done||now>=r.until)?laPracticeStats_(qs(pack(h.pack)),r.a):null}}),oauthConfigured:admin&&!!laOauth_(),now:Date.now(),groups:list('group').filter(own),packs:packs.map(p=>({id:p.id,name:p.name,tier:p.id==='free10'?'Gratis':p.price&&!laMonthly_(p.id)?'Jadwal':'Premium',price:p.price,due:laOffer_(p,me,list('order')).price,minutes:p.minutes,size:p.ids.length})),questions:admin&&(!d.section||d.section==='Admin')?questions:[],schedules,orders:list('order').filter(o=>laSeeOrder_(o,me,admin)).map(o=>({id:o.id,gateway:o.gateway||'arsip',who:o.who,time:o.time,amount:o.amount,pack:o.pack,status:o.status==='Menunggu'&&!laLiveOrder_(o,now)?'Kedaluwarsa':o.status,monthly:!!o.monthly,expiresAt:o.expiresAt||0,upgradeEnd:o.upgradeEnd||0,active:matches(o),schedule:o.schedule||'',until:o.until||0,checked:o.checked||0,error:!!o.error,qr:matches(o)&&o.who===me&&o.status==='Menunggu'&&o.until>Date.now()?o.qr||'':''})),db:admin?db.getUrl():''};
 }finally{if(lock.hasLock())try{SpreadsheetApp.flush()}finally{lock.releaseLock()}}
}

// Google OAuth kode otorisasi. Simpan rahasia hanya di properti skrip.
// LA_GOOGLE_CLIENT_ID, LA_GOOGLE_CLIENT_SECRET, LA_GOOGLE_REDIRECT (URL /exec).
function laOauth_(){
 const p=PropertiesService.getScriptProperties();
 const client=p.getProperty('LA_GOOGLE_CLIENT_ID'), secret=p.getProperty('LA_GOOGLE_CLIENT_SECRET'),uri=p.getProperty('LA_GOOGLE_REDIRECT');
 if(laGoogleFields_(client,secret,uri).length)return null;
 return {client,secret,uri};
}
function laAccess_(session){
 const native=laWho_();if(native)return native;
 if(!session||!laOauth_()||typeof session!=='string'||!/^[-a-f0-9]{72}$/.test(session))return '';
 return CacheService.getScriptCache().get('la-session-'+LA2_STAGE_+':'+session)||'';
}
function laLogin(){
 const c=laOauth_();if(!c)return {available:false};
 const state=Utilities.getUuid()+Utilities.getUuid();CacheService.getScriptCache().put('la-state-'+LA2_STAGE_+':'+state,'1',600);
 const args={client_id:c.client,redirect_uri:c.uri,response_type:'code',scope:'openid email',state,prompt:'select_account'};
 return {available:true,state,url:'https://accounts.google.com/o/oauth2/v2/auth?'+Object.keys(args).map(k=>k+'='+encodeURIComponent(args[k])).join('&')};
}
function laExchange(code,state){
 const c=laOauth_(),cache=CacheService.getScriptCache();
 if(!c||typeof code!=='string'||!code||code.length>4096||!/^[-a-f0-9]{72}$/.test(state))throw Error('Sesi login tidak valid.');
 const lk=LockService.getScriptLock();lk.waitLock(5000);
 try{if(!cache.get('la-state-'+LA2_STAGE_+':'+state))throw Error('Silakan masuk kembali.');cache.remove('la-state-'+LA2_STAGE_+':'+state)}finally{lk.releaseLock()}
 const res=UrlFetchApp.fetch('https://oauth2.googleapis.com/token',{method:'post',payload:{client_id:c.client,client_secret:c.secret,redirect_uri:c.uri,grant_type:'authorization_code',code},followRedirects:false,muteHttpExceptions:true});
 if(res.getResponseCode()!==200)throw Error('Google belum menyetujui login.');
 const token=JSON.parse(res.getContentText()).access_token;
 if(!token)throw Error('Login belum selesai.');
 const info=UrlFetchApp.fetch('https://openidconnect.googleapis.com/v1/userinfo',{headers:{Authorization:'Bearer '+token},followRedirects:false,muteHttpExceptions:true});
 if(info.getResponseCode()!==200)throw Error('Identitas tidak dapat diverifikasi.');
 const profile=JSON.parse(info.getContentText());
 if(!profile.sub||!profile.email||profile.email_verified!==true||(!profile.email.endsWith('@gmail.com')&&!profile.hd))throw Error('Gunakan Gmail atau akun Google Workspace terverifikasi.');
 const sid=Utilities.getUuid()+Utilities.getUuid();cache.put('la-session-'+LA2_STAGE_+':'+sid,profile.email.toLowerCase(),10800);return sid;
}
function laLogout(sid){if(typeof sid==='string'&&/^[-a-f0-9]{72}$/.test(sid))CacheService.getScriptCache().remove('la-session-'+LA2_STAGE_+':'+sid)}


// Mode dipilih pemilik setelah aktivasi QRIS Acquirer. Default nonaktif.
function laDConfig_(){
 const p=PropertiesService.getScriptProperties(),get=k=>(p.getProperty('LA_DANA_'+k)||'').trim(),mode=get('MODE');
 if(mode!==(LA2_STAGE_==='PROD'?'LIVE':'SANDBOX'))return null;
 const read=k=>get(mode+'_'+k),merchant=read('MERCHANT_ID'),store=read('STORE_ID'),channel=read('CHANNEL_ID'),client=read('CLIENT_ID'),key=read('PRIVATE_KEY').replace(/\\n/g,'\n');
 if(!merchant||!store||!client||!/^\d{1,5}$/.test(channel)||!key.includes('BEGIN PRIVATE KEY')||!key.includes('END PRIVATE KEY'))return null;
 if(mode==='LIVE'&&read('VERIFIED_NMID')!=='ID1026521503486')return null;
 return {mode,merchant,store,channel,client,key,base:mode==='LIVE'?'https://api.saas.dana.id':'https://api.sandbox.dana.id'};
}
function laDTime_(ms){return Utilities.formatDate(new Date(ms),'Asia/Jakarta',"yyyy-MM-dd'T'HH:mm:ss")+'+07:00'}
function laDCall_(c,o,generate){
 const amount={value:o.amount.toFixed(2),currency:'IDR'},ts=laDTime_(Date.now());
 const path=generate?'/v1.0/qr/qr-mpm-generate.htm':'/rest/v1.1/debit/status';
 const body=JSON.stringify(generate?{merchantId:c.merchant,storeId:c.store,partnerReferenceNo:o.id,amount,validityPeriod:laDTime_(o.until),additionalInfo:{terminalSource:'MER',envInfo:{terminalType:'SYSTEM',orderTerminalType:'WEB'}}}:{originalPartnerReferenceNo:o.id,serviceCode:'47',amount,merchantId:c.merchant,externalStoreId:c.store,additionalInfo:{}});
 const hex=Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256,body,Utilities.Charset.UTF_8).map(b=>('0'+(b&255).toString(16)).slice(-2)).join('');
 const signature=Utilities.base64Encode(Utilities.computeRsaSha256Signature(['POST',path,hex,ts].join(':'),c.key));
 const res=UrlFetchApp.fetch(c.base+path,{method:'post',contentType:'application/json',payload:body,followRedirects:false,validateHttpsCertificates:true,muteHttpExceptions:true,headers:{Accept:'application/json','X-TIMESTAMP':ts,'X-PARTNER-ID':c.client,'X-EXTERNAL-ID':Utilities.getUuid().replace(/-/g,''),'CHANNEL-ID':c.channel,'X-SIGNATURE':signature}});
 if(res.getResponseCode()!==200)throw Error('DANA belum tersedia');return JSON.parse(res.getContentText());
}
function laDValid_(c,o,j,orders){
 return !!(c&&o&&j&&o.gateway==='dana-mpm'&&o.mode===c.mode&&o.merchant===c.merchant&&o.store===c.store&&o.amount>0&&j.responseCode==='2005500'&&j.serviceCode==='47'&&j.originalPartnerReferenceNo===o.id&&typeof j.originalReferenceNo==='string'&&j.originalReferenceNo.trim()&&(!o.reference||o.reference===j.originalReferenceNo)&&(!j.merchantId||j.merchantId===o.merchant)&&j.latestTransactionStatus==='00'&&j.transAmount&&j.transAmount.currency==='IDR'&&j.transAmount.value===o.amount.toFixed(2)&&!orders.some(x=>x.id!==o.id&&x.mode===o.mode&&x.reference===j.originalReferenceNo));
}
function laDTest_(){
 const c={merchant:'m',store:'s',mode:'SANDBOX'},o={...c,gateway:'dana-mpm',amount:10000,id:'a'},j={responseCode:'2005500',serviceCode:'47',originalPartnerReferenceNo:'a',originalReferenceNo:'b',latestTransactionStatus:'00',transAmount:{value:'10000.00',currency:'IDR'}};
 const bad=[{responseCode:'5005500'},{serviceCode:'60'},{originalPartnerReferenceNo:'x'},{originalReferenceNo:''},{merchantId:'z'},{transAmount:null},{transAmount:{value:'1.00',currency:'IDR'}},{transAmount:{value:'10000.00',currency:'USD'}},...['01','02','05','07'].map(latestTransactionStatus=>({latestTransactionStatus}))];
 const checks=[laDValid_(c,o,j,[]),...bad.map(x=>!laDValid_(c,o,{...j,...x},[])),!laDValid_(c,o,j,[{id:'d',mode:'SANDBOX',reference:'b'}]),!laDValid_({...c,mode:'LIVE'},o,j,[]),!laDValid_(c,{...o,reference:'d'},j,[])];return checks.filter(Boolean).length+'/'+checks.length;
}

function laSkd_(){return [{"id":"SKD26v1TWK0","t":"TWK","q":"Warga meminta ruang beribadah saat kegiatan desa. Kebijakan paling sesuai sila pertama?","a":["Membatasi izin bagi pendatang","Mewajibkan ibadah mayoritas","Menyamakan tata ibadah","Meniadakan seluruh kegiatan","Menyediakan waktu dan ruang secara setara"],"w":[0,0,0,0,5],"why":"Perhatikan kata “beribadah”. Sila pertama diterapkan dengan memberi kesempatan yang setara kepada warga untuk menjalankan ibadahnya. Menyeragamkan tata ibadah justru mengabaikan perbedaan keyakinan.","feedback":["Status pendatang tidak menjelaskan kebutuhan beribadah. Pembatasan ini membuat kesempatan bergantung pada asal warga.","Memaksa semua orang mengikuti ibadah mayoritas mengabaikan keyakinan masing-masing.","Yang perlu disetarakan adalah kesempatan beribadah. Tata cara setiap kelompok dapat berbeda.","Membatalkan seluruh kegiatan menghilangkan kesempatan bersama padahal jadwal dan tempat dapat diatur.","Waktu dan ruang yang setara memungkinkan warga menjalankan ibadah masing-masing tanpa paksaan."]},
{"id":"SKD26v1TWK1","t":"TWK","q":"Seorang pelapor pelanggaran dirundung karena asal daerahnya. Nilai sila kedua terutama diwujudkan dengan tindakan apa?","a":["Memilih pelapor lokal","Melindungi martabat dan hak pelapor","Meminta pelapor pindah","Menghitung suara pendukung","Mengabaikan laporan"],"w":[0,5,0,0,0],"why":"Yang diserang adalah martabat pelapor karena asal daerahnya. Melindungi pelapor menghormati nilai kemanusiaan pada sila kedua. Kebenaran laporannya tetap diperiksa secara terpisah.","feedback":["Memilih berdasarkan asal justru mengulangi perlakuan yang dipersoalkan.","Perundungan menyasar martabat seseorang. Melindungi pelapor menangani langsung tindakan tersebut.","Memindahkan pelapor membebankan akibat perundungan kepada orang yang mengalaminya.","Jumlah pendukung tidak menentukan apakah seseorang layak dilindungi dari perundungan.","Mengabaikan laporan membiarkan persoalan perundungan dan dugaan pelanggaran sama-sama tidak tertangani."]},
{"id":"SKD26v1TWK2","t":"TWK","q":"Apa wujud persatuan ketika dua desa berselisih mengenai sumber air?","a":["Menghapus identitas desa","Menghentikan komunikasi","Mengutamakan desa terluas","Menutup akses desa lain","Membentuk tim lintas desa untuk tujuan bersama"],"w":[0,0,0,0,5],"why":"Kedua desa bergantung pada air yang sama. Tim lintas desa memungkinkan mereka memeriksa kebutuhan dan menyusun aturan bersama, sehingga persatuan terwujud dalam cara menyelesaikan sengketa.","feedback":["Kedua desa tetap bisa bekerja sama sambil mempertahankan identitas masing-masing.","Tanpa komunikasi, kedua desa sulit membandingkan kebutuhan air dan menyepakati pembagian.","Luas wilayah saja tidak menunjukkan kebutuhan air atau kepentingan kedua desa.","Menutup akses secara sepihak memperbesar pertentangan atas sumber daya bersama.","Tim bersama memberi kedua desa peran dalam mencari solusi dan mengawasi kesepakatan."]},
{"id":"SKD26v1TWK3","t":"TWK","q":"Sebelum keputusan rapat diambil, apa yang paling mencerminkan sila keempat?","a":["Melarang kritik","Memberi ruang alasan semua pihak untuk mencari mufakat","Menunda tanpa batas","Memilih usul termahal","Mendahulukan usul ketua"],"w":[0,5,0,0,0],"why":"Kata kuncinya “sebelum keputusan”. Sila keempat menekankan musyawarah. Mendengarkan alasan memberi peserta kesempatan memperbaiki usulan dan mencari titik temu sebelum menentukan hasil.","feedback":["Kritik yang disertai alasan membantu rapat menemukan kelemahan usulan sebelum mengambil keputusan.","Kesempatan menyampaikan alasan memungkinkan peserta menimbang usul dan mencari titik temu.","Penundaan tanpa agenda lanjutan tidak membantu peserta menyelesaikan perbedaan.","Harga usulan tidak menunjukkan apakah kepentingan peserta sudah dipertimbangkan.","Ketua memandu rapat. Jabatannya saja tidak membuat usulnya paling mewakili peserta."]},
{"id":"SKD26v1TWK4","t":"TWK","q":"Keadilan sosial dalam distribusi air bersih saat kekeringan tampak pada kebijakan apa?","a":["Membagi menurut iuran politik","Membatasi informasi kuota","Melayani hanya pelanggan lama","Mengutamakan tingkat kebutuhan dengan kriteria terbuka","Mengutamakan wilayah pejabat"],"w":[0,0,0,5,0],"why":"Saat kekeringan, kebutuhan tiap rumah tangga bisa berbeda. Kriteria terbuka, misalnya jumlah anggota dan ketersediaan air, membantu warga memahami alasan prioritas serta mengurangi risiko pilih kasih.","feedback":["Besarnya iuran politik tidak menunjukkan siapa yang paling membutuhkan air bersih.","Tanpa informasi kuota, warga sulit memeriksa apakah kriteria pembagian diterapkan konsisten.","Lama berlangganan bisa mengesampingkan keluarga baru yang sangat membutuhkan air.","Kebutuhan menentukan prioritas. Kriteria terbuka memungkinkan warga memeriksa dasar pembagian.","Lokasi tempat tinggal pejabat tidak mengukur tingkat kekurangan air warga."]},
{"id":"SKD26v1TWK5","t":"TWK","q":"Siapa yang berwenang mengubah dan menetapkan UUD menurut Pasal 3 ayat 1 UUD 1945?","a":["BPK","Mahkamah Agung","DPR sendiri","MPR","Presiden sendiri"],"w":[0,0,0,5,0],"why":"Perhatikan objeknya, yaitu UUD. Pasal 3 ayat (1) memberi MPR wewenang mengubah dan menetapkan UUD. Bedakan dengan pembentukan undang-undang biasa oleh DPR bersama Presiden."},
{"id":"SKD26v1TWK6","t":"TWK","q":"Pengujian undang-undang terhadap UUD merupakan kewenangan lembaga mana?","a":["DPR","Komisi Yudisial","MPR","Mahkamah Agung","Mahkamah Konstitusi"],"w":[0,0,0,0,5],"why":"Pasal 24C ayat 1 membedakan pengujian undang-undang dari pengujian aturan di bawahnya."},
{"id":"SKD26v1TWK7","t":"TWK","q":"Peraturan pemerintah diduga bertentangan dengan undang-undang. Lembaga peradilan mana yang menguji pertentangan itu?","a":["BPK","Mahkamah Agung","Komisi Yudisial","Mahkamah Konstitusi","DPD"],"w":[0,5,0,0,0],"why":"Periksa tingkat aturan yang diuji. Peraturan pemerintah berada di bawah undang-undang, sehingga pengujiannya terhadap undang-undang menjadi kewenangan MA menurut Pasal 24A ayat (1). MK menguji undang-undang terhadap UUD."},
{"id":"SKD26v1TWK8","t":"TWK","q":"Lembaga yang memeriksa pengelolaan dan tanggung jawab keuangan negara menurut UUD adalah …","a":["KPU","Kementerian Keuangan","BPK","Bank Indonesia","DPRD"],"w":[0,0,5,0,0],"why":"Kata kerja penentunya adalah “memeriksa”. Pasal 23E ayat (1) menugaskan BPK memeriksa pengelolaan dan tanggung jawab keuangan negara. Bedakan pemeriksa dengan pihak yang menjalankan anggaran."},
{"id":"SKD26v1TWK9","t":"TWK","q":"Presiden dan wakil presiden memegang jabatan selama lima tahun. Berapa kali mereka dapat dipilih kembali dalam jabatan yang sama menurut Pasal 7?","a":["Satu kali","Tidak pernah","Dua kali","Tanpa batas","Tiga kali"],"w":[5,0,0,0,0],"why":"Masa jabatan awal dapat diikuti satu kali pemilihan kembali dalam jabatan yang sama."},
{"id":"SKD26v1TWK10","t":"TWK","q":"Apa bentuk negara Indonesia menurut Pasal 1 ayat 1?","a":["Negara kesatuan berbentuk republik","Federasi berbentuk republik","Kesatuan berbentuk kerajaan","Konfederasi","Monarki konstitusional"],"w":[5,0,0,0,0],"why":"Bentuk negara kesatuan dan bentuk pemerintahan republik disebut bersama di Pasal 1 ayat 1."},
{"id":"SKD26v1TWK11","t":"TWK","q":"Kedaulatan menurut Pasal 1 ayat 2 UUD 1945 berada di tangan siapa dan dilaksanakan menurut apa?","a":["MPR, menurut presiden","Rakyat, menurut keputusan kabinet","Presiden, menurut DPR","DPR, menurut peraturan daerah","Rakyat, menurut UUD"],"w":[0,0,0,0,5],"why":"Pasal 1 ayat 2 mengaitkan kedaulatan rakyat dengan pelaksanaan menurut konstitusi."},
{"id":"SKD26v1TWK12","t":"TWK","q":"Apa arti Indonesia sebagai negara hukum dalam tindakan pejabat?","a":["Perintah lisan mengalahkan undang-undang","Hukum hanya berlaku bagi warga","Kewenangan harus berdasar hukum dan dapat dipertanggungjawabkan","Semua aturan dapat dikesampingkan pejabat","Jabatan membenarkan setiap keputusan"],"w":[0,0,5,0,0],"why":"Pasal 1 ayat (3) menegaskan prinsip negara hukum. Untuk menilai tindakan pejabat, tanyakan aturan apa yang memberi kewenangan dan apakah tindakan itu masih dalam batas kewenangannya."},
{"id":"SKD26v1TWK13","t":"TWK","q":"Pelamar dari daerah tertentu ditolak hanya karena asal sukunya. Prinsip konstitusional apa yang paling langsung dilanggar?","a":["Perlindungan terhadap diskriminasi","Otonomi anggaran","Hak milik","Kebebasan berserikat","Kebebasan beragama"],"w":[5,0,0,0,0],"why":"Kata “hanya” menunjukkan bahwa pelamar tersisih karena identitas suku, terlepas dari kemampuannya. Hal ini berkaitan langsung dengan perlindungan dari diskriminasi dalam Pasal 28I ayat (2)."},
{"id":"SKD26v1TWK14","t":"TWK","q":"Apa yang dijamin Pasal 29 ayat 2 bagi tiap penduduk?","a":["Kewajiban mengikuti adat yang sama","Hak menentukan agama tetangga","Kebebasan menghalangi ibadah","Kemerdekaan memeluk agama dan beribadat menurut keyakinannya","Kekuasaan menetapkan agama warga"],"w":[0,0,0,5,0],"why":"Ayat (2) Pasal 29 berbicara tentang jaminan bagi setiap penduduk untuk memeluk agama dan beribadah. Bedakan dengan ayat (1), yang menjelaskan dasar ketuhanan negara."},
{"id":"SKD26v1TWK15","t":"TWK","q":"Apa kedudukan bahasa Indonesia menurut Pasal 36 UUD 1945?","a":["Satu-satunya bahasa keluarga","Bahasa organisasi regional","Bahasa khusus pengadilan","Bahasa daerah utama","Bahasa negara"],"w":[0,0,0,0,5],"why":"Pasal 36 menetapkan kedudukan bahasa Indonesia sebagai bahasa negara. Bila pertanyaannya beralih ke ikrar Sumpah Pemuda, istilah yang dicari adalah bahasa persatuan."},
{"id":"SKD26v1TWK16","t":"TWK","q":"Bagian Pembukaan UUD 1945 yang memuat tujuan negara dan rumusan Pancasila adalah …","a":["Alinea ketiga","Alinea keempat","Penjelasan pasal","Alinea pertama","Alinea kedua"],"w":[0,5,0,0,0],"why":"Ingat dua penanda alinea keempat, yaitu tujuan pembentukan pemerintah dan dasar negara. Alinea ketiga menekankan pernyataan kemerdekaan serta pengakuan atas rahmat Tuhan."},
{"id":"SKD26v1TWK17","t":"TWK","q":"Program beasiswa bagi anak di wilayah terpencil paling langsung mendukung tujuan negara apa?","a":["Menetapkan batas laut","Mengatur perdagangan luar negeri","Menyusun hubungan diplomatik","Mencerdaskan kehidupan bangsa","Membentuk organisasi dunia"],"w":[0,0,0,5,0],"why":"Telusuri dampak langsung beasiswa. Biaya belajar berkurang sehingga lebih banyak anak dapat bersekolah. Akses pendidikan ini paling dekat dengan tujuan mencerdaskan kehidupan bangsa."},
{"id":"SKD26v1TWK18","t":"TWK","q":"Apa makna utama ikrar bahasa dalam Sumpah Pemuda 1928?","a":["Menetapkan aksara tunggal","Menjunjung bahasa Indonesia sebagai bahasa persatuan","Mewajibkan satu dialek","Melarang kajian bahasa asing","Menghapus bahasa daerah"],"w":[0,5,0,0,0],"why":"Pemuda dari berbagai daerah memerlukan bahasa bersama untuk berkomunikasi. Ikrar 1928 menempatkan bahasa Indonesia sebagai pemersatu sambil tetap memberi ruang bagi bahasa ibu masing-masing."},
{"id":"SKD26v1TWK19","t":"TWK","q":"Urutan peristiwa yang tepat adalah …","a":["Proklamasi, Sumpah Pemuda, pengesahan UUD","Pengesahan UUD, Proklamasi, Sumpah Pemuda","Sumpah Pemuda, pengesahan UUD, Proklamasi","Sumpah Pemuda, Proklamasi, pengesahan UUD 1945","Proklamasi, pengesahan UUD, Sumpah Pemuda"],"w":[0,0,0,5,0],"why":"Kelompokkan lebih dulu menurut tahun. Sumpah Pemuda berlangsung pada 28 Oktober 1928. Dua peristiwa lain hanya berjarak sehari, yaitu Proklamasi 17 Agustus 1945 lalu pengesahan UUD pada 18 Agustus 1945."},
{"id":"SKD26v1TWK20","t":"TWK","q":"Badan yang mengesahkan UUD 1945 pada 18 Agustus 1945 ialah …","a":["KNIP","PPKI","DPR","BPUPKI","Konstituante"],"w":[0,5,0,0,0],"why":"Bedakan tahap perancangan dan pengesahan. BPUPKI membahas rancangan konstitusi sebelum kemerdekaan. PPKI mengesahkan UUD pada 18 Agustus 1945, sehari setelah Proklamasi."},
{"id":"SKD26v1TWK21","t":"TWK","q":"Apa arti Bhinneka Tunggal Ika bagi penyusunan kebijakan budaya?","a":["Menjaga persatuan sambil menghormati keragaman","Mengutamakan asal daerah","Menutup ruang budaya minoritas","Menyamakan semua tradisi","Memilih satu budaya sebagai syarat pelayanan"],"w":[5,0,0,0,0],"why":"Uji kebijakan dengan dua pertanyaan. Apakah tiap kelompok tetap bisa merawat budayanya? Apakah mereka dapat bekerja sama sebagai warga satu bangsa? Keduanya perlu terpenuhi."},
{"id":"SKD26v1TWK22","t":"TWK","q":"Petugas seleksi mengetahui saudaranya menjadi peserta. Tindakan yang menjaga integritas proses adalah …","a":["Melaporkan hubungan dan mengundurkan diri dari penilaian terkait","Memberi nilai rata-rata","Memberi akses lebih awal","Membocorkan rubrik rahasia","Mengabaikan hubungan tanpa pengungkapan"],"w":[5,0,0,0,0],"why":"Hubungan keluarga bisa memengaruhi penilaian atau menimbulkan keraguan terhadap hasil. Melapor dan menyerahkan penilaian terkait kepada petugas lain menjaga proses tetap dapat dipercaya."},
{"id":"SKD26v1TWK23","t":"TWK","q":"Mengapa penggunaan mobil dinas untuk liburan pribadi bertentangan dengan integritas?","a":["Mobil harus selalu diparkir","Libur pribadi dilarang","Kendaraan dinas hanya untuk rapat","Perjalanan jauh selalu ilegal","Aset publik dialihkan untuk kepentingan pribadi"],"w":[0,0,0,0,5],"why":"Perhatikan tujuan penggunaan kendaraan. Mobil dinas dipercayakan untuk pekerjaan. Memakainya untuk liburan pribadi mengalihkan manfaat aset publik kepada kepentingan pemakai."},
{"id":"SKD26v1TWK24","t":"TWK","q":"Penyusun laporan diminta menghapus temuan yang benar agar capaian terlihat baik. Prinsip yang paling penting dipertahankan ialah …","a":["Kesamaan panjang bab","Kejujuran penyajian fakta","Popularitas pimpinan","Keseragaman warna laporan","Kecepatan mencetak"],"w":[0,5,0,0,0],"why":"Temuan sudah didukung bukti. Menghapusnya akan membuat pembaca salah menilai capaian. Sajikan temuan beserta konteks dan rencana perbaikan agar keputusan tetap berdasarkan fakta."},
{"id":"SKD26v1TWK25","t":"TWK","q":"Contoh bela negara oleh warga dengan keahlian kesehatan saat bencana ialah …","a":["Menjadi relawan medis sesuai kompetensi dan koordinasi resmi","Menutup posko","Mengambil alih komando tanpa kewenangan","Menyebarkan rumor","Menjual bantuan"],"w":[5,0,0,0,0],"why":"Soal menanyakan kontribusi sesuai keahlian saat bencana. Relawan medis dapat membantu melindungi masyarakat dengan bertugas sesuai kompetensi dan mengikuti koordinasi penanganan bencana."},
{"id":"SKD26v1TWK26","t":"TWK","q":"Sebelum meneruskan kabar yang mengadu domba antarsuku, langkah yang mendukung ketahanan sosial adalah …","a":["Menghapus nama sumber","Meneruskan ke kelompok tertutup","Mengubah judul menjadi provokatif","Memeriksa sumber dan menahan penyebaran informasi yang belum jelas","Meminta pembaca memilih kubu"],"w":[0,0,0,5,0],"why":"Pesan yang memicu permusuhan bisa merugikan warga jika diteruskan tanpa pemeriksaan. Tahan penyebarannya, cek sumber asli, tanggal dan konteks sebelum mengambil kesimpulan."},
{"id":"SKD26v1TWK27","t":"TWK","q":"Kalimat pengumuman paling efektif adalah …","a":["Kepada peserta diwajibkan untuk membawa kartu ujian oleh panitia.","Para peserta-peserta wajib membawa kartu ujian.","Peserta wajib harus membawa kartu ujian.","Peserta semua seluruhnya wajib membawa kartu ujian.","Peserta wajib membawa kartu ujian."],"w":[0,0,0,0,5],"why":"Pada kalimat “Peserta wajib membawa kartu ujian”, pelaku dan kewajibannya langsung terlihat. Coba hapus kata yang berulang pada pilihan lain dan periksa apakah ada makna yang hilang."},
{"id":"SKD26v1TWK28","t":"TWK","q":"Manakah penulisan kata depan dan imbuhan yang benar?","a":["Formulir disimpan di lemari.","Formulir di simpan di lemari.","Formulir disimpan dilemari.","Formulir di-simpan di lemari.","Formulir di simpan dilemari."],"w":[5,0,0,0,0],"why":"Awalan pasif di- menyatu dengan kata kerja. Kata depan di terpisah dari nama tempat."},
{"id":"SKD26v1TWK29","t":"TWK","q":"Pilih kalimat dengan kata baku untuk surat resmi.","a":["Kami meminta ijin untuk menganalisis risiko.","Kami meminta ijin untuk menganalisa resiko.","Kami meminta izin untuk menganalisis resiko.","Kami meminta izin untuk menganalisa resiko.","Kami meminta izin untuk menganalisis risiko."],"w":[0,0,0,0,5],"why":"Periksa setiap kata, termasuk bagian akhir kalimat. Bentuk bakunya ialah izin, menganalisis, dan risiko. Pilihan yang memuat dua bentuk benar tetapi satu bentuk tidak baku tetap gugur."},
{"id":"SKD26v1TIU0","t":"TIU","q":"Benih : tanaman = telur ayam yang dibuahi : …","a":["Sarang","Pakan","Anak ayam","Bulu","Cangkang"],"w":[0,0,5,0,0],"why":"Uji hubungan asal dan hasil. Benih dapat tumbuh menjadi tanaman. Dengan hubungan yang sama, telur ayam dapat menetas menjadi anak ayam. Sarang adalah tempatnya, bukan hasil perkembangannya.","feedback":["Sarang adalah tempat telur dierami. Pasangan pertama menunjukkan hasil pertumbuhan.","Pakan mendukung pertumbuhan ayam. Telur tidak berkembang menjadi pakan dalam hubungan ini.","Ucapkan kedua pasangan sebagai kalimat. Benih tumbuh menjadi tanaman dan telur yang dibuahi dapat menetas menjadi anak ayam.","Bulu hanya bagian tubuh ayam. Tanaman pada pasangan pertama adalah organisme utuh.","Cangkang melindungi isi telur dan sudah ada sebelum telur menetas."]},
{"id":"SKD26v1TIU1","t":"TIU","q":"Jam : waktu = neraca : …","a":["Volume","Cahaya","Suhu","Massa","Panjang"],"w":[0,0,0,5,0],"why":"Tentukan fungsi alat pertama. Jam mengukur waktu. Neraca membandingkan massa dengan massa acuan. Volume menyatakan ruang yang ditempati, sehingga bukan pasangan yang sesuai.","feedback":["Volume menunjukkan ruang yang ditempati benda dan dapat diukur dengan gelas ukur.","Intensitas cahaya berbeda dari besaran yang dibandingkan ketika benda diletakkan di neraca.","Suhu diukur menggunakan termometer. Coba pasangkan setiap besaran dengan alat ukurnya.","Jam menunjukkan waktu. Neraca digunakan untuk mengukur massa. Keduanya mengikuti pola alat dan besaran.","Panjang dapat diukur dengan penggaris atau meteran. Neraca tidak mengukur jarak antara dua titik."]},
{"id":"SKD26v1TIU2","t":"TIU","q":"Editor : naskah = kurator : …","a":["Pembaca","Koleksi","Resep","Kasir","Penonton"],"w":[0,5,0,0,0],"why":"Cari objek yang dikelola setiap profesi. Editor menelaah naskah. Kurator menyeleksi dan menata koleksi. Penonton adalah penerima manfaat, bukan objek yang ditata.","feedback":["Pembaca menikmati hasil penyuntingan. Cari objek yang ditangani kurator dalam pekerjaannya.","Naskah menjadi objek kerja editor, sebagaimana koleksi menjadi objek yang diseleksi dan ditata kurator.","Resep bisa menjadi naskah yang disunting, tetapi tidak mewakili objek umum pekerjaan kurator.","Kasir adalah profesi lain. Pasangan pertama menghubungkan profesi dengan objek kerjanya.","Penonton menikmati pameran. Yang dipilih dan disusun kurator untuk pameran adalah koleksi."]},
{"id":"SKD26v1TIU3","t":"TIU","q":"Pedal : sepeda = tuts : … (hubungan bagian dengan alat)","a":["Drum","Piano","Gitar","Biola","Seruling"],"w":[0,5,0,0,0],"why":"Cari bagian alat yang ditekan. Sepeda bergerak saat pedal dikayuh. Piano berbunyi saat tuts ditekan. Alat musik lain dalam pilihan tidak dimainkan dengan tuts."},
{"id":"SKD26v1TIU4","t":"TIU","q":"Semua pustakawan mengikuti pelatihan. Sebagian pustakawan adalah penulis. Kesimpulan yang pasti benar?","a":["Tidak ada penulis yang ikut","Sebagian penulis mengikuti pelatihan","Semua peserta pelatihan penulis","Semua pustakawan penulis","Semua penulis pustakawan"],"w":[0,5,0,0,0],"why":"Bayangkan satu pustakawan yang juga penulis. Karena semua pustakawan mengikuti pelatihan, orang itu pasti ikut. Kita hanya bisa menyimpulkan sebagian penulis ikut. Tidak ada informasi tentang penulis lainnya."},
{"id":"SKD26v1TIU5","t":"TIU","q":"Jika berkas lengkap maka nomor terbit. Nomor tidak terbit. Apa simpulannya berdasarkan aturan itu?","a":["Berkas belum dikirim","Sistem rusak","Berkas tidak lengkap","Berkas lengkap","Nomor hilang"],"w":[0,0,5,0,0],"why":"Aturannya memastikan berkas lengkap selalu menghasilkan nomor. Jika nomor tidak terbit, syarat lengkap tidak terpenuhi. Jangan menambahkan dugaan tentang kerusakan sistem karena soal tidak menyebutkannya."},
{"id":"SKD26v1TIU6","t":"TIU","q":"Semua loket cepat memakai mesin. Tidak ada mesin yang aktif saat listrik padam. Jika layanan cepat membutuhkan mesin aktif, apa yang terjadi saat padam?","a":["Semua layanan tutup","Layanan cepat tidak berjalan","Listrik tidak diperlukan","Mesin tetap aktif","Semua loket menjadi cepat"],"w":[0,5,0,0,0],"why":"Saat listrik padam tidak ada mesin aktif. Layanan cepat mensyaratkan mesin aktif, sehingga layanan itu berhenti. Layanan lain mungkin tetap berjalan secara manual."},
{"id":"SKD26v1TIU7","t":"TIU","q":"Setiap peserta kelas A memperoleh modul. Rani memperoleh modul. Apa yang dapat dipastikan tentang keanggotaan Rani?","a":["Tidak mengikuti kelas apa pun","Pasti kelas A","Belum dapat ditentukan","Pasti bukan kelas A","Pasti kelas B"],"w":[0,0,5,0,0],"why":"Uji dengan contoh pembanding. Bayangkan kelas B juga menerima modul. Rani bisa saja anggota kelas B. Karena kedua kemungkinan sesuai dengan informasi soal, kelas Rani belum dapat ditentukan."},
{"id":"SKD26v1TIU8","t":"TIU","q":"P lebih awal dari Q. R sesudah Q. S sebelum P. Siapa paling awal?","a":["S","P","Tidak dapat ditentukan","R","Q"],"w":[5,0,0,0,0],"why":"Ubah setiap keterangan menjadi urutan. P mendahului Q dan Q mendahului R, sehingga P → Q → R. Letakkan S sebelum P. Urutannya S → P → Q → R."},
{"id":"SKD26v1TIU9","t":"TIU","q":"Empat meja berjajar. B tepat di kanan A, C di ujung kiri, D tidak di ujung. Urutan dari kiri?","a":["C A B D","C D A B","D C A B","C B A D","C D B A"],"w":[0,5,0,0,0],"why":"C di kursi 1. D harus di tengah. Jika D di kursi 3, A dan B tidak bisa berdampingan. Jadi D di kursi 2 dan A serta B di kursi 3 dan 4."},
{"id":"SKD26v1TIU10","t":"TIU","q":"Mira lebih tinggi dari Nia tetapi lebih pendek dari Oki. Putri lebih pendek dari Nia. Siapa tertinggi kedua?","a":["Putri","Tidak pasti","Mira","Nia","Oki"],"w":[0,0,5,0,0],"why":"Tuliskan dari tinggi ke rendah. Oki lebih tinggi dari Mira dan Mira lebih tinggi dari Nia. Putri di bawah Nia. Urutannya Oki, Mira, Nia, Putri."},
{"id":"SKD26v1TIU11","t":"TIU","q":"A, B, dan C bertugas masing-masing sehari Senin sampai Rabu. A tidak bertugas Senin dan B tepat sesudah A. Kapan C bertugas?","a":["Kamis","Selasa","Senin","Rabu","Tidak pasti"],"w":[0,0,5,0,0],"why":"B tepat setelah A, jadi A tidak mungkin Rabu. Senin juga dilarang untuk A. Tersisa Selasa untuk A, Rabu untuk B dan Senin untuk C."},
{"id":"SKD26v1TIU12","t":"TIU","q":"Nilai 18% dari 350 adalah …","a":["58","68","53","73","63"],"w":[0,0,0,0,5],"why":"Pisahkan 18% menjadi 20% dikurangi 2%. Seperlima dari 350 adalah 70. Dua persen dari 350 adalah 7. Kurangkan keduanya sehingga diperoleh 63."},
{"id":"SKD26v1TIU13","t":"TIU","q":"Berapakah 3/4 dikurangi 2/5?","a":["3/20","5/9","7/20","1/9","11/20"],"w":[0,0,5,0,0],"why":"KPK dari 4 dan 5 adalah 20. Ubah 3/4 menjadi 15/20 dan 2/5 menjadi 8/20. Hanya pembilang yang dikurangkan. Hasilnya (15 − 8)/20 = 7/20."},
{"id":"SKD26v1TIU14","t":"TIU","q":"Berapakah 2,4 × 0,35?","a":["0,084","0,84","8,4","0,74","0,94"],"w":[0,5,0,0,0],"why":"Hitung 24 × 35 = 840. Bilangan asal memiliki satu dan dua angka di belakang koma. Geser koma tiga tempat ke kiri menjadi 0,840 atau 0,84."},
{"id":"SKD26v1TIU15","t":"TIU","q":"Jika 5x − 7 = 3x + 15, maka x adalah …","a":["22","11","4","9","8"],"w":[0,5,0,0,0],"why":"Kurangi dua sisi dengan 3x sehingga 2x − 7 = 15. Tambahkan 7 menjadi 2x = 22. Bagi dengan 2 untuk memperoleh x = 11. Cek kembali, kedua ruas bernilai 48."},
{"id":"SKD26v1TIU16","t":"TIU","q":"Rasio berkas cetak dan digital adalah 3 : 7. Bila total 250, berapa berkas digital?","a":["75","150","180","210","175"],"w":[0,0,0,0,5],"why":"Jumlah bagian adalah 3 + 7 = 10. Satu bagian bernilai 250 ÷ 10 = 25. Bagian digital berjumlah 7 × 25 = 175. Sisanya 75 berkas cetak."},
{"id":"SKD26v1TIU17","t":"TIU","q":"Harga turun 20% lalu naik 25% dari harga baru. Dibanding harga awal, hasilnya …","a":["Turun 10%","Tetap","Naik 10%","Naik 5%","Turun 5%"],"w":[0,5,0,0,0],"why":"Gunakan harga awal Rp100.000. Setelah diskon 20%, harga menjadi Rp80.000. Kenaikan 25% dihitung dari Rp80.000, yaitu Rp20.000. Harga kembali ke Rp100.000."},
{"id":"SKD26v1TIU18","t":"TIU","q":"Enam operator menyelesaikan 240 dokumen dalam 4 jam. Berapa dokumen selesai oleh 5 operator dalam 6 jam jika laju sama?","a":["360","300","320","250","200"],"w":[0,5,0,0,0],"why":"Enam operator bekerja empat jam menghasilkan 24 jam-orang. Satu jam-orang menghasilkan 240 ÷ 24 = 10 dokumen. Lima operator selama enam jam menghasilkan 5 × 6 × 10 = 300 dokumen."},
{"id":"SKD26v1TIU19","t":"TIU","q":"Rata-rata lima nilai adalah 76. Empat nilai pertama 70, 75, 80, 78. Berapa nilai kelima?","a":["79","77","75","82","73"],"w":[0,5,0,0,0],"why":"Total lima nilai harus 5 × 76 = 380. Jumlah empat nilai awal adalah 70 + 75 + 80 + 78 = 303. Nilai kelima adalah 380 − 303 = 77."},
{"id":"SKD26v1TIU20","t":"TIU","q":"Bus menempuh 90 km dengan laju 60 km/jam dan berhenti 15 menit. Jika berangkat 07.20, kapan tiba?","a":["09.20","09.05","09.15","08.50","08.55"],"w":[0,5,0,0,0],"why":"Waktu bergerak 90 ÷ 60 = 1,5 jam atau 90 menit. Tambahkan 15 menit istirahat. Berangkat 07.20, setelah 1 jam 45 menit tiba pukul 09.05."},
{"id":"SKD26v1TIU21","t":"TIU","q":"Dua pompa mengisi tangki masing-masing dalam 6 dan 3 jam. Berapa lama jika bersama dari kosong?","a":["1 jam","3 jam","2 jam","4 jam","4,5 jam"],"w":[0,0,5,0,0],"why":"Dalam satu jam, pompa pertama mengisi 1/6 tangki dan pompa kedua 1/3 tangki. Jumlahnya 3/6 atau setengah tangki per jam. Satu tangki penuh membutuhkan dua jam."},
{"id":"SKD26v1TIU22","t":"TIU","q":"Luas persegi panjang 96 cm². Panjangnya 12 cm. Berapa kelilingnya?","a":["32 cm","48 cm","20 cm","36 cm","40 cm"],"w":[0,0,0,0,5],"why":"Luas = panjang × lebar, sehingga lebar = 96 ÷ 12 = 8 cm. Ada dua sisi sepanjang 12 cm dan dua sisi sepanjang 8 cm. Keliling = 24 + 16 = 40 cm."},
{"id":"SKD26v1TIU23","t":"TIU","q":"P adalah 40% dari 150. Q adalah 3/5 dari 95. Pilih hubungan yang benar.","a":["P = 2Q","P = Q + 5","P = Q","P = Q + 3","Q = P + 3"],"w":[0,0,0,5,0],"why":"P = 40/100 × 150 = 60. Q = 3/5 × 95 = 57. Karena selisih P − Q adalah 3, hubungannya P = Q + 3."},
{"id":"SKD26v1TIU24","t":"TIU","q":"Data masuk naik dari 160 ke 200 berkas. Persentase kenaikannya?","a":["40%","30%","25%","20%","15%"],"w":[0,0,5,0,0],"why":"Kenaikan absolut adalah 200 − 160 = 40. Gunakan nilai awal sebagai penyebut. Hitung 40 ÷ 160 × 100% = 25%. Membagi dengan 200 akan menghasilkan 20% yang keliru."},
{"id":"SKD26v1TIU25","t":"TIU","q":"Lanjutkan pola 2, 6, 12, 20, 30, …","a":["44","42","40","38","36"],"w":[0,5,0,0,0],"why":"Hitung selisih antarangka, yaitu 4, 6, 8, dan 10. Selisih naik dua setiap langkah. Selisih berikutnya 12, sehingga 30 + 12 = 42."},
{"id":"SKD26v1TIU26","t":"TIU","q":"Lanjutkan pola 81, 27, 9, 3, …","a":["1","2","1/3","0","−3"],"w":[5,0,0,0,0],"why":"Periksa rasio dua suku berurutan. Nilai 27 ÷ 81 dan 9 ÷ 27 sama-sama 1/3. Lanjutkan dengan 3 ÷ 3 = 1."},
{"id":"SKD26v1TIU27","t":"TIU","q":"Lanjutkan pola 4, 9, 19, 39, …","a":["59","81","79","78","69"],"w":[0,0,5,0,0],"why":"Perhatikan bahwa 9 = 2 × 4 + 1. Coba aturan yang sama pada 9 dan 19. Keduanya sesuai. Maka 2 × 39 + 1 = 79."},
{"id":"SKD26v1TIU28","t":"TIU","q":"Lanjutkan dua pola berselang 3, 20, 6, 18, 12, 16, …","a":["14","22","24","18","28"],"w":[0,0,5,0,0],"why":"Pisahkan posisi ganjil dan genap. Posisi ganjil memuat 3, 6, 12. Posisi genap memuat 20, 18, 16. Yang dicari adalah posisi ketujuh, jadi gandakan 12 menjadi 24."},
{"id":"SKD26v1TIU29","t":"TIU","q":"Lanjutkan pola 1, 1, 2, 3, 5, 8, …","a":["10","15","12","11","13"],"w":[0,0,0,0,5],"why":"Jumlahkan dua angka terakhir. Karena 2 + 3 = 5 dan 3 + 5 = 8, angka berikutnya adalah 5 + 8 = 13."},
{"id":"SKD26v1TIU30","t":"TIU","q":"Jika ↑ berubah menjadi → dengan rotasi seperempat putaran searah jarum jam, maka ↙ menjadi …","a":["↗","←","↖","↘","↓"],"w":[0,0,5,0,0],"why":"Bayangkan ↙ menunjuk antara angka 7 dan 8 pada jam. Putar searah jarum jam sejauh tiga angka. Arahnya kini di antara 10 dan 11, yaitu ↖. Ujung panah ikut berputar.","fig":["Rotasi",["↑","→"],["↙","?"]],"feedback":["Panah kanan atas berlawanan dengan arah awal. Ini hasil setengah putaran.","Arah kiri baru dicapai setelah 45° searah jarum jam. Masih kurang 45°.","Dua langkah 45° membawa panah dari kiri bawah melewati kiri lalu ke kiri atas.","Kanan bawah diperoleh dengan seperempat putaran berlawanan arah jarum jam.","Panah ke bawah hanya bergeser 45° berlawanan arah jarum jam."]},
{"id":"SKD26v1TIU31","t":"TIU","q":"Cerminkan susunan ▲ ● ■ terhadap garis vertikal. Hasil dari kiri ke kanan adalah …","a":["■ ▲ ●","▲ ● ■","■ ● ▲","▼ ● ■","● ▲ ■"],"w":[0,0,5,0,0],"why":"Tempatkan cermin tegak di sisi susunan. Simbol paling kanan menjadi yang paling kiri dan lingkaran tetap di tengah. Segitiga tetap menghadap atas karena yang bertukar adalah kiri dan kanan. Hasilnya ■ ● ▲.","fig":["Cermin tegak",["▲●■","?"]],"feedback":["Persegi sudah benar di kiri, tetapi lingkaran seharusnya tetap di tengah.","Urutan ini masih sama dengan susunan semula. Kedua ujung perlu bertukar tempat.","Persegi dan segitiga bertukar ujung. Lingkaran tetap di tengah dan puncak segitiga tetap mengarah ke atas.","Segitiga menghadap bawah jika dicerminkan terhadap garis mendatar. Garis pada soal tegak.","Lingkaran berpindah ke kiri padahal posisinya harus tetap di tengah."]},
{"id":"SKD26v1TIU32","t":"TIU","q":"Lanjutkan urutan pola ○, ●●, ○○○, ●●●●, …","a":["○○○○","●●●","○○","●●●●●","○○○○○"],"w":[0,0,0,0,5],"why":"Periksa dua aturan sekaligus. Jumlah lingkaran naik satu setiap langkah, jadi suku berikutnya berisi lima. Isian suku ganjil kosong, maka suku kelima adalah ○○○○○.","fig":["Deret",["○","●●","○○○","●●●●","?"]],"feedback":["Isian sudah kosong, tetapi jumlahnya masih empat. Tambahkan satu dari suku sebelumnya.","Tiga lingkaran penuh tidak mengikuti pertambahan jumlah maupun pergantian isian.","Isian kosong sesuai untuk urutan ganjil, tetapi suku kelima perlu lima lingkaran.","Jumlahnya lima, tetapi sesudah lingkaran penuh, isian harus kembali kosong.","Dari empat menjadi lima dan dari penuh menjadi kosong. Kedua aturan terpenuhi."]},
{"id":"SKD26v1TIU33","t":"TIU","q":"Empat susunan berasal dari rotasi pasangan ↑ → tanpa mengubah urutan. Mana yang berbeda?","a":["← ↑","↑ ←","↑ →","↓ ←","→ ↓"],"w":[0,5,0,0,0],"why":"Pada empat pasangan, panah kedua adalah hasil putaran 90 derajat searah jarum jam dari panah pertama. Pasangan ↑ ← berlawanan arah.","fig":["Pasangan acuan",["↑→"]],"feedback":["Kiri ke atas membentuk putaran 90° searah jarum jam seperti pasangan acuan.","Atas ke kiri berputar 90° berlawanan arah jarum jam. Hanya pasangan ini yang membalik hubungan antararah.","Ini pasangan acuan itu sendiri. Posisi tetap termasuk rotasi 0°.","Bawah ke kiri tetap membentuk seperempat putaran searah jarum jam.","Kanan ke bawah mempertahankan sudut dan arah putaran acuan."]},
{"id":"SKD26v1TIU34","t":"TIU","q":"Jika ■○▲ menjadi ○▲■ karena simbol pertama dipindah ke akhir, bagaimana hasil untuk ◆△●?","a":["◆●△","△●◆","△◆●","●◆△","●△◆"],"w":[0,5,0,0,0],"why":"Pindahkan wajik dari posisi pertama ke paling kanan dan pertahankan urutan dua simbol lain.","fig":["Pergeseran",["■○▲","○▲■"],["◆△●","?"]],"feedback":["Wajik masih di depan, sedangkan dua simbol lain bertukar posisi.","Segitiga dan lingkaran bergeser satu tempat ke kiri. Wajik pindah ke ujung kanan.","Simbol pertama hanya bergeser ke tengah. Seharusnya wajik melewati kedua simbol lain.","Ini hasil memindahkan simbol terakhir ke depan, kebalikan aturan contoh.","Wajik sudah di belakang, tetapi urutan segitiga dan lingkaran ikut terbalik."]},
{"id":"SKD26v1TKP0","t":"TKP","q":"Antrean panjang karena sistem sempat mati. Apa respons Anda saat layanan kembali?","a":["Dahulukan kenalan","Buka loket tambahan sesuai izin","Teruskan antrean semula tanpa informasi","Umumkan urutan, atur jalur bantuan, dan pantau waktu tunggu","Minta warga datang besok tanpa memeriksa kapasitas"],"w":[1,4,3,5,2],"why":"Keterbukaan dan pemulihan kapasitas menjaga keadilan layanan."},
{"id":"SKD26v1TKP1","t":"TKP","q":"Warga lanjut usia belum memahami formulir daring. Anda akan …","a":["Memandu langkah demi langkah dan membiarkan warga mengisi data rahasia sendiri","Menyuruhnya mencari keluarga","Meminta kata sandi agar cepat","Menghubungkan warga dengan petugas pendamping","Memberikan panduan cetak"],"w":[5,2,1,4,3],"why":"Pendampingan yang baik juga melindungi kendali pengguna atas akunnya."},
{"id":"SKD26v1TKP2","t":"TKP","q":"Warga mengeluh keras tentang berkas hilang. Langkah awal Anda?","a":["Ajak bicara di ruang layanan dan panggil penanggung jawab","Dengarkan secara tenang, cek tanda terima dan sepakati jadwal kabar balik","Salahkan warga di depan antrean","Beri nomor pengaduan umum","Minta ia menunggu tanpa penjelasan"],"w":[4,5,1,3,2],"why":"Respons terbaik menggabungkan empati, penelusuran fakta, dan tindak lanjut."},
{"id":"SKD26v1TKP3","t":"TKP","q":"Panduan layanan cetak berbeda dengan portal terbaru. Anda akan …","a":["Memilih syarat yang menguntungkan teman","Beritahu rekan bahwa informasi berbeda","Minta klarifikasi pengelola portal","Konfirmasi aturan berlaku dan koordinasikan koreksi semua kanal","Terus memakai brosur lama tanpa pengecekan"],"w":[1,3,4,5,2],"why":"Satu informasi yang terverifikasi mencegah kesalahan berulang."},
{"id":"SKD26v1TKP4","t":"TKP","q":"Pemohon tuli membutuhkan penjelasan prosedur. Pilihan Anda?","a":["Tanyakan cara komunikasi pilihannya dan sediakan panduan visual","Sediakan penjelasan tertulis yang jelas","Minta pendamping saja yang mendengar","Tunjukkan papan prosedur","Menolak melayani tanpa penerjemah"],"w":[5,4,2,3,1],"why":"Akomodasi disesuaikan dengan kebutuhan individu."},
{"id":"SKD26v1TKP5","t":"TKP","q":"Loket hampir tutup dan satu pemohon sudah memegang nomor antrean. Anda akan …","a":["Koordinasikan dengan penanggung jawab loket","Cek ketentuan penutupan lalu pastikan layanan atau tindak lanjut pasti","Jelaskan jam buka berikutnya","Menghapus nomor antreannya","Meminta pemohon menunggu di luar tanpa kepastian"],"w":[4,5,3,1,2],"why":"Tanggung jawab pelayanan tetap mengikuti kewenangan dan prosedur."},
{"id":"SKD26v1TKP6","t":"TKP","q":"Laporan kepuasan menurun. Apa usulan Anda?","a":["Perbanyak kotak saran","Hilangkan ulasan negatif","Ganti tampilan laporan saja","Wawancarai sampel pengguna","Analisis keluhan berulang, uji perbaikan dan ukur dampaknya"],"w":[3,1,2,4,5],"why":"Perbaikan perlu data penyebab dan pengukuran hasil."},
{"id":"SKD26v1TKP7","t":"TKP","q":"Warga meminta pengecualian syarat karena perjalanan jauh. Apa tindakan tepat?","a":["Meloloskan berkas tanpa dasar","Bacakan syarat sesuai prosedur","Jelaskan dasar syarat dan carikan alternatif sah yang mengurangi perjalanan","Konsultasikan alternatif dengan supervisor","Menyuruh pulang tanpa mendengar kendala"],"w":[1,3,5,4,2],"why":"Empati dapat berjalan bersama kepatuhan."},
{"id":"SKD26v1TKP8","t":"TKP","q":"Dua unit memakai definisi berbeda untuk data penerima. Bagaimana Anda bertindak?","a":["Menunggu unit lain menyesuaikan","Adakan pertemuan dua penanggung jawab data","Sepakati definisi dan uji pada sampel sebelum penggabungan","Mengganti definisi sepihak tanpa catatan","Catat perbedaan dalam laporan"],"w":[2,4,5,1,3],"why":"Kesepakatan yang diuji menjaga konsistensi lintas unit."},
{"id":"SKD26v1TKP9","t":"TKP","q":"Rekan jarak jauh sulit hadir rapat karena zona waktu. Anda akan …","a":["Rotasi waktu dan dokumentasikan keputusan agar ia dapat menanggapi","Mengeluarkan rekan dari keputusan","Bagikan rekaman sesuai izin","Meminta rekan mengejar sendiri","Cari satu jam yang lebih cocok"],"w":[5,1,3,2,4],"why":"Kerja sama perlu kesempatan berkontribusi secara setara."},
{"id":"SKD26v1TKP10","t":"TKP","q":"Tim mitra terlambat mengirim bahan penting. Respons Anda?","a":["Menyudutkan mitra di media sosial","Telepon koordinator dan sepakati jadwal","Bahas kendala, pecah pengiriman prioritas dan sepakati tenggat baru","Menunggu tanpa rencana cadangan","Kirim pengingat tertulis"],"w":[1,4,5,2,3],"why":"Prioritas dan tenggat bersama mengurangi gangguan pekerjaan."},
{"id":"SKD26v1TKP11","t":"TKP","q":"Seorang anggota tim baru enggan berbicara. Apa yang Anda lakukan?","a":["Tanyakan hambatan secara pribadi dan beri kesempatan menyampaikan ide tertulis","Bagikan agenda lebih awal","Memaksa ia selalu menjadi pembicara","Menilai kontribusinya nol tanpa bertanya","Minta pendapatnya dengan sopan saat rapat"],"w":[5,3,2,1,4],"why":"Pilihan kanal komunikasi mendukung partisipasi yang aman."},
{"id":"SKD26v1TKP12","t":"TKP","q":"Dua tim mengerjakan produk hampir sama. Langkah Anda?","a":["Hubungi koordinator untuk membahas duplikasi","Petakan keluaran, gabungkan bagian yang sama dan sepakati tanggung jawab","Hapus pekerjaan tim lain","Catat potensi pemborosan","Lanjut sendiri sampai ada teguran"],"w":[4,5,1,3,2],"why":"Pemetaan peran menekan pekerjaan ganda tanpa mengabaikan hasil sebelumnya."},
{"id":"SKD26v1TKP13","t":"TKP","q":"Anda menerima kritik teknis dari instansi mitra. Sikap Anda?","a":["Bahas substansi kritik bersama tim","Membalas kritik dengan perbandingan kinerja","Menghentikan komunikasi","Minta contoh, uji temuan dan bagikan hasil koreksi","Catat kritik untuk evaluasi rutin"],"w":[4,2,1,5,3],"why":"Tanggapan berbasis bukti memperkuat kepercayaan profesional."},
{"id":"SKD26v1TKP14","t":"TKP","q":"Koordinator berhalangan sebelum presentasi gabungan. Bagaimana menjaga kesiapan?","a":["Mengaku mendapat mandat tanpa konfirmasi","Kirim bahan kepada peserta","Tunjuk pembicara sesuai kesepakatan tim","Konfirmasi delegasi, bagi peran dan lakukan latihan singkat","Tunggu hingga acara dimulai"],"w":[1,3,4,5,2],"why":"Delegasi yang jelas menjaga kontinuitas dan kewenangan."},
{"id":"SKD26v1TKP15","t":"TKP","q":"Mitra meminta data pribadi seluruh peserta untuk evaluasi. Langkah Anda?","a":["Periksa dasar akses dan tawarkan data agregat sesuai tujuan","Minta persetujuan petugas pelindungan data","Tunda pengiriman sambil membaca kebijakan","Bagikan seluruh basis data","Kirim sampel data identitas tanpa izin"],"w":[5,4,3,1,2],"why":"Pembatasan tujuan dan minimisasi data mencegah paparan yang tidak perlu."},
{"id":"SKD26v1TKP16","t":"TKP","q":"Rapat warga didominasi kelompok mayoritas. Sebagai fasilitator Anda …","a":["Undang perwakilan yang belum berbicara","Melarang kelompok kecil berpendapat","Hanya mencatat usulan yang paling keras","Atur giliran bicara dan sediakan masukan tertulis bagi semua kelompok","Perpanjang sesi pertanyaan umum"],"w":[4,1,2,5,3],"why":"Proses inklusif perlu mengatasi hambatan partisipasi."},
{"id":"SKD26v1TKP17","t":"TKP","q":"Acara unit bertabrakan dengan hari ibadah beberapa rekan. Anda akan …","a":["Anggap keberatan sebagai urusan pribadi","Memberi sanksi atas ibadah","Sediakan sesi pengganti","Bagikan materi acara","Konsultasikan kebutuhan dan cari jadwal alternatif yang adil"],"w":[2,1,4,3,5],"why":"Penyesuaian jadwal bersama mendukung penghormatan dan partisipasi."},
{"id":"SKD26v1TKP18","t":"TKP","q":"Rekan menjadikan logat pegawai baru sebagai lelucon. Anda akan …","a":["Merekam dan membagikan lelucon","Diam meski rekan tampak terganggu","Tegur pembuat lelucon secara pribadi","Alihkan topik","Hentikan dengan sopan, dukung rekan dan ingatkan etika"],"w":[1,2,4,3,5],"why":"Intervensi langsung yang menghormati semua pihak mencegah perundungan."},
{"id":"SKD26v1TKP19","t":"TKP","q":"Sosialisasi gagal karena istilah teknis sulit dipahami warga. Tindakan Anda?","a":["Bagikan glosarium","Menyalahkan tingkat pendidikan warga","Libatkan penerjemah yang memahami konteks","Uji bahasa sederhana bersama perwakilan lokal dan perbaiki materi","Bacakan materi lebih cepat"],"w":[3,1,4,5,2],"why":"Menguji pemahaman memastikan pesan benar-benar diterima."},
{"id":"SKD26v1TKP20","t":"TKP","q":"Pemilihan pengurus tim diwarnai preferensi asal daerah. Sikap Anda?","a":["Usulkan kriteria kompetensi terbuka dan dokumentasikan penilaian","Meminta calon daerah lain mundur","Minta semua calon memaparkan pengalaman","Menerima usulan berdasarkan kedekatan wilayah","Ingatkan panitia tentang penilaian objektif"],"w":[5,1,3,2,4],"why":"Kriteria yang dapat diperiksa mencegah perlakuan diskriminatif."},
{"id":"SKD26v1TKP21","t":"TKP","q":"Desain kantor baru sulit diakses pengguna kursi roda. Apa usulan Anda?","a":["Tutup akses bagi pengguna kursi roda","Sediakan petunjuk jalur sementara","Ajukan pemeriksaan aksesibilitas","Pindahkan masalah ke pengunjung","Libatkan pengguna menguji akses dan prioritaskan perbaikan jalur"],"w":[1,3,4,2,5],"why":"Partisipasi pengguna membantu menemukan kendala nyata."},
{"id":"SKD26v1TKP22","t":"TKP","q":"Terjadi salah paham karena perbedaan gaya komunikasi. Anda akan …","a":["Meminta hanya satu pihak beradaptasi","Bagikan pedoman komunikasi","Dengarkan kedua pihak secara terpisah","Fasilitasi klarifikasi makna dan sepakati cara komunikasi bersama","Menganggap satu budaya lebih rendah"],"w":[2,3,4,5,1],"why":"Klarifikasi dua arah mengurangi kesalahan penafsiran."},
{"id":"SKD26v1TKP23","t":"TKP","q":"Anda menerima tautan masuk akun dari pengirim tidak dikenal. Sikap Anda?","a":["Abaikan pesan tanpa meneruskan","Konfirmasi ke tim TI melalui kontak internal","Teruskan tautan ke grup umum untuk ditanyakan","Masukkan kata sandi untuk mencoba","Laporkan melalui kanal resmi dan periksa layanan melalui alamat resmi"],"w":[3,4,2,1,5],"why":"Verifikasi independen dan pelaporan melindungi pengguna lain."},
{"id":"SKD26v1TKP24","t":"TKP","q":"Aplikasi AI merangkum dokumen publik tetapi mengarang angka. Langkah Anda?","a":["Terbitkan dengan catatan mungkin salah","Bandingkan dengan dokumen sumber dan koreksi setiap klaim sebelum dipakai","Hapus rujukan agar kesalahan tidak tampak","Tunda pemakaian ringkasan","Minta penelaahan kedua sambil menahan publikasi"],"w":[2,5,1,3,4],"why":"Keandalan keluaran harus diperiksa terhadap bukti primer."},
{"id":"SKD26v1TKP25","t":"TKP","q":"Anda ingin memakai AI untuk menyusun surat yang memuat data warga. Apa pilihan terbaik?","a":["Unggah seluruh berkas ke aplikasi publik","Pakai layanan umum dengan nama disingkat namun NIK lengkap","Gunakan alat yang disetujui dengan data minimal dan tinjau hasilnya","Susun manual memakai templat resmi","Konsultasikan kebijakan dengan penanggung jawab informasi"],"w":[1,2,5,3,4],"why":"Pemilihan alat dan pembatasan data perlu dilakukan bersamaan."},
{"id":"SKD26v1TKP26","t":"TKP","q":"Tiga versi spreadsheet menghasilkan angka berbeda. Apa yang Anda lakukan?","a":["Ambil angka paling menguntungkan","Minta pemilik data memeriksa selisih","Rekonsiliasi dengan sumber, tetapkan versi acuan dan atur hak ubah","Pilih berkas paling baru tanpa cek","Simpan salinan semua versi"],"w":[1,4,5,2,3],"why":"Versi acuan perlu ditetapkan berdasarkan data yang sudah diperiksa."},
{"id":"SKD26v1TKP27","t":"TKP","q":"Rekan meminta OTP karena akun bersama bermasalah. Tindakan Anda?","a":["Kirim kode ke atasan untuk diteruskan","Tolak berbagi dan bantu meminta akses pribadi resmi","Arahkan ke meja bantuan","Tolak tanpa penjelasan","Kirim langsung ke grup"],"w":[2,5,4,3,1],"why":"Akses individual melindungi akuntabilitas dan kerahasiaan kode."},
{"id":"SKD26v1TKP28","t":"TKP","q":"Sistem layanan baru belum dikenal staf. Anda ditugaskan membantu adopsi. Apa langkahnya?","a":["Susun latihan berbasis tugas dan evaluasi hambatan penggunaan","Mempermalukan pengguna yang lambat","Menunggu staf belajar sendiri","Adakan demonstrasi dan sesi tanya jawab","Kirim buku panduan"],"w":[5,1,2,4,3],"why":"Pelatihan perlu praktik dan umpan balik."},
{"id":"SKD26v1TKP29","t":"TKP","q":"Anda keliru memberi akses tautan dokumen internal ke pihak luar. Langkah pertama yang lengkap?","a":["Hubungi tim TI untuk penanganan segera","Minta penerima tidak membuka dokumen","Cabut akses sesuai wewenang, laporkan insiden dan catat cakupan","Menghapus jejak tanpa pelaporan","Menunggu penerima memberi kabar"],"w":[4,3,5,1,2],"why":"Pembatasan paparan dan pelaporan segera membantu penanganan insiden."},
{"id":"SKD26v1TKP30","t":"TKP","q":"Dashboard daring sulit dibaca pengguna ponsel. Apa yang Anda lakukan?","a":["Tambahkan petunjuk memperbesar layar","Buat alternatif tabel yang mudah dibaca","Sarankan semua orang membeli laptop","Uji pada beberapa ukuran layar dan sederhanakan tampilan prioritas","Hapus akses seluler"],"w":[3,4,2,5,1],"why":"Pengujian pada perangkat pengguna memandu perbaikan akses."},
{"id":"SKD26v1TKP31","t":"TKP","q":"Anda menemukan salah hitung setelah laporan terkirim. Sikap Anda?","a":["Siapkan koreksi untuk rapat mendatang","Mengganti berkas diam-diam","Menyalahkan anggota tim lain","Segera beri tahu penerima dan kirim revisi terdokumentasi","Laporkan kepada atasan dengan rincian dampak"],"w":[3,2,1,5,4],"why":"Koreksi transparan mencegah keputusan berdasarkan angka salah."},
{"id":"SKD26v1TKP32","t":"TKP","q":"Dua tugas penting memiliki tenggat sama. Bagaimana Anda mengaturnya?","a":["Minta arahan penanggung jawab","Berjanji selesai sambil mengabaikan satu tugas","Nilai dampak, sepakati prioritas dan komunikasikan kapasitas","Dahulukan yang paling menarik tanpa koordinasi","Kerjakan berurutan menurut waktu masuk"],"w":[4,1,5,2,3],"why":"Transparansi kapasitas memungkinkan penyesuaian sejak dini."},
{"id":"SKD26v1TKP33","t":"TKP","q":"Penyedia mengirim hadiah setelah evaluasi tender. Anda akan …","a":["Bagikan kepada tim tanpa pelaporan","Simpan sementara tanpa digunakan sambil memeriksa aturan","Tolak atau tangani sesuai mekanisme gratifikasi dan laporkan ke unit terkait","Terima untuk pribadi","Segera minta arahan unit kepatuhan tanpa menggunakan hadiah"],"w":[2,3,5,1,4],"why":"Konflik kepentingan perlu dikelola melalui mekanisme resmi."},
{"id":"SKD26v1TKP34","t":"TKP","q":"Atasan meminta pekerjaan di luar kompetensi Anda dengan tenggat pendek. Apa respons Anda?","a":["Minta penjelasan standar hasil dan dukungan","Mengaku ahli agar dianggap mampu","Terima tanpa menilai risiko","Pelajari panduan sebelum menyanggupi","Jelaskan batas kemampuan dan ajukan pendamping ahli dengan rencana kerja"],"w":[4,1,2,3,5],"why":"Kejujuran tentang kapasitas perlu diikuti rencana penyelesaian."},
{"id":"SKD26v1TKP35","t":"TKP","q":"Anda menjadi penanggung jawab proyek yang tertinggal. Langkah Anda?","a":["Perbarui daftar tugas","Identifikasi hambatan, setujui rencana pemulihan dan laporkan progres berkala","Jadwalkan koordinasi untuk membagi pekerjaan","Tunda pelaporan sampai selesai","Laporkan progres fiktif"],"w":[3,5,4,2,1],"why":"Pemulihan memerlukan tindakan, pemilik tugas dan pemantauan."},
{"id":"SKD26v1TKP36","t":"TKP","q":"Keluhan berulang muncul setiap pergantian sif. Apa yang Anda perbaiki?","a":["Tutup tiket tanpa penyelesaian","Bagikan catatan akhir sif","Buat daftar serah terima dan konfirmasi penerimaan kasus terbuka","Serahkan informasi hanya jika ditanya","Tentukan penanggung jawab tiap kasus"],"w":[1,3,5,2,4],"why":"Serah terima terstruktur menjaga kesinambungan tanggung jawab."},
{"id":"SKD26v1TKP37","t":"TKP","q":"Rekan mengambil kredit atas analisis Anda dalam rapat. Tindakan profesional?","a":["Bahas secara pribadi dengan rekan","Dokumentasikan hasil kerja berikutnya","Menghindari seluruh kerja tim","Klarifikasi pembagian kontribusi dengan bukti dan sepakati atribusi","Membalas dengan klaim palsu"],"w":[4,3,2,5,1],"why":"Penyelesaian berbasis fakta menjaga hubungan sekaligus akuntabilitas."},
{"id":"SKD26v1TKP38","t":"TKP","q":"Anda melihat ajakan kekerasan yang spesifik di kanal komunitas. Apa langkah aman?","a":["Laporkan melalui kanal berwenang tanpa menyebarkan ulang dan prioritaskan keselamatan","Hindari interaksi dan cari panduan pelaporan","Mengajak konfrontasi langsung","Segera beri tahu moderator berwenang","Meneruskan konten ke grup umum"],"w":[5,3,1,4,2],"why":"Respons berfokus pada ancaman nyata, keselamatan dan pelaporan yang tepat."},
{"id":"SKD26v1TKP39","t":"TKP","q":"Seorang warga dituduh ekstrem hanya karena pakaian. Sikap Anda?","a":["Biarkan rumor berkembang","Sebarkan foto warga","Ingatkan rekan tentang asas nondiskriminasi","Alihkan percakapan","Tolak pelabelan dan arahkan pembahasan pada bukti perilaku nyata"],"w":[2,1,4,3,5],"why":"Penilaian harus berdasarkan tindakan dan bukti, bukan identitas."},
{"id":"SKD26v1TKP40","t":"TKP","q":"Pesan berantai menghasut kebencian antarkelompok dengan foto lama. Anda akan …","a":["Laporkan ke pengelola kanal","Cek konteks, laporkan konten dan bagikan klarifikasi tanpa mengulang hasutan","Hentikan penerusan pesan","Tambahkan komentar provokatif","Teruskan pesan dengan tanda tanya"],"w":[4,5,3,1,2],"why":"Klarifikasi yang tidak memperluas hasutan membantu meredakan konflik."},
{"id":"SKD26v1TKP41","t":"TKP","q":"Forum publik memanas karena perbedaan keyakinan. Sebagai moderator Anda …","a":["Tegakkan aturan dialog dan fokuskan diskusi pada persoalan bersama","Beri jeda dan ingatkan etika","Tunda pembahasan sensitif","Biarkan ejekan berlangsung","Mengusir kelompok berdasarkan agama"],"w":[5,4,3,2,1],"why":"Moderasi yang adil menjaga kebebasan berpendapat dan keselamatan."},
{"id":"SKD26v1TKP42","t":"TKP","q":"Pegawai menyampaikan kritik kebijakan secara damai. Rekan meminta Anda melaporkannya sebagai ancaman. Respons Anda?","a":["Membuat laporan ancaman palsu","Bedakan kritik sah dari ancaman dan arahkan ke mekanisme masukan","Tanyakan bukti perilaku yang dianggap mengancam","Membatasi kritik tanpa dasar","Sarankan dialog dengan pegawai"],"w":[1,5,4,2,3],"why":"Kritik damai tidak otomatis merupakan ancaman kekerasan."},
{"id":"SKD26v1TKP43","t":"TKP","q":"Seorang peserta pelatihan mengusulkan pengecualian peserta lain karena etnisnya. Anda akan …","a":["Memenuhi permintaan itu","Konsultasikan kepada panitia","Tegaskan kriteria setara dan tangani usulan diskriminatif sesuai aturan","Ingatkan seluruh peserta tentang tata tertib","Membiarkan tekanan kelompok menentukan akses"],"w":[1,3,5,4,2],"why":"Kriteria layanan yang setara melindungi peserta dari diskriminasi."},
{"id":"SKD26v1TKP44","t":"TKP","q":"Ada kabar ancaman di lokasi kegiatan dan peserta mulai panik. Apa prioritas Anda?","a":["Ikuti prosedur keselamatan, koordinasikan dengan petugas dan sampaikan arahan resmi","Menyebarkan kabar yang belum terverifikasi","Cari informasi resmi dari tempat aman","Mengajak peserta mencari sendiri sumber ancaman","Segera hubungi petugas keamanan"],"w":[5,2,3,1,4],"why":"Keselamatan dan koordinasi resmi mengurangi risiko akibat kepanikan."}]}
function laDiag_(){return [{"id":"DIAG01_0","t":"TWK","topic":"Integritas","q":"Anda menjadi anggota tim penilai proposal. Salah satu peserta pernah menjadi rekan bisnis Anda dan masih memiliki utang kepada Anda. Apa cara paling tepat menjaga objektivitas?","a":["Menilai sendiri dengan rubrik yang sama","Meminta peserta membayar utang dahulu","Mengungkapkan hubungan dan meminta pengganti untuk menilai proposal itu","Memberikan nilai rata-rata tim tanpa membaca proposal","Menjelaskan hubungan setelah keputusan diumumkan"],"w":[0,0,5,0,0],"why":"Kepentingan finansial dapat memengaruhi penilaian. Mengungkapkannya sebelum penilaian memberi kesempatan tim mengalihkan tugas. Rubrik yang sama saja belum menghilangkan konflik kepentingan."},
{"id":"DIAG01_1","t":"TWK","topic":"Musyawarah","q":"Dalam rapat anggaran, peserta sepakat memilih usulan dengan manfaat terluas. Sebelum memutuskan, tindakan mana yang paling sesuai prinsip musyawarah?","a":["Meminta data dampak dari setiap kelompok dan mendengar tanggapan atasnya","Meminta ketua mengganti semua usulan","Mengikuti suara kelompok terbesar sebelum pembahasan","Memilih usulan yang paling murah tanpa membandingkan dampak","Memberi prioritas pada pengusul pertama"],"w":[5,0,0,0,0],"why":"Musyawarah memberi ruang untuk menimbang alasan. Data dampak menghubungkan keputusan dengan kriteria yang disepakati. Besarnya kelompok tidak selalu mencerminkan luasnya manfaat."},
{"id":"DIAG01_2","t":"TWK","topic":"Bahasa Indonesia","q":"Pilih kalimat pemberitahuan yang paling hemat dan jelas.","a":["Peserta menyerahkan formulir agar supaya diterima paling lambat Jumat.","Peserta menyerahkan formulir paling lambat Jumat.","Para peserta-peserta menyerahkan formulir paling lambat Jumat.","Seluruh peserta semuanya menyerahkan formulir paling lambat Jumat.","Bagi peserta diharapkan untuk menyerahkan formulir paling lambat Jumat."],"w":[0,5,0,0,0],"why":"Kalimat efektif memiliki pelaku, tindakan, objek dan tenggat yang jelas. Kata para dan bentuk ulang sama-sama menandai jamak. Gabungan agar supaya juga berlebihan."},
{"id":"DIAG01_3","t":"TWK","topic":"Konstitusi","q":"Dua pemohon dengan syarat yang sama menerima perlakuan berbeda hanya karena suku. Jaminan apa yang paling langsung terkait dengan keadaan itu?","a":["Kebebasan memilih tempat tinggal","Kebebasan menyampaikan pendapat","Kebebasan membentuk organisasi","Perlindungan dari perlakuan diskriminatif","Hak memperoleh pendidikan"],"w":[0,0,0,5,0],"why":"Perlakuan berbeda berdasarkan identitas merupakan persoalan diskriminasi. Pasal 28I ayat 2 UUD 1945 menjamin perlindungan terhadap perlakuan tersebut."},
{"id":"DIAG01_4","t":"TWK","topic":"Persatuan","q":"Dua kampung memiliki bahasa daerah berbeda. Bagaimana forum bersama dapat menjaga persatuan sekaligus menghargai keragaman?","a":["Mengutamakan bahasa kelompok yang lebih banyak","Menghapus agenda yang berasal dari kelompok kecil","Melarang bahasa daerah di semua kegiatan kampung","Memisahkan seluruh keputusan tanpa koordinasi","Memakai bahasa Indonesia dalam rapat dan memberi bantuan penerjemahan bila diperlukan"],"w":[0,0,0,0,5],"why":"Bahasa Indonesia mempertemukan peserta. Bantuan bahasa memberi ruang partisipasi tanpa meniadakan identitas daerah."},
{"id":"DIAG01_5","t":"TIU","topic":"Persentase","q":"Dari 240 permohonan, 25% perlu dilengkapi. Hari ini sepertiga dari berkas yang kurang itu sudah lengkap. Berapa yang masih kurang?","a":["80","40","20","160","60"],"w":[0,5,0,0,0],"why":"Seperempat dari 240 adalah 60 berkas. Sepertiga dari 60 adalah 20 berkas yang dilengkapi. Yang ditanyakan adalah sisa, sehingga 60 − 20 = 40."},
{"id":"DIAG01_6","t":"TIU","topic":"Perbandingan","q":"Empat pencetak sejenis mencetak 600 lembar dalam 5 menit. Berapa menit untuk mencetak 900 lembar dengan tiga pencetak yang bekerja pada laju sama?","a":["12","6","9","10","7,5"],"w":[0,0,0,5,0],"why":"Satu pencetak menghasilkan 600 ÷ (4 × 5) = 30 lembar per menit. Tiga pencetak menghasilkan 90 lembar per menit. Waktu yang dibutuhkan 900 ÷ 90 = 10 menit."},
{"id":"DIAG01_7","t":"TIU","topic":"Penalaran logis","q":"Semua laporan yang telah diperiksa diberi nomor. Tidak satu pun laporan di baki merah diberi nomor. Kesimpulan apa yang pasti benar?","a":["Semua laporan yang belum diperiksa ada di baki merah","Laporan tanpa nomor selalu hilang","Semua laporan bernomor sudah diperiksa","Semua laporan telah diperiksa","Tidak ada laporan di baki merah yang telah diperiksa"],"w":[0,0,0,0,5],"why":"Jika ada laporan di baki merah yang sudah diperiksa, laporan itu harus bernomor. Ini bertentangan dengan keterangan kedua. Kita tidak tahu lokasi semua laporan lain."},
{"id":"DIAG01_8","t":"TIU","topic":"Urutan","q":"Empat peserta datang pada waktu berbeda. Tika sebelum Rani, Dedi tepat setelah Rani, dan Rudi bukan pertama atau terakhir. Siapa yang datang kedua?","a":["Rani","Tidak dapat ditentukan","Rudi","Tika","Dedi"],"w":[0,0,5,0,0],"why":"Pasangan Rani dan Dedi tidak bisa di awal karena Tika harus lebih dahulu. Jika keduanya di tengah, Rudi terpaksa di ujung. Maka urutannya Tika, Rudi, Rani, Dedi."},
{"id":"DIAG01_9","t":"TIU","topic":"Rata-rata","q":"Nilai rata-rata delapan peserta 72. Setelah dua peserta bergabung, rata-rata menjadi 75. Berapa rata-rata dua peserta tambahan?","a":["87","84","90","81","78"],"w":[5,0,0,0,0],"why":"Total semula 8 × 72 = 576. Total baru 10 × 75 = 750. Dua peserta menyumbang 174 poin sehingga rata-ratanya 174 ÷ 2 = 87."},
{"id":"DIAG01_10","t":"TKP","topic":"Pelayanan publik","q":"Sistem antrean daring bermasalah. Seorang warga sudah datang dua kali dan mengeluh. Apa yang Anda lakukan?","a":["Berikan panduan pengaduan yang tersedia","Dahulukan warga itu dengan menghapus antrean orang lain","Hubungkan dengan petugas pengaduan dan sertakan riwayat kendala","Minta warga mencoba esok hari tanpa mengecek kendala","Dengarkan, cek nomor layanan, lalu tawarkan jalur cadangan resmi beserta waktu tindak lanjut"],"w":[3,1,4,2,5],"why":"Respons terbaik menggabungkan empati, tindakan, dan kepastian lanjutan. Merujuk dengan riwayat kendala tetap membantu, tetapi jalur cadangan yang bisa langsung dipakai lebih menyelesaikan masalah."},
{"id":"DIAG01_11","t":"TKP","topic":"Kerja sama","q":"Dua anggota tim membuat laporan menggunakan periode data berbeda. Tenggat tinggal sehari. Respons Anda?","a":["Hubungi penanggung jawab untuk memastikan periode yang benar sebelum koreksi","Gabungkan angka tanpa menjelaskan perbedaan","Sepakati periode yang diminta, bagi tugas koreksi dan periksa hasil bersama","Tandai selisih agar dibahas pada rapat","Pilih data yang paling baru tanpa konfirmasi"],"w":[4,1,5,3,2],"why":"Memastikan periode menghindari kesalahan. Membagi koreksi dan memeriksa hasil juga menangani tenggat. Data terbaru belum tentu sesuai periode permintaan."},
{"id":"DIAG01_12","t":"TKP","topic":"Teknologi informasi","q":"Anda perlu menyusun ringkasan dari dokumen internal yang memuat nomor identitas. Apa pendekatan paling tepat?","a":["Periksa izin pemrosesan, minimalkan data dan gunakan sarana resmi dengan peninjauan akhir","Kirim dokumen lengkap ke akun pribadi untuk dikerjakan di rumah","Bagikan dokumen lewat tautan terbuka","Susun ringkasan manual di sistem internal tanpa mengecek kebutuhan seluruh kolom","Minta arahan pengelola data terlebih dahulu"],"w":[5,2,1,3,4],"why":"Periksa tujuan dan kewenangan sebelum mengolah data. Mengurangi data dan meninjau hasil melindungi privasi sekaligus menjaga ketepatan. Meminta arahan tepat jika aturan belum jelas."},
{"id":"DIAG01_13","t":"TKP","topic":"Profesionalisme","q":"Seusai mengirim rekap bulanan, Anda menemukan dua baris terhitung ganda. Apa langkah terbaik?","a":["Ganti berkas lama diam-diam","Beritahu penerima, periksa dampak, lalu kirim versi koreksi dengan catatan perubahan","Laporkan temuan beserta perkiraan dampak kepada penanggung jawab","Biarkan karena selisihnya kecil","Siapkan koreksi untuk pertemuan berikutnya"],"w":[2,5,4,1,3],"why":"Penerima perlu tahu agar tidak memakai angka lama. Penjelasan perubahan membuat jejak koreksi dapat ditelusuri dan mencegah salah versi."},
{"id":"DIAG01_14","t":"TKP","topic":"Sosial budaya","q":"Peserta dari kelompok kecil tidak sempat menyampaikan pendapat dalam lokakarya. Anda menjadi fasilitator. Pilihan Anda?","a":["Anggap diam sebagai persetujuan","Undang kelompok yang belum berbicara untuk memberi masukan","Tampung pendapat mereka hanya jika ada sisa waktu","Atur giliran yang adil dan sediakan cara tertulis agar semua usul dipertimbangkan","Perpanjang sesi tanya jawab terbuka"],"w":[1,4,2,5,3],"why":"Kesempatan yang merata memerlukan pengaturan aktif. Menambah waktu saja belum mengatasi dominasi pembicara. Jalur tertulis membantu orang yang enggan berbicara di depan umum."}]}
function laSets_(bank){
 const sub=(a,b)=>['TWK','TIU','TKP'].flatMap(t=>bank.filter(q=>q.t===t).slice(a,b)).map(q=>q.id);
 return [{id:'skd24a',name:'Pola 2024 · Latihan dasar',minutes:30,price:0,ids:sub(0,10)}, {id:'skd26a',name:'Simulasi 2026 · SKD lengkap',minutes:100,price:0,ids:bank.map(x=>x.id)}, {id:'skd27a',name:'Prediksi 2027 · Latihan lanjutan',minutes:30,price:0,ids:sub(10,20)}];
}

// CPNS — materi baru tidak mengubah pilihan pada percobaan terdahulu.
function laReading_(){return [
 {
  "id": "BACA01_0",
  "t": "TWK",
  "topic": "Gagasan utama",
  "q": "Perpustakaan desa menambah jam buka hingga malam. Kunjungan pekerja meningkat, tetapi siswa yang tinggal jauh masih sulit pulang karena angkutan berhenti sore hari. Pengelola kini mencoba layanan pinjam keliling untuk wilayah tersebut.\n\nApa gagasan utama bacaan?",
  "a": [
   "Penambahan jam buka menurunkan kunjungan siswa.",
   "Perpustakaan akan menghentikan jam buka malam dan menggantinya dengan layanan keliling.",
   "Akses perpustakaan perlu disesuaikan dengan hambatan tiap kelompok.",
   "Pekerja menjadi kelompok peminjam buku terbesar di desa.",
   "Perubahan jadwal angkutan merupakan tanggung jawab perpustakaan."
  ],
  "w": [
   0,
   0,
   5,
   0,
   0
  ],
  "why": "Cari hubungan antara masalah dan tindakan. Jam malam membantu pekerja, sedangkan kendala transportasi siswa memerlukan cara lain. Gagasan utama harus mencakup kedua kelompok.",
  "feedback": [
   "Sulit pulang tidak membuktikan jumlah kunjungan turun.",
   "Layanan keliling sedang dicoba. Tidak ada rencana menutup layanan malam.",
   "Mencakup manfaat jam malam dan alasan uji layanan keliling.",
   "Kenaikan kunjungan tidak menunjukkan peringkat jumlah peminjam.",
   "Teks tidak menetapkan pihak yang mengatur angkutan."
  ]
 },
 {
  "id": "BACA01_1",
  "t": "TIU",
  "topic": "Syarat perlu",
  "q": "Semua permohonan yang disetujui mendapat nomor registrasi. Sebagian permohonan yang masih ditelaah juga mendapat nomor registrasi. Berkas Lina sudah memiliki nomor registrasi.\n\nApa yang pasti dapat disimpulkan tentang berkas Lina?",
  "a": [
   "Berkas Lina pasti sudah disetujui.",
   "Berkas Lina pasti masih ditelaah.",
   "Berkas Lina dijamin mendapat persetujuan setelah tahap penelaahan.",
   "Nomor diberikan sesudah berkas Lina disetujui.",
   "Status persetujuan Lina belum pasti."
  ],
  "w": [
   0,
   0,
   0,
   0,
   5
  ],
  "why": "Ubah kalimat pertama menjadi panah satu arah. Disetujui → bernomor. Kalimat kedua memberi contoh bahwa berkas bernomor bisa masih ditelaah. Karena itu panahnya tidak boleh dibalik.",
  "feedback": [
   "Membalik arah syarat. Bernomor belum memastikan persetujuan.",
   "Sebagian berkas yang ditelaah memiliki nomor, namun Lina belum tentu termasuk.",
   "Teks tidak memberikan jaminan keputusan pada masa depan.",
   "Urutan penerbitan nomor untuk Lina tidak disebutkan.",
   "Dua status berbeda sama-sama memungkinkan adanya nomor."
  ]
 },
 {
  "id": "BACA01_2",
  "t": "TIU",
  "topic": "Membaca persentase",
  "q": "Pada April, 60 dari 80 permintaan selesai tepat waktu. Pada Mei, 72 dari 100 permintaan selesai tepat waktu. Standar waktu pelayanan tidak berubah.\n\nBagaimana perubahan persentase permintaan yang selesai tepat waktu dari April ke Mei?",
  "a": [
   "Turun 3 poin persentase.",
   "Naik 12 poin persentase.",
   "Naik 20 poin persentase.",
   "Turun 4 poin persentase.",
   "Tetap karena standar waktunya sama."
  ],
  "w": [
   5,
   0,
   0,
   0,
   0
  ],
  "why": "April = 60 ÷ 80 × 100% = 75%. Mei = 72 ÷ 100 × 100% = 72%. Selisihnya 72 − 75 = −3 poin persentase. Jumlah yang selesai naik, tetapi proporsinya turun.",
  "feedback": [
   "Kedua bulan dibandingkan memakai penyebut yang sesuai.",
   "12 adalah selisih banyak permintaan tepat waktu.",
   "20% adalah kenaikan relatif jumlah 60 menjadi 72.",
   "4% adalah penurunan relatif terhadap 75%, berbeda dari selisih poin persentase.",
   "Standar sama tidak menjamin hasil sama."
  ]
 },
 {
  "id": "BACA01_3",
  "t": "TWK",
  "topic": "Ketepatan informasi",
  "q": "Mulai Senin, warga yang telah menerima pesan konfirmasi dapat mengambil dokumen di loket B. Warga yang belum menerima pesan diminta memeriksa status melalui portal sebelum datang. Layanan loket A tetap seperti biasa.\n\nPilih ringkasan yang mempertahankan syarat dan waktu pengumuman.",
  "a": [
   "Mulai Senin seluruh warga dapat mengambil dokumen langsung di loket B karena semua layanan sudah dipindahkan dari loket A.",
   "Warga tanpa konfirmasi harus datang ke loket A mulai Senin.",
   "Loket A ditutup setelah layanan pengambilan dokumen berpindah.",
   "Mulai Senin, penerima konfirmasi bisa mengambil dokumen di B. Yang lain perlu mengecek portal sebelum datang.",
   "Mulai Senin warga yang mengecek portal bisa mengambil dokumen tanpa konfirmasi."
  ],
  "w": [
   0,
   0,
   0,
   5,
   0
  ],
  "why": "Tandai tiga batas informasi, yaitu mulai Senin, sudah mendapat konfirmasi, dan langkah bagi yang belum. Coba cocokkan masing-masing batas dengan ringkasan.",
  "feedback": [
   "Kata seluruh dan hanya memperluas aturan.",
   "Tidak ada perintah menuju loket A.",
   "Loket A justru tetap beroperasi.",
   "Waktu, kelompok penerima dan langkah pengecekan dipertahankan.",
   "Mengecek portal tidak menggantikan konfirmasi."
  ]
 },
 {
  "id": "BACA01_4",
  "t": "TIU",
  "topic": "Urutan bersyarat",
  "q": "Empat berkas K, L, M, dan N diperiksa satu per satu. K harus lebih dulu dari M. L diperiksa tepat setelah K. N tidak boleh terakhir.\n\nUrutan pemeriksaan mana yang memenuhi semua syarat?",
  "a": [
   "K – L – M – N",
   "N – K – L – M",
   "K – N – L – M",
   "M – K – L – N",
   "N – L – K – M"
  ],
  "w": [
   0,
   5,
   0,
   0,
   0
  ],
  "why": "Gabungkan K dan L sebagai satu blok karena keduanya harus berurutan. Letakkan M setelah blok itu. Setelah itu periksa apakah N ada di posisi terakhir.",
  "feedback": [
   "N berada di posisi terakhir.",
   "Blok K–L utuh, M sesudah K, dan N berada di awal.",
   "N menyela K dan L.",
   "M mendahului K dan N berada di akhir.",
   "L mendahului K, padahal harus tepat sesudahnya."
  ]
 },
 {
  "id": "BACA01_5",
  "t": "TIU",
  "topic": "Batas simpulan",
  "q": "Sebuah kantor mulai memakai antrean daring pada awal Juli. Rata-rata waktu tunggu turun dari 40 menit pada Juni menjadi 25 menit pada Juli. Pada saat yang sama, kantor juga menambah dua petugas.\n\nPernyataan mana yang paling kuat didukung data?",
  "a": [
   "Dua petugas tambahan pasti tidak memengaruhi waktu tunggu.",
   "Antrean daring mengurangi waktu tunggu setiap warga sebesar 15 menit.",
   "Antrean daring dan petugas tambahan memberi kontribusi yang sama.",
   "Jika dua petugas tambahan dipindahkan, waktu tunggu pasti kembali menjadi 40 menit.",
   "Rata-rata turun 15 menit. Kontribusi tiap faktor belum diketahui."
  ],
  "w": [
   0,
   0,
   0,
   0,
   5
  ],
  "why": "Pisahkan hasil pengamatan dari dugaan penyebab. Pengurangan rata-rata adalah 40 − 25 = 15 menit. Dua perubahan berlangsung bersamaan, sehingga data perbandingan dua bulan ini belum mengisolasi pengaruh masing-masing.",
  "feedback": [
   "Tidak ada pembanding yang mempertahankan jumlah petugas.",
   "Rata-rata tidak menggambarkan perubahan setiap orang.",
   "Data tidak membagi kontribusi kedua faktor.",
   "Angka bulan depan tidak bisa dipastikan dari dua bulan ini.",
   "Selisih dapat dihitung, sedangkan penyebab tunggal belum dapat ditetapkan."
  ]
 }
]}
function laPracticeEdition_(questions){
 const updates={"SKD26v1TKP0":[["Panggil dahulu pemohon yang Anda kenal supaya proses verifikasi berjalan lebih cepat","Buka loket tambahan setelah mendapat izin penanggung jawab","Teruskan antrean lama tanpa mengumumkan perubahan","Jelaskan urutan dan pantau waktu tunggu","Minta warga datang besok tanpa memeriksa kapasitas"],"Loket tambahan menambah kapasitas. Warga yang sudah menunggu juga perlu mengetahui urutannya agar tidak kehilangan giliran."],"SKD26v1TKP1":[["Pandu pengisian, biarkan warga memasukkan data rahasia sendiri","Minta warga datang kembali bersama anggota keluarga yang terbiasa mengisi formulir","Meminta kata sandi agar cepat","Hubungkan warga dengan petugas pendamping layanan daring","Berikan panduan cetak untuk dibaca kembali di rumah"],"Merujuk ke pendamping tepat jika dibutuhkan. Bantuan langsung juga mengatasi kendala saat itu tanpa mengambil alih kendali akun."],"SKD26v1TKP2":[["Ajak warga ke tempat tenang dan panggil penanggung jawab","Dengarkan, periksa tanda terima, lalu sepakati waktu kabar balik","Salahkan warga di depan antrean","Sampaikan nomor pengaduan umum dan jam layanan pengaduan","Minta ia menunggu tanpa penjelasan"],"Tempat tenang membantu meredakan ketegangan. Tanda terima memberi titik awal penelusuran dan janji kabar balik memberi kepastian."],"SKD26v1TKP3":[["Memilih syarat yang menguntungkan teman","Beri tahu rekan satu loket tentang perbedaan panduan","Minta pengelola portal menjelaskan versi panduan yang ditayangkan","Verifikasi aturan dan selaraskan semua kanal","Terus memakai brosur lama tanpa pengecekan"],"Pengelola portal bisa menjelaskan satu versi. Sumber aturan perlu diperiksa sebelum memperbaiki portal dan bahan cetak sekaligus."],"SKD26v1TKP4":[["Tanyakan cara komunikasi yang disukai dan siapkan panduan sesuai pilihan pemohon","Tuliskan tahapan dengan jelas dan berikan salinan kepada pemohon","Sampaikan seluruh prosedur kepada pendamping tanpa menanyakan preferensi pemohon","Arahkan pemohon ke papan berisi urutan prosedur layanan","Menolak melayani tanpa penerjemah"],"Tulisan bisa membantu, tetapi kebutuhan tiap orang berbeda. Menanyakan preferensi menghindari asumsi tentang cara komunikasi yang nyaman."],"SKD26v1TKP5":[["Konsultasikan keadaan pemohon kepada penanggung jawab loket","Cek aturan penutupan dan pastikan tindak lanjut","Jelaskan jadwal pelayanan pada hari kerja berikutnya","Menghapus nomor antreannya","Meminta pemohon menunggu di luar tanpa kepastian"],"Koordinasi membantu menetapkan kewenangan. Pemohon yang sudah mengantre masih memerlukan jawaban apakah dilayani sekarang atau kapan akan dilayani."],"SKD26v1TKP6":[["Tambahkan kotak saran di setiap titik layanan yang ramai","Keluarkan semua ulasan yang tidak memuaskan dari laporan untuk memperbaiki indeks","Ganti tampilan laporan saja","Wawancarai sejumlah pengguna tentang pengalaman terakhir mereka","Uji perbaikan atas keluhan berulang dan ukur hasilnya"],"Wawancara membantu mengenali penyebab. Bandingkan hasil sebelum dan setelah perubahan untuk mengetahui apakah masalah berkurang."],"SKD26v1TKP7":[["Meloloskan berkas tanpa dasar","Bacakan daftar persyaratan pada pedoman pelayanan","Jelaskan syarat dan cari cara sah agar warga tak perlu kembali","Diskusikan kemungkinan pengecualian dengan penanggung jawab layanan","Minta warga kembali membawa berkas lengkap sebelum membahas kendala perjalanan"],"Konsultasi membantu ketika kewenangan terbatas. Cari cara pemenuhan yang sah, misalnya kanal daring jika tersedia, tanpa menjanjikan pengecualian."],"SKD26v1TKP8":[["Menunggu unit lain menyesuaikan","Pertemukan kedua penanggung jawab untuk membahas definisi data","Sepakati definisi dan uji dengan sampel","Mengganti definisi sepihak tanpa catatan","Catat perbedaan istilah di lampiran laporan gabungan"],"Kesepakatan lisan masih bisa ditafsirkan berbeda. Coba klasifikasikan catatan yang sama di kedua unit dan bandingkan hasilnya."],"SKD26v1TKP9":[["Rotasi waktu rapat dan beri rekan kesempatan tertulis untuk menanggapi keputusan","Mengeluarkan rekan dari keputusan","Bagikan rekaman rapat kepada rekan sesuai izin peserta","Meminta rekan mengejar sendiri","Cari satu waktu tetap yang lebih cocok bagi rekan tersebut"],"Satu jadwal baru mungkin hanya memindahkan beban. Rotasi membaginya dan tanggapan tertulis membuat anggota yang tidak hadir tetap bisa berkontribusi."],"SKD26v1TKP10":[["Menyudutkan mitra di media sosial","Hubungi koordinator mitra untuk menyepakati ulang jadwal kirim","Sepakati tenggat baru dan dahulukan bahan paling mendesak","Tunggu kiriman lengkap sebelum memikirkan perubahan jadwal tim","Kirim pengingat tertulis beserta jadwal pengiriman awal"],"Tanggal baru memberi kepastian. Pengiriman bertahap juga memungkinkan tim mulai mengerjakan bagian yang paling terpengaruh."],"SKD26v1TKP11":[["Tanyakan kendala secara pribadi dan tawarkan masukan tertulis","Sebarkan agenda dan daftar pertanyaan sebelum rapat","Memaksa ia selalu menjadi pembicara","Beri nilai kontribusi nol hanya berdasarkan banyaknya tanggapan lisan dalam rapat","Undang anggota baru menyampaikan pendapat saat rapat berlangsung"],"Undangan terbuka bisa membantu, tetapi bisa juga membuat orang merasa disorot. Percakapan pribadi membantu memilih cara berpartisipasi yang sesuai."],"SKD26v1TKP12":[["Hubungi kedua koordinator untuk membicarakan pekerjaan yang tumpang tindih","Petakan duplikasi dan bagi tanggung jawab","Hapus pekerjaan tim lain","Catat pekerjaan ganda dalam laporan efisiensi bulanan","Lanjut sendiri sampai ada teguran"],"Pertemuan membuka koordinasi. Membandingkan keluaran mengungkap bagian mana yang bisa digabung serta siapa yang tetap perlu mengerjakannya."],"SKD26v1TKP13":[["Bahas isi kritik dengan tim teknis dalam rapat internal","Balas dengan membandingkan capaian tim sendiri dan capaian instansi mitra","Menghentikan komunikasi","Minta contoh kasus dari mitra, uji temuannya lalu sampaikan hasil pemeriksaan","Masukkan kritik mitra ke agenda evaluasi berikutnya"],"Diskusi internal membantu memahami kritik. Contoh nyata memungkinkan pengujian dan memberi mitra jawaban yang dapat diperiksa."],"SKD26v1TKP14":[["Mengaku mendapat mandat tanpa konfirmasi","Kirimkan materi presentasi kepada seluruh peserta pertemuan","Tunjuk pengganti pembicara berdasarkan kesepakatan anggota tim","Pastikan mandat, bagi peran dan berlatih singkat","Tunggu hingga acara dimulai"],"Pembicara pengganti perlu tahu batas keputusan yang boleh diambil. Latihan singkat juga menemukan bagian yang belum ada penanggung jawabnya."],"SKD26v1TKP15":[["Periksa hak akses dan tawarkan ringkasan tanpa identitas","Mintalah penilaian petugas pelindungan data atas permintaan mitra","Tahan pengiriman sambil membaca kebijakan data internal","Bagikan seluruh basis data","Kirim sampel data identitas tanpa izin"],"Minta telaah bila perlu. Jika tujuan cukup dipenuhi lewat ringkasan, data per orang tidak perlu dikirim. Pastikan ringkasan tidak mengungkap identitas."],"SKD26v1TKP16":[["Undang kelompok yang belum mendapat giliran","Batasi hak bicara hanya untuk kelompok dengan jumlah perwakilan terbanyak dalam forum","Catat hanya usulan yang paling sering diteriakkan peserta forum","Atur giliran dan terima masukan tertulis","Perpanjang sesi tanya jawab untuk seluruh peserta yang hadir"],"Menunjuk perwakilan membantu sebagian peserta. Giliran yang jelas dan jalur tertulis juga menjangkau orang yang enggan berbicara di forum besar."],"SKD26v1TKP17":[["Anggap keberatan sebagai urusan pribadi","Memberi sanksi atas ibadah","Siapkan sesi pengganti bagi yang berhalangan","Kirim rangkuman lengkap acara kepada rekan yang berhalangan hadir","Cari jadwal bersama setelah menanyakan kebutuhan peserta"],"Sesi pengganti membuka akses ke materi. Mencari waktu bersama sejak awal memungkinkan semua pihak ikut mengambil keputusan."],"SKD26v1TKP18":[["Merekam dan membagikan lelucon","Diam meski rekan tampak terganggu","Bicarakan lelucon itu secara pribadi dengan pembuatnya","Alihkan topik ke agenda pekerjaan yang akan dibahas","Hentikan ejekan dengan sopan dan dukung rekan"],"Teguran pribadi bisa mencegah pengulangan. Menghentikan ejekan saat terjadi juga menunjukkan kepada orang yang menjadi sasaran bahwa ia didukung."],"SKD26v1TKP19":[["Tambahkan daftar arti istilah teknis pada bagian akhir materi","Menyalahkan tingkat pendidikan warga","Libatkan penerjemah yang memahami konteks setempat","Uji penjelasan sederhana bersama warga dan revisi materi","Ulangi seluruh paparan dengan tempo lebih cepat agar ada waktu bertanya"],"Terjemahan belum tentu menyederhanakan konsep. Minta warga menjelaskan kembali pesan utama untuk menemukan bagian yang masih membingungkan."],"SKD26v1TKP20":[["Gunakan kriteria terbuka dan catat alasan penilaian","Meminta calon daerah lain mundur","Beri semua calon waktu yang sama untuk memaparkan pengalaman","Menerima usulan berdasarkan kedekatan wilayah","Ingatkan panitia agar menilai secara objektif"],"Imbauan objektif perlu diterjemahkan menjadi ukuran yang sama bagi setiap calon. Catatan alasan memungkinkan keputusan ditinjau kembali."],"SKD26v1TKP21":[["Tutup akses bagi pengguna kursi roda","Pasang penunjuk arah menuju jalur sementara yang bisa digunakan","Usulkan pemeriksaan aksesibilitas oleh tim fasilitas","Pindahkan masalah ke pengunjung","Uji jalur bersama pengguna dan prioritaskan perbaikan"],"Pemeriksaan teknis berguna. Pengguna juga dapat menunjukkan hambatan nyata seperti ruang putar yang tidak cukup meski pintu masuk dapat dilewati."],"SKD26v1TKP22":[["Minta satu pihak mengikuti gaya komunikasi pihak yang lebih senior","Kirim pedoman komunikasi kantor kepada masing-masing pihak","Dengarkan penjelasan kedua pihak secara terpisah","Klarifikasi maksud bersama dan sepakati cara berkomunikasi","Nyatakan bahwa gaya komunikasi salah satu budaya lebih rendah daripada budaya lain"],"Mendengar kedua pihak membantu memetakan masalah. Kesepakatan tentang makna dan cara konfirmasi membantu mencegah salah paham berikutnya."],"SKD26v1TKP23":[["Abaikan pesan tersebut dan jangan teruskan kepada rekan lain","Konfirmasi pesan ke tim TI melalui kontak internal","Teruskan tautan ke grup umum untuk ditanyakan","Masukkan kata sandi untuk mencoba","Laporkan pesan dan cek layanan lewat alamat resmi"],"Konfirmasi membantu diri sendiri. Pelaporan juga memberi tim berwenang kesempatan memperingatkan pengguna lain. Jangan membuka tautan yang diragukan."],"SKD26v1TKP24":[["Terbitkan dengan catatan mungkin salah","Cocokkan setiap klaim dengan sumber lalu koreksi selisih","Hapus rujukan agar kesalahan tidak tampak","Tunda penggunaan ringkasan sampai pembahasan tim berikutnya","Tahan publikasi dan minta penelaah kedua memeriksanya"],"Penelaah kedua berguna, tetapi acuannya tetap dokumen asli. Periksa angka, syarat dan pengecualian yang dapat mengubah makna."],"SKD26v1TKP25":[["Unggah seluruh berkas ke aplikasi publik","Singkat nama warga tetapi pertahankan nomor identitas di aplikasi AI umum","Jika diizinkan, gunakan alat resmi, minimalkan data dan telaah hasil","Susun surat secara manual memakai templat resmi instansi","Tanyakan ketentuan penggunaan AI kepada pengelola informasi"],"Penyusunan manual tetap sah. Jika AI diperlukan, izin alat saja tidak cukup. Batasi data yang diproses dan pastikan hasil diperiksa oleh penyusun."],"SKD26v1TKP26":[["Ambil angka paling menguntungkan","Mintalah pemilik data memeriksa perbedaan angka","Cocokkan dengan sumber dan tetapkan satu versi terkendali","Pilih berkas paling baru tanpa cek","Arsipkan ketiga versi beserta tanggal pembaruan masing-masing"],"Pemeriksaan menemukan selisih hari ini. Satu versi acuan dengan hak ubah terbatas juga mengurangi risiko angka kembali bercabang."],"SKD26v1TKP27":[["Kirim kode ke atasan untuk diteruskan","Tolak berbagi kode dan bantu ajukan akses pribadi","Rujuk rekan ke pusat bantuan untuk memulihkan akses","Tolak permintaan kode tanpa menjelaskan langkah berikutnya","Kirim langsung ke grup"],"Keduanya menjaga kode tetap rahasia. Akses pribadi juga membuat tanggung jawab penggunaan akun lebih jelas."],"SKD26v1TKP28":[["Latih tugas sehari-hari dan evaluasi kendala staf","Umumkan nama pegawai paling lambat di depan peserta agar mereka termotivasi belajar","Tunggu setiap staf mempelajari aplikasi baru secara mandiri saat ada waktu","Adakan demonstrasi disertai tanya jawab","Bagikan panduan penggunaan aplikasi kepada setiap anggota tim"],"Demonstrasi menunjukkan caranya. Mencoba sendiri memperlihatkan apakah staf dapat menyelesaikan tugas dan di bagian mana mereka memerlukan bantuan."],"SKD26v1TKP29":[["Hubungi tim TI untuk segera menangani akses yang keliru","Minta penerima tidak membuka tautan sampai ada pemberitahuan baru","Batasi akses sesuai wewenang, laporkan dan catat dampak","Menghapus jejak tanpa pelaporan","Menunggu penerima memberi kabar"],"Permintaan ke tim TI penting. Bila berwenang, batasi akses segera sambil melapor agar paparan tidak berlanjut selama menunggu respons."],"SKD26v1TKP30":[["Tambahkan petunjuk memperbesar halaman di bagian atas dasbor","Tawarkan tampilan tabel yang lebih mudah dibaca","Sarankan semua orang membeli laptop","Uji beberapa ukuran layar ponsel lalu sederhanakan tampilan informasi yang paling dicari","Hapus akses seluler"],"Tabel dapat membantu sebagian pengguna. Uji apakah informasi penting dan tombol dapat ditemukan di layar kecil tanpa menggulir ke samping."],"SKD26v1TKP31":[["Siapkan catatan koreksi untuk dibahas pada rapat mendatang","Ganti berkas yang dibagikan tanpa mengabari penerima tentang koreksinya","Menyalahkan anggota tim lain","Segera beri tahu penerima dan kirim revisi sesuai prosedur","Laporkan kesalahan dan dampaknya kepada atasan"],"Atasan perlu mengetahui dampaknya. Penerima laporan juga perlu tahu versi mana yang harus dipakai agar keputusan tidak didasarkan pada angka keliru."],"SKD26v1TKP32":[["Minta penanggung jawab menentukan urutan kedua tugas","Berjanji selesai sambil mengabaikan satu tugas","Bandingkan dampak dan sepakati prioritas sesuai kapasitas","Dahulukan yang paling menarik tanpa koordinasi","Kerjakan tugas menurut urutan waktu diterima oleh unit"],"Arahan atasan membantu menyelesaikan konflik. Informasi tentang dampak dan kapasitas membuat keputusan prioritas lebih terukur."],"SKD26v1TKP33":[["Bagikan kepada tim tanpa pelaporan","Simpan hadiah tanpa memakainya sambil memeriksa aturan internal","Tolak atau tangani sesuai prosedur dan laporkan melalui kanal resmi","Simpan hadiah untuk digunakan sendiri karena penilaian tender telah selesai dilakukan","Segera minta arahan unit kepatuhan tanpa memakai hadiah"],"Meminta arahan merupakan langkah awal. Tindak lanjut perlu mengikuti prosedur agar penerimaan atau penolakan tercatat dan dapat ditinjau."],"SKD26v1TKP34":[["Minta penjelasan tentang standar hasil dan dukungan yang tersedia","Mengaku ahli agar dianggap mampu","Terima tugas dan tenggat yang diminta sebelum mempertimbangkan risiko teknis","Pelajari panduan tugas secara mandiri sebelum menyanggupi","Jelaskan batas kemampuan dan usulkan pendampingan ahli"],"Memahami standar membantu memperkirakan kesulitan. Keterbukaan tentang kompetensi memberi atasan kesempatan mengatur bantuan sebelum mutu pekerjaan terganggu."],"SKD26v1TKP35":[["Perbarui daftar tugas dan bagikan kepada seluruh anggota proyek","Temukan hambatan, sepakati langkah pemulihan dan pantau hasil","Adakan rapat koordinasi untuk membagi pekerjaan","Tunda pelaporan sampai selesai","Laporkan progres fiktif"],"Pembagian ulang belum tentu mengatasi penyebab keterlambatan. Periksa hambatan dahulu, kemudian tetapkan langkah dan waktu pemeriksaan berikutnya."],"SKD26v1TKP36":[["Tutup tiket tanpa penyelesaian","Bagikan catatan pekerjaan pada akhir setiap giliran jaga","Catat kasus terbuka dan pastikan sif berikutnya menerimanya","Serahkan informasi hanya jika ditanya","Tetapkan penanggung jawab untuk tiap keluhan yang masuk"],"Nama penanggung jawab belum memastikan informasi berpindah. Konfirmasi penerimaan menutup celah ketika petugas berganti."],"SKD26v1TKP37":[["Bicarakan secara pribadi dengan rekan setelah rapat selesai","Simpan catatan kontribusi pribadi untuk pekerjaan berikutnya","Hindari semua proyek kelompok berikutnya agar masalah tidak berulang","Klarifikasi bukti kontribusi dan sepakati pembagian kredit","Balas dengan menyebut seluruh pekerjaan tim sebagai hasil analisis pribadi Anda"],"Pembicaraan pribadi baik sebagai awal. Bukti dan kesepakatan pencantuman nama membantu memulihkan pengakuan atas pekerjaan yang sudah dilakukan."],"SKD26v1TKP38":[["Utamakan keselamatan dan laporkan ke pihak berwenang tanpa menyebarkannya","Hindari perdebatan sambil mencari panduan pelaporan yang berlaku","Mengajak konfrontasi langsung","Segera beri tahu moderator yang bertugas di kanal tersebut","Meneruskan konten ke grup umum"],"Moderator dapat membatasi konten. Ajakan kekerasan yang spesifik juga memerlukan penanganan pihak yang berwenang menjaga keselamatan."],"SKD26v1TKP39":[["Biarkan rumor berkembang","Sebarkan foto warga","Ingatkan rekan agar menerapkan asas nondiskriminasi","Alihkan percakapan kembali ke agenda pelayanan warga","Tolak pelabelan dan minta dasar perilaku yang relevan"],"Pakaian bukan bukti ancaman. Mengubah dasar penilaian ke perilaku yang dapat diverifikasi membantu mencegah keputusan diskriminatif."],"SKD26v1TKP40":[["Laporkan pesan kepada pengelola kanal untuk ditinjau","Laporkan dan berikan klarifikasi terverifikasi tanpa mengulang hasutan","Hentikan penerusan pesan itu di percakapan yang Anda ikuti","Tambahkan komentar provokatif","Teruskan pesan dengan tanda tanya agar penerima menilai sendiri kebenarannya"],"Laporan menangani sumber penyebaran. Klarifikasi yang terverifikasi membantu orang yang sudah menerima pesan tanpa memperluas hasutan."],"SKD26v1TKP41":[["Tegakkan aturan dialog dan kembali ke kepentingan bersama","Beri waktu jeda dan ingatkan kembali etika forum","Tunda pembahasan topik yang memicu ketegangan sampai pertemuan lain","Biarkan ejekan berlangsung","Mengusir kelompok berdasarkan agama"],"Jeda dapat menurunkan ketegangan. Fasilitator juga perlu memberi arah diskusi yang memungkinkan pihak berbeda tetap berpartisipasi."],"SKD26v1TKP42":[["Laporkan kritik itu sebagai ancaman meskipun Anda mengetahui isi laporan tersebut tidak benar","Bedakan kritik dari ancaman dan arahkan ke kanal masukan","Tanyakan bukti perilaku yang dinilai mengancam keselamatan","Membatasi kritik tanpa dasar","Sarankan pertemuan untuk mendengar penjelasan pegawai itu"],"Meminta bukti mencegah tuduhan tanpa dasar. Kritik yang disampaikan secara damai juga perlu memperoleh jalur tindak lanjut."],"SKD26v1TKP43":[["Memenuhi permintaan itu","Sampaikan usulan itu kepada panitia untuk dibahas setelah acara","Tegaskan kriteria setara dan tangani usulan sesuai aturan","Ingatkan peserta tentang tata tertib yang sudah disepakati","Serahkan keputusan tentang keikutsertaan peserta itu pada suara mayoritas"],"Pengingat umum masih bisa ditafsirkan berbeda. Kriteria yang relevan dengan kegiatan memperjelas mengapa pengecualian diskriminatif tidak tepat."],"SKD26v1TKP44":[["Ikuti prosedur keselamatan dan teruskan arahan resmi petugas","Menyebarkan kabar yang belum terverifikasi","Cari keterangan resmi tentang situasi dari tempat yang aman","Mengajak peserta mencari sendiri sumber ancaman","Segera hubungi petugas keamanan yang bertanggung jawab di lokasi"],"Menghubungi petugas penting. Koordinasi sesuai prosedur dan arahan resmi membantu peserta bertindak tanpa memperbesar kepanikan."]};
 return questions.map(item=>{const row=updates[item.id];return Array.isArray(row)?{...item,a:row[0],why:row[1]}:item});
}

// Program aktif ditentukan server. Profil dan hasil tidak menerima alamat akun dari klien.
function laProgramItems_(code){
 const pppk={
 "guru": [
  [
   "Seorang siswa bisa menghitung 3 × 4, tetapi gagal saat soal berbentuk cerita. Apa langkah diagnostik paling langsung?",
   [
    "Menambah jumlah soal hitung",
    "Meminta siswa menggambar kelompok benda dari cerita",
    "Menjelaskan kembali tabel perkalian"
   ],
   1,
   "Gambar memperlihatkan apakah siswa mampu mengubah cerita menjadi kelompok yang sama banyak."
  ],
  [
   "Setelah diskusi, guru ingin mengetahui pemahaman setiap siswa. Bukti mana paling sesuai?",
   [
    "Jumlah kelompok yang menyelesaikan tugas",
    "Catatan ketua kelompok",
    "Jawaban individu atas satu kasus baru beserta alasannya"
   ],
   2,
   "Jawaban individu memperlihatkan cara berpikir setiap siswa ketika menerapkan konsep."
  ],
  [
   "Sebagian siswa salah menjumlahkan pecahan karena menjumlahkan penyebut. Apa tindak lanjut paling terarah?",
   [
    "Gunakan potongan kertas untuk menunjukkan perlunya satuan yang sama",
    "Ganti topik lalu ulangi soal pada akhir semester",
    "Berikan contoh penjumlahan bilangan bulat"
   ],
   0,
   "Potongan dengan ukuran berbeda membantu siswa memahami mengapa penyebut harus disamakan."
  ]
 ],
 "teknis": [
  [
   "Dua unit mengirim daftar penerima dengan nama yang sama. Apa langkah tepat sebelum menggabungkan baris?",
   [
    "Hapus semua nama kembar",
    "Ambil berkas yang lebih panjang",
    "Cocokkan ID penerima yang sah dan periksa perbedaan"
   ],
   2,
   "Nama sama belum membuktikan identitas sama. ID yang tervalidasi membantu membedakan duplikasi dan orang berbeda."
  ],
  [
   "Ada 80 permohonan. Sebanyak 60 selesai tepat waktu. Berapa persentasenya?",
   [
    "75%",
    "60%",
    "80%"
   ],
   0,
   "Yang ditanya adalah bagian tepat waktu dari semua permohonan. Bagi 60 dengan 80, sederhanakan menjadi 3/4, lalu kalikan 100%. Hasilnya 75%. Angka 60 sendiri masih berupa jumlah permohonan."
  ],
  [
   "Dua versi laporan memuat total berbeda. Dari mana pemeriksaan dimulai?",
   [
    "Pilih angka dari berkas terbaru",
    "Bandingkan periode, definisi dan data sumber",
    "Rata-ratakan keduanya"
   ],
   1,
   "Satu laporan mungkin mencakup sebulan penuh dan yang lain baru sampai pertengahan bulan. Samakan periode, definisi dan sumber sebelum mencari selisih. Rata-rata dua angka yang berbeda cakupan tidak menjelaskan penyebabnya."
  ]
 ],
 "kesehatan": [
  [
   "Dua unit melaporkan jumlah kunjungan berbeda. Satu menghitung pasien unik dan satu menghitung setiap kedatangan. Apa langkah awal?",
   [
    "Gabungkan dua angka",
    "Samakan definisi indikator sebelum membandingkan",
    "Pakai angka paling besar"
   ],
   1,
   "Bayangkan satu pasien datang tiga kali. Laporan pasien unik mencatat satu orang, sedangkan laporan kunjungan mencatat tiga kedatangan. Sepakati dulu apa yang dihitung sebelum membandingkan hasil dua unit."
  ],
  [
   "Laporan publik hanya membutuhkan total kunjungan per bulan. Bentuk data mana paling sesuai?",
   [
    "Rekap bulanan tanpa identitas individu",
    "Daftar nama dan tanggal kunjungan",
    "Salinan daftar pendaftaran"
   ],
   0,
   "Tujuannya hanya menghitung kunjungan per bulan. Jumlah bulanan sudah menjawab kebutuhan tersebut. Nama dan salinan pendaftaran tidak menambah informasi yang diperlukan untuk membaca tren."
  ],
  [
   "Dari 120 jadwal layanan, 15 dibatalkan dan sisanya terlaksana. Berapa yang terlaksana?",
   [
    "95",
    "115",
    "105"
   ],
   2,
   "Dari 120 jadwal, keluarkan 15 yang dibatalkan. Kurangi 10 lalu 5 sehingga diperoleh 105. Periksa dengan menjumlahkan 105 jadwal terlaksana dan 15 batal, kembali menjadi 120."
  ]
 ]
};
 if(Object.prototype.hasOwnProperty.call(pppk,code))return pppk[code];
 const maths=[["Ada 3 apel. Ibu memberi 2 apel lagi. Berapa apel sekarang?","4|5|6",1,"Mulai dari 3 apel. Tambahkan satu apel menjadi 4, lalu satu lagi menjadi 5. Jadi, ada 5 apel."],["Ada 24 buku. Delapan dipinjam. Berapa yang tersisa?","16|18|32",0,"Delapan buku keluar dari rak. Ambil 4 dari 24 hingga tersisa 20. Ambil 4 lagi, tersisa 16 buku."],["Empat kotak masing-masing berisi 6 pensil. Berapa jumlah pensil?","10|20|24",2,"Gambarlah 4 kotak. Isi setiap kotak dengan 6 titik. Hitung 6, 12, 18, 24. Jadi, ada 24 pensil."],["Satu pita dibagi menjadi 8 bagian sama panjang. Tiga bagian dipakai. Berapa bagian pita yang tersisa?","3/8|5/8|5/3",1,"Ada 8 potong pita sama panjang. Coret 3 yang dipakai. Lima potong tersisa dari 8 potong awal, jadi sisanya 5/8."],["Sebanyak 25% dari 60 buku adalah komik. Berapa buku komik?","15|20|25",0,"25% sama dengan 25/100 atau 1/4. Bagi 60 buku menjadi 4 kelompok sama besar. Satu kelompok berisi 15 buku komik."],["Jarak 3 cm pada peta berskala 1 banding 100.000 mewakili jarak berapa?","300 m|30 km|3 km",2,"Setiap 1 cm di peta mewakili 100.000 cm di lapangan. Jadi 3 cm mewakili 300.000 cm. Karena 100.000 cm = 1 km, jaraknya 3 km."],["Jika 3x + 4 = 25, berapa x?","6|7|9",1,"Kurangi kedua ruas dengan 4 sehingga 3x = 21. Bagi kedua ruas dengan 3 untuk memperoleh x = 7. Cek kembali, 3 × 7 + 4 = 25."],["Segitiga siku-siku memiliki sisi siku-siku 6 cm dan 8 cm. Berapa panjang sisi miring?","10 cm|12 cm|14 cm",0,"Sisi miring berada di depan sudut siku-siku. Kuadrat panjangnya 6² + 8² = 36 + 64 = 100. Panjangnya √100 = 10 cm."],["Manakah pasangan akar x² − 5x + 6 = 0?","1 dan 6|−2 dan −3|2 dan 3",2,"Cari dua bilangan dengan hasil kali 6 dan jumlah 5. Bilangan itu 2 dan 3. Maka (x − 2)(x − 3) = 0, sehingga x = 2 atau x = 3."],["Jika 2 pangkat x = 32, berapa nilai x?","4|5|6",1,"Tuliskan 32 sebagai perkalian berulang, yaitu 2 × 2 × 2 × 2 × 2. Ada lima faktor 2, jadi 2⁵ = 32 dan x = 5."],["Jika f(x) = 2x + 1 dan g(x) = x², berapa f(g(3))?","19|49|13",0,"Kerjakan fungsi di dalam kurung lebih dulu. g(3) = 3² = 9. Masukkan 9 ke fungsi luar sehingga f(9) = 2 × 9 + 1 = 19."],["Dua koin adil dilempar secara independen. Berapa peluang tepat satu sisi angka muncul?","1/4|3/4|1/2",2,"Tuliskan A untuk angka dan G untuk gambar. Kemungkinan setara adalah AA, AG, GA, GG. Hanya AG dan GA memuat tepat satu A, jadi peluangnya 2/4 = 1/2."]],texts=[["Sita menaruh buku di meja. Di mana bukunya?","Di tas|Di lantai|Di meja",2,"Cari kata yang menjawab “di mana”. Sita menaruh buku di meja. Jadi, bukunya ada di atas meja."],["Raka membawa payung karena hujan. Mengapa ia membawa payung?","Karena hujan|Karena lapar|Karena malam",0,"Baca bagian setelah kata “karena”. Hujan membuat Raka perlu membawa payung. Jadi, hujan adalah alasannya."],["Lina menanam cabai. Setiap sore ia menyiramnya. Siapa yang menyiram cabai?","Ibu|Lina|Ayah",1,"Kata “ia” menggantikan nama orang yang sudah disebut. Coba baca “Lina menyiramnya”. Kalimat itu cocok dengan cerita."],["Mula-mula Dito mencuci buah. Kemudian ia memotongnya. Apa yang dilakukan lebih dahulu?","Memotong|Makan|Mencuci",2,"Cari kata “mula-mula” untuk menemukan langkah pertama. Dito mencuci buah dahulu. Setelah bersih, buah baru dipotong."],["Taman makin rindang setelah warga menanam pohon. Apa makna rindang?","Teduh karena banyak daun|Penuh batu|Tidak terawat",0,"Pohon memiliki daun yang menghalangi sinar matahari. Taman menjadi teduh. Itulah petunjuk arti “rindang” dalam kalimat ini."],["Ani mengambil botol isi ulang agar sampah plastik berkurang. Kata agar menyatakan apa?","Waktu|Tujuan|Perbandingan",1,"Coba tanyakan “Untuk apa Ani mengambil botol isi ulang?” Jawabannya agar sampah plastik berkurang. Jadi, kata “agar” menyatakan tujuan."],["Perpustakaan buka lebih lama, tetapi jumlah pengunjung tetap. Apa fungsi tetapi?","Menambahkan|Menyimpulkan|Mempertentangkan",2,"Jam buka yang lebih lama mungkin membuat kita menduga pengunjung bertambah. Ternyata jumlahnya tetap. Kata “tetapi” menunjukkan pertentangan itu."],["Pilih kalimat efektif.","Para siswa membaca buku.|Para siswa-siswa membaca buku.|Siswa membaca banyak buku-buku.",0,"Kata “para” sudah menunjukkan lebih dari satu siswa. Cukup gunakan “para siswa” atau “siswa-siswa”. Pilihan pertama tidak mengulang penanda jamak."],["Sebagian kelas memiliki pojok baca. Apa simpulan yang pasti?","Semua kelas memilikinya.|Ada kelas yang memilikinya.|Tidak satu kelas pun memilikinya.",1,"Kata “sebagian” memastikan ada kelas yang memiliki pojok baca. Kita belum mengetahui jumlah pastinya, sehingga tidak dapat menyimpulkan semua kelas memilikinya."],["Manakah pernyataan berupa opini?","Rapat dimulai pukul tujuh.|Ada 20 peserta.|Rapat itu paling menarik.",2,"Coba periksa lewat catatan rapat. Jam mulai dan jumlah peserta bisa dicek. Penilaian “paling menarik” bisa berbeda bagi setiap orang sehingga termasuk opini."],["Penulis menyatakan jalur sepeda mengurangi kemacetan. Bukti mana yang paling relevan?","Data kemacetan sebelum dan sesudah dengan kondisi sebanding|Warna marka sepeda|Harga sepeda baru",0,"Klaim menyangkut kemacetan. Bandingkan kondisi lalu lintas pada jam dan hari yang sebanding sebelum dan sesudah ada jalur sepeda. Harga sepeda tidak mengukur kemacetan."],["Survei satu kelas menyatakan 80% responden suka membaca. Apa batas simpulan yang paling tepat?","Semua siswa di kota suka membaca.|Hasil menggambarkan responden kelas itu.|Semua sekolah memiliki minat sama.",1,"Responden hanya berasal dari satu kelas. Angka 80% menggambarkan kelompok yang ditanya. Untuk menyimpulkan keadaan seluruh kota, diperlukan sampel yang mewakili kota itu."]];
 const i=Number(code)-1;
 if(!Number.isInteger(i)||i<0||i>=12||String(i+1)!==code)throw Error('Kelas tidak tersedia.');
 return [maths[i],texts[i]].map(([q,a,v,why])=>[q,a.split('|'),v,why]);
}
function laProgramView_(profile,find,put,action,d){
 if(!profile||profile.program==='cpns')return {route:profile?'cpns':'choose'};
 const code=profile.code,program=profile.program,modules=laModules_(program,code);
 const moduleId=action==='programFinish'?d.moduleId:'core';
 const active=modules.find(m=>m.id===moduleId);
 if(!active)throw Error('Modul tidak tersedia.');
 const storeKey=id=>profile.id+'|v1|'+program+'|'+code+(id==='core'?'':'|'+id);
 const items=active.items,key=storeKey(active.id);
 let history=(find('programResult',key)||{}).history||[],review=null;
 if(action==='programFinish'){
  if(d.program!==program||d.code!==code)throw Error('Program berubah. Muat ulang halaman.');
  if(!Array.isArray(d.answers)||d.answers.length!==items.length||!items.every((item,i)=>Number.isInteger(d.answers[i])&&d.answers[i]>=0&&d.answers[i]<item[1].length))throw Error('Jawab semua soal terlebih dahulu.');
  const prior=history.length?history[history.length-1].time:0;
  if(prior!==d.previous)throw Error('Riwayat sudah berubah. Muat ulang halaman.');
  const score=items.filter((x,i)=>x[2]===d.answers[i]).length;
  history=history.concat({time:Date.now(),score}).slice(-10);put('programResult',{id:key,history});
  review=items.map((x,i)=>({answer:d.answers[i],correct:x[2],why:x[3]}));
 }
 return {route:program,code,review,moduleId,modules:modules.map(m=>({id:m.id,title:m.title,topic:m.topic,history:m.id===moduleId?history:(find('programResult',storeKey(m.id))||{}).history||[],items:m.items.map(x=>({q:x[0],a:x[1]}))}))};
}

// Katalog v2. ID modul lama dan kunci riwayat v1 tetap berlaku.
function laModules_(program,code){
 const core=laProgramItems_(code);
 const row=(id,title,topic,items)=>({id,title,topic,items});
 if(program==='pppk'){
  const groups=[["Menentukan prioritas",["Dua laporan jatuh tempo bersamaan. Satu menahan pembayaran warga. Apa langkah awal?",["Kerjakan yang termudah","Bandingkan dampak dan sepakati urutan dengan tim","Tunda keduanya hingga diminta"],1,"Tenggat kedua laporan sama, tetapi akibat keterlambatannya berbeda. Sampaikan risiko pembayaran tertahan, kemudian sepakati urutan dan pembagian kerja agar laporan lain tetap tertangani."],["Tugas mendesak dialihkan kepada anggota baru. Bagaimana memeriksa kesiapan?",["Sepakati hasil, dukungan, dan waktu pemeriksaan","Tunggu hingga tenggat akhir","Hanya kirim dokumen proyek lama"],0,"Minta anggota baru menjelaskan hasil yang harus diserahkan dan bantuan yang ia perlukan. Tentukan waktu pemeriksaan sebelum tenggat agar kesalahpahaman dapat diperbaiki ketika masih ada waktu."],["Tim gagal mencapai target dua minggu berturut-turut. Apa langkah paling berguna?",["Tambah rapat harian tanpa evaluasi","Salin target tim lain","Identifikasi hambatan, uji satu perbaikan dan ukur perubahan"],2,"Mengukur perubahan membantu membedakan perbaikan nyata dari sekadar tambahan kegiatan."]],["Layanan inklusif",["Sebagian warga tidak memahami istilah dalam formulir. Apa yang paling membantu?",["Bagikan ulang formulir","Bacakan formulir lebih cepat","Uji penjelasan sederhana bersama perwakilan warga"],2,"Coba minta beberapa warga mengisi contoh formulir dengan penjelasan baru. Bagian yang masih keliru menunjukkan istilah mana yang perlu diganti. Membaca lebih cepat tidak menyelesaikan hambatan kosakata."],["Rapat didominasi dua peserta. Bagaimana mendapatkan pendapat yang lebih beragam?",["Atur giliran dan sediakan jalur tertulis","Tutup sesi lebih cepat","Ambil suara peserta paling aktif"],0,"Dua suara yang paling sering terdengar belum tentu mewakili semua peserta. Giliran bicara membuka kesempatan yang sama. Jalur tertulis membantu orang yang memerlukan waktu untuk merumuskan gagasan."],["Peserta meminta bantuan komunikasi. Apa langkah pertama?",["Pilihkan pendamping tanpa bertanya","Tanyakan cara yang ia sukai dan tawarkan opsi","Hanya berikan brosur standar"],1,"Mulai dengan bertanya cara komunikasi yang paling nyaman. Sesudah itu tawarkan pilihan yang tersedia. Memilih pendamping tanpa bertanya bisa membuat bantuan tidak sesuai kebutuhan peserta."]],["Integritas dalam situasi kerja",["Anda salah mengirim rekap kepada tim internal. Respons mana menunjukkan tanggung jawab?",["Tunggu sampai ada keluhan","Segera beri tahu penerima, ralat dan perbaiki proses pengecekan","Ganti berkas tanpa pemberitahuan"],1,"Beri tahu tim agar mereka berhenti memakai versi yang salah. Kirim ralat dengan penanda versi dan tambahkan pemeriksaan sebelum pengiriman berikutnya. Mengganti berkas diam-diam bisa menyisakan salinan lama."],["Anda ditanya tentang tugas yang belum pernah Anda lakukan. Apa jawaban paling jujur?",["Ceritakan pengalaman orang lain sebagai pengalaman sendiri","Hindari pertanyaan dengan mengganti topik","Jelaskan batas pengalaman, keterampilan terkait dan cara belajar"],2,"Sebutkan dengan jujur tugas yang belum pernah dilakukan. Berikan contoh keterampilan terkait yang benar-benar Anda miliki, lalu jelaskan cara mempelajari bagian baru. Pengalaman orang lain tidak boleh diklaim sebagai milik sendiri."],["Kerabat ikut dalam seleksi yang Anda nilai. Apa tindakan yang paling tepat?",["Ungkap hubungan dan minta penilai pengganti","Beri nilai tengah tanpa membaca berkas","Tetap menilai tanpa mengungkap hubungan"],0,"Nilai tengah tetap memengaruhi hasil seleksi dan tidak menyelesaikan benturan kepentingan. Laporkan hubungan keluarga dan minta penilai lain agar keputusan dapat dipertanggungjawabkan."]]];
  const advanced=[
  [
    "flow",
    "Manajerial lanjutan",
    "Menilai dampak keputusan",
    [
      [
        "Loket A menyelesaikan 72 dari 90 berkas tepat waktu. Loket B menyelesaikan 51 dari 60. Jika ukuran keberhasilan berupa persentase tepat waktu, bagaimana hasilnya?",
        [
          "A unggul 21 poin persentase",
          "B unggul 5 poin persentase",
          "B unggul 9 poin persentase"
        ],
        1,
        "Hitung proporsi di setiap loket. A mencapai 72/90 = 80% dan B mencapai 51/60 = 85%. Selisihnya 5 poin persentase. Angka 21 hanya selisih jumlah berkas tepat waktu."
      ],
      [
        "Setiap jam masuk 24 berkas. Pendaftaran mampu menangani 30, pemeriksaan 18, dan pengesahan 26 berkas per jam. Jika semua berkas melewati ketiga tahap, tambahan kapasitas mana yang menghentikan pertumbuhan antrean?",
        [
          "Tambah 4 di pemeriksaan",
          "Tambah 8 di pengesahan",
          "Tambah 6 di pemeriksaan"
        ],
        2,
        "Tahap paling lambat adalah pemeriksaan. Setiap jam ada 24 − 18 = 6 berkas tambahan yang tertahan. Dengan kapasitas 24, antrean berhenti bertambah, meski antrean lama belum berkurang."
      ],
      [
        "Tim mencoba formulir baru agar lebih sedikit warga perlu mengulang pengisian. Jumlah pemohon tiap minggu berubah. Ukuran utama mana yang paling sesuai?",
        [
          "Persentase pemohon yang harus mengisi ulang sebelum dan sesudah uji",
          "Jumlah formulir yang dicetak setiap minggu",
          "Rata-rata waktu pelayanan seluruh loket"
        ],
        0,
        "Tujuan uji adalah mengurangi pengisian ulang. Bagi jumlah pemohon yang mengulang dengan seluruh pemohon pada masing-masing periode. Gunakan jenis layanan yang sebanding agar perbandingan lebih adil."
      ],
      [
        "Dua unit memakai istilah “selesai” secara berbeda. Unit A menghitung berkas yang sudah disetujui, unit B menghitung dokumen yang sudah diserahkan. Apa yang perlu dilakukan sebelum membandingkan kinerja?",
        [
          "Bandingkan total per pegawai",
          "Ambil rata-rata kedua total",
          "Sepakati titik akhir lalu hitung ulang dengan definisi yang sama"
        ],
        2,
        "Persetujuan dan penyerahan terjadi pada tahap berbeda. Menyamakan definisi lebih dahulu membuat kedua angka dapat dibandingkan. Membagi angka dengan jumlah pegawai tetap menyisakan perbedaan definisi."
      ],
      [
        "Pekerjaan A memerlukan 2 jam. Sesudah A selesai, B selama 3 jam dan C selama 5 jam dapat berjalan bersamaan. D memerlukan 1 jam setelah B dan C selesai. Berapa waktu minimum seluruh pekerjaan?",
        [
          "6 jam",
          "8 jam",
          "11 jam"
        ],
        1,
        "Sesudah A, tunggu cabang yang paling lama, yaitu C selama 5 jam. B selesai saat C masih berjalan. Totalnya 2 + 5 + 1 = 8 jam. Hasil 11 jam menganggap B dan C berjalan berurutan."
      ],
      [
        "Waktu layanan turun dari 20 ke 15 menit, tetapi keluhan pengisian meningkat. Pimpinan hendak memperluas uji coba. Informasi apa yang paling membantu keputusan itu?",
        [
          "Proporsi kesalahan dan waktu koreksi pada layanan sejenis sebelum dan sesudah uji",
          "Pendapat tim yang merancang alur baru",
          "Durasi transaksi tercepat selama masa uji"
        ],
        0,
        "Penghematan lima menit bisa hilang jika banyak berkas harus dikoreksi. Periksa seberapa sering kesalahan terjadi dan berapa lama perbaikannya agar dampak total terlihat."
      ]
    ]
  ],
  [
    "access",
    "Sosial kultural lanjutan",
    "Menguji akses layanan",
    [
      [
        "Forum warga diadakan hanya pada siang hari. Pekerja bergiliran jarang hadir. Bagaimana memperoleh masukan mereka sebelum keputusan ditetapkan?",
        [
          "Buka sesi berbeda waktu dan terima masukan tertulis dengan pertanyaan yang sama",
          "Tambahkan lama sesi siang agar diskusi lebih mendalam",
          "Minta peserta yang hadir memperkirakan pandangan pekerja"
        ],
        0,
        "Hambatannya adalah jadwal. Sesi alternatif dan jalur tertulis memberi kesempatan berpendapat sebelum keputusan dibuat. Pertanyaan yang sama memudahkan tim membandingkan tanggapan."
      ],
      [
        "Dalam pertemuan dua kelompok, kata “gratis” dimaknai berbeda. Satu kelompok mengira ongkos perjalanan juga ditanggung. Keterangan resmi hanya membebaskan biaya pendaftaran. Apa respons paling jelas?",
        [
          "Minta ketua kelompok meneruskan poster lama",
          "Berikan daftar peserta yang sudah mendaftar",
          "Jelaskan biaya yang dibebaskan dan contoh biaya yang tetap ditanggung peserta"
        ],
        2,
        "Sebutkan batasnya secara konkret. Pendaftaran tidak dipungut biaya, sedangkan ongkos perjalanan ditanggung peserta. Mengulang kata yang sama akan mempertahankan dua tafsir sebelumnya."
      ],
      [
        "Papan antrean menampilkan nomor melalui layar saja. Sejumlah pengunjung kesulitan melihat nomor. Perubahan apa yang paling menjaga kemandirian dan urutan layanan?",
        [
          "Tempatkan pengunjung dekat layar bila kursi tersedia",
          "Sampaikan nomor dan loket lewat suara bersamaan dengan tampilan visual",
          "Minta pengunjung lain mengingatkan saat nomor muncul"
        ],
        1,
        "Panggilan suara dan visual yang serentak membawa informasi yang sama melalui dua cara. Pengunjung dapat mengikuti antrean tanpa bergantung pada orang lain atau kehilangan giliran."
      ],
      [
        "Survei daring mendapat 90 tanggapan dari pusat kota dan 10 dari desa. Kedua wilayah memiliki jumlah pengguna layanan yang hampir sama. Apa langkah terbaik sebelum menyimpulkan kebutuhan bersama?",
        [
          "Buang 80 jawaban dari pusat kota secara acak",
          "Anggap semua warga yang tidak menjawab sudah puas",
          "Cari masukan tambahan di desa lewat cara yang mudah diakses warga"
        ],
        2,
        "Pengguna desa kurang terwakili. Cari tahu hambatan mengikuti survei dan tambahkan pilihan seperti wawancara di lokasi. Menghapus jawaban kota tidak mengungkap pandangan warga yang belum terjangkau."
      ],
      [
        "Warga yang baru pindah meminta penjelasan dalam bahasa yang lebih ia pahami. Tersedia petugas dwibahasa. Bagaimana menjaga agar warga tetap terlibat dalam keputusan?",
        [
          "Tawarkan bantuan petugas itu dan konfirmasi pilihan langsung kepada warga",
          "Arahkan semua pertanyaan berikutnya kepada pendamping",
          "Bacakan seluruh ketentuan dengan suara lebih keras"
        ],
        0,
        "Bahasa yang digunakan menjadi hambatan utama. Tawarkan bantuan dengan persetujuan warga, lalu tanyakan kembali pilihannya secara langsung. Kemampuan berbahasa tidak menentukan siapa yang berhak mengambil keputusan."
      ],
      [
        "Dua kelompok mengusulkan waktu pemakaian aula yang sama. Keduanya memenuhi syarat dan tidak memiliki prioritas khusus. Proses mana yang paling mudah dipertanggungjawabkan untuk jadwal rutin?",
        [
          "Utamakan kelompok dengan jumlah anggota terbesar setiap minggu",
          "Bahas batas waktu masing-masing dan sepakati rotasi dengan jadwal terbuka",
          "Serahkan keputusan kepada kelompok yang lebih sering hadir"
        ],
        1,
        "Rotasi memungkinkan kedua kelompok mendapat kesempatan yang dapat diperkirakan. Membahas batas waktu membantu menemukan jadwal yang bisa dijalankan. Ukuran dan usia kelompok tidak disebut sebagai kriteria prioritas."
      ]
    ]
  ],
  [
    "evidence",
    "Wawancara lanjutan",
    "Menyampaikan bukti dan tanggung jawab",
    [
      [
        "Pewawancara meminta contoh kontribusi pribadi dalam keberhasilan tim. Anda membuat daftar periksa dan rekan lain melatih petugas. Jawaban mana paling akurat?",
        [
          "Tim kami berhasil karena seluruh anggota bekerja keras",
          "Saya hanya membantu sedikit sehingga tidak punya contoh",
          "Saya menyusun daftar periksa, lalu rekan melatih petugas menggunakannya"
        ],
        2,
        "Pisahkan tindakan pribadi dari tindakan rekan. Menyebut daftar periksa menjawab pertanyaan secara spesifik dan tetap mengakui kontribusi pelatih. Pujian umum kepada tim belum menggambarkan peran Anda."
      ],
      [
        "Dalam wawancara, Anda ingat waktu tunggu menurun, tetapi tidak ingat angka pastinya. Apa cara paling dapat dipertanggungjawabkan untuk menjelaskan hasil?",
        [
          "Pakai target awal sebagai angka keberhasilan",
          "Jelaskan perubahan yang tercatat dan tawarkan pengecekan angka dari laporan",
          "Gunakan angka terbaik dari bulan lain"
        ],
        1,
        "Bedakan target dan hasil pengukuran. Jelaskan bagian yang Anda ketahui serta cara memeriksa angka sebenarnya. Meminjam data bulan lain dapat membuat kesimpulan berbeda dari hasil kegiatan yang ditanyakan."
      ],
      [
        "Anda diminta menceritakan pengalaman menerima kritik tentang laporan yang sulit dibaca. Bukti mana paling kuat menunjukkan bahwa Anda menindaklanjuti kritik?",
        [
          "Saya merangkum temuan di halaman pertama dan meminta pembaca mencari keputusan utama pada versi baru",
          "Saya menjelaskan alasan memakai format lama",
          "Saya menghadiri pelatihan menulis laporan"
        ],
        0,
        "Tindakan ini mencakup perubahan nyata dan cara memeriksa manfaatnya. Mengikuti pelatihan menunjukkan niat belajar, tetapi belum memperlihatkan apakah pembaca lebih mudah menemukan keputusan utama."
      ],
      [
        "Pewawancara meminta bukti perbaikan layanan. Pada saat yang sama tim menambah petugas dan menerapkan sistem antrean baru. Kesimpulan mana paling cermat jika waktu tunggu turun?",
        [
          "Sistem baru menyebabkan seluruh penurunan",
          "Waktu turun setelah dua perubahan, kontribusi masing-masing belum terukur",
          "Penambahan petugas pasti menjadi satu-satunya penyebab"
        ],
        1,
        "Dua perubahan terjadi bersama sehingga data sebelum dan sesudah saja belum memisahkan pengaruh keduanya. Laporkan hasil yang teramati dan jelaskan batas kesimpulan yang dapat dibuat."
      ],
      [
        "Anda menceritakan proyek yang terlambat karena salah memperkirakan waktu pemeriksaan. Jawaban mana paling menunjukkan pembelajaran untuk proyek berikutnya?",
        [
          "Saya membandingkan estimasi dan realisasi lalu menambah pemeriksaan awal pada jadwal berikutnya",
          "Saya memastikan tim memahami bahwa pemeriksaan memang rumit",
          "Saya memilih proyek dengan tenggat lebih longgar"
        ],
        0,
        "Membandingkan rencana dan realisasi membantu menemukan sumber selisih. Pemeriksaan awal memberi kesempatan memperbarui estimasi sebelum terlambat. Tenggat lebih panjang saja tidak memperbaiki cara memperkirakan waktu."
      ],
      [
        "Anda ditanya bagaimana mengetahui bahwa panduan baru mudah digunakan. Bukti mana yang paling langsung menunjukkan kemudahan penggunaan?",
        [
          "Jumlah salinan panduan yang dibagikan",
          "Jumlah halaman yang berhasil dikurangi",
          "Proporsi pengguna baru yang berhasil menyelesaikan tugas tanpa bantuan saat memakai panduan"
        ],
        2,
        "Kemudahan penggunaan terlihat dari kemampuan menyelesaikan tugas. Gunakan tugas yang setara dan catat kebutuhan bantuan. Jumlah salinan menunjukkan jangkauan distribusi, sedangkan panduan singkat belum tentu mudah dipahami."
      ]
    ]
  ]
];
  return [row('core','Studi kasus bidang','Penerapan sesuai bidang pilihan',core),...groups.map(([topic,...items],i)=>row(['manager','social','interview'][i],['Manajerial','Sosial kultural','Wawancara situasional'][i],topic,items)),...advanced.map(m=>row(...m))];
 }
 const n=Number(code), math=[["Penjumlahan",["Ada 5 kelereng merah dan 3 biru. Berapa semuanya?",["7","8","9"],1,"Buat dua baris titik. Baris pertama berisi 5 titik dan baris kedua 3 titik. Hitung semuanya, ada 8 kelereng."],["Ada 4 burung. Dua datang lagi. Sekarang ada berapa?",["6","5","2"],0,"Mula-mula ada 4 burung. Dua burung datang. Hitung maju dua langkah dari 4, yaitu 5 lalu 6."]],["Pengurangan",["Sinta punya 32 stiker. Ia memberikan 9. Berapa sisanya?",["21","22","23"],2,"Supaya mudah, ambil dulu 10 stiker dari 32. Tersisa 22. Kembalikan 1 karena yang diberikan hanya 9. Hasilnya 23."],["Ada 40 kursi. Sebanyak 26 sudah terisi. Berapa kursi kosong?",["14","16","24"],0,"Dari 26 kursi terisi, perlu 4 lagi untuk mencapai 30. Dari 30 ke 40 masih ada 10. Jadi ada 4 + 10 = 14 kursi kosong."]],["Kelompok sama banyak",["Ada 5 kantong berisi masing-masing 7 jeruk. Berapa jeruk semuanya?",["12","35","30"],1,"Isi kelima kantong sama banyak. Tambahkan 7 sebanyak lima kali. Hasilnya 7 + 7 + 7 + 7 + 7 = 35 jeruk."],["Ada 36 jeruk dibagi rata ke 6 kantong. Berapa isi tiap kantong?",["5","7","6"],2,"Bagikan 36 jeruk ke 6 kantong sama banyak. Setiap kantong mendapat 6 jeruk. Coba cek, 6 kantong × 6 jeruk = 36 jeruk."]],["Pecahan senilai",["Pecahan mana yang senilai dengan 2/3?",["4/6","3/4","2/6"],0,"Bagi setiap sepertiga menjadi dua bagian sama besar. Kini ada 6 bagian dan 4 di antaranya dipilih. Jadi 2/3 sama dengan 4/6."],["Empat dari delapan potong sama besar dimakan. Berapa bagian yang dimakan?",["1/4","1/2","3/4"],1,"Empat potong dari delapan ditulis 4/8. Bagi pembilang dan penyebut dengan 4. Hasilnya 1/2, yaitu setengah dari seluruhnya."]],["Persentase",["Berapa 20% dari 150?",["20","25","30"],2,"Ubah 20% menjadi 20/100 = 1/5. Cari satu dari lima bagian dengan membagi 150 dengan 5. Hasilnya 30."],["Ada 12 kelereng hijau dari 48 kelereng. Berapa persen yang hijau?",["25%","30%","40%"],0,"Bandingkan 12 kelereng hijau dengan 48 kelereng seluruhnya. Pecahan 12/48 dapat disederhanakan menjadi 1/4, yaitu 25 dari 100 atau 25%."]],["Skala",["Pada peta berskala 1 banding 50.000, jarak 4 cm mewakili berapa kilometer?",["20","2","0,2"],1,"Kalikan 4 cm dengan 50.000 sehingga diperoleh 200.000 cm. Setiap 100.000 cm sama dengan 1 km. Jadi jaraknya 2 km."],["Denah berskala 1 banding 100. Panjang ruang sebenarnya 6 m. Berapa cm pada denah?",["60","0,6","6"],2,"Samakan satuan lebih dahulu. Panjang 6 meter sama dengan 600 cm. Untuk menggambar pada skala 1 banding 100, bagi 600 dengan 100. Hasilnya 6 cm."]],["Persamaan linear",["Jika 4x − 7 = 17, berapa x?",["6","5","7"],0,"Tambahkan 7 ke kedua ruas agar tersisa 4x = 24. Bagi dengan 4 sehingga x = 6. Cek dengan 4 × 6 − 7 = 17."],["Tiga buku seharga sama dan satu pensil Rp2.000 berharga total Rp20.000. Berapa harga satu buku?",["Rp5.000","Rp6.000","Rp7.000"],1,"Keluarkan harga pensil terlebih dahulu. Rp20.000 − Rp2.000 = Rp18.000 untuk tiga buku. Bagi tiga sehingga satu buku berharga Rp6.000."]],["Teorema Pythagoras",["Sisi siku-siku segitiga 5 dan 12 cm. Berapa cm sisi miringnya?",["15","17","13"],2,"Karena yang dicari sisi miring, jumlahkan kuadrat kedua sisi lainnya. 5² + 12² = 25 + 144 = 169. Akar positifnya 13 cm."],["Tangga 10 m bersandar di dinding tegak. Kakinya 6 m dari dinding pada lantai datar. Berapa meter tinggi ujungnya?",["8","4","12"],0,"Tangga adalah sisi miring. Maka tinggi² + 6² = 10². Tinggi² = 100 − 36 = 64. Tinggi ujung tangga adalah 8 m."]],["Persamaan kuadrat",["Tentukan akar x² − 7x + 12 = 0.",["2 dan 6","3 dan 4","−3 dan −4"],1,"Cari dua bilangan yang hasil kalinya 12 dan jumlahnya 7. Pasangan 3 dan 4 memberi (x − 3)(x − 4) = 0. Kedua akarnya 3 dan 4."],["Jika (x + 2)(x − 5) = 0, berapa jumlah kedua akar?",["7","−3","3"],2,"Hasil kali nol berarti setidaknya satu faktor nol. Dari x + 2 = 0 diperoleh −2, dan dari x − 5 = 0 diperoleh 5. Jumlahnya −2 + 5 = 3."]],["Eksponen",["Sederhanakan 2³ × 2⁴.",["2⁷","2¹²","4⁷"],0,"Ada tiga faktor 2 dalam 2³ dan empat faktor 2 dalam 2⁴. Total ada tujuh faktor 2. Hasil perkaliannya 2⁷."],["Jika 3 pangkat x sama dengan 81, berapa x?",["3","4","9"],1,"Coba pangkat berurutan. Nilai 3² = 9 dan 3³ = 27. Kalikan sekali lagi dengan 3, hasilnya 81. Jadi x = 4."]],["Komposisi fungsi",["Jika f(x) = x + 3 dan g(x) = 2x, berapa g(f(4))?",["11","10","14"],2,"Pada g(f(4)), fungsi f dikerjakan dahulu. Nilai f(4) = 4 + 3 = 7. Setelah itu g(7) = 2 × 7 = 14."],["Jika f(x) = x + 3 dan g(x) = 2x, berapa f(g(4))?",["11","14","7"],0,"Kurung terdalam memuat g(4), jadi kalikan 4 dengan 2 dahulu. Hasilnya 8. Lalu f(8) = 8 + 3 = 11. Membalik urutan akan memberi 14."]],["Peluang",["Sebuah dadu adil dilempar. Berapa peluang muncul bilangan prima?",["1/3","1/2","2/3"],1,"Dari enam sisi, hanya 2, 3, dan 5 yang prima. Angka 1 hanya memiliki satu faktor positif. Peluangnya 3 dari 6 atau 1/2."],["Dua dadu adil dilempar independen. Berapa peluang keduanya bernilai 6?",["1/6","1/12","1/36"],2,"Peluang angka 6 pada masing-masing dadu adalah 1/6. Karena kedua lemparan independen dan keduanya harus bernilai 6, kalikan 1/6 × 1/6 = 1/36."]]], lang=[["Tokoh dan tempat",["Ayu membaca di teras. Siapa yang membaca?",["Ibu","Ayu","Budi"],1,"Tanyakan “Siapa yang membaca?” Nama orang di awal kalimat adalah Ayu. Teras adalah tempat Ayu membaca."],["Ayu membaca di teras. Di mana Ayu membaca?",["Teras","Kelas","Taman"],0,"Cari bagian yang dimulai dengan kata “di”. Ayu membaca di teras. Jadi, tempatnya adalah teras."]],["Sebab dan akibat",["Lantai basah karena air tumpah. Apa penyebabnya?",["Lantai kering","Air tumpah","Air membeku"],1,"Tanyakan mengapa lantai basah. Kata “karena” menunjukkan alasannya. Air tumpah membuat lantai basah."],["Deni terlambat karena bangun kesiangan. Apa akibatnya?",["Bangun pagi","Tidur siang","Deni terlambat"],2,"Deni bangun kesiangan lebih dulu. Akibatnya, ia terlambat. Pertanyaan meminta hal yang terjadi setelah ia bangun kesiangan."]],["Kata rujukan",["Maya mengajak Tuti ke taman. Mereka membawa bekal. Siapa mereka?",["Maya dan Tuti","Tuti saja","Maya saja"],0,"Ada dua nama sebelum kata “mereka”, yaitu Maya dan Tuti. Ganti kata “mereka” dengan kedua nama itu. Keduanya membawa bekal."],["Budi membeli buku lalu membacanya. Apa yang dibaca?",["Budi","Buku","Toko"],1,"Coba ganti “membacanya” dengan “membaca buku”. Kalimatnya tetap masuk akal karena buku adalah benda yang dibeli Budi."]],["Urutan peristiwa",["Setelah mencuci tangan, Sari mengupas mangga lalu memotongnya. Apa langkah kedua?",["Memotong","Mencuci tangan","Mengupas"],2,"Susun tiga langkah secara urut. Sari mencuci tangan, mengupas mangga, lalu memotongnya. Langkah di tengah adalah mengupas mangga."],["Sebelum tidur, Bima menggosok gigi. Apa yang dilakukan lebih dulu?",["Menggosok gigi","Tidur","Bangun"],0,"Walau kata “tidur” disebut lebih dulu, kata “sebelum” memberi petunjuk waktu. Bima menggosok gigi dahulu, baru tidur."]],["Makna dalam konteks",["Setelah hujan deras, air sungai meluap hingga ke halaman. Apa arti meluap?",["Menjadi jernih","Melebihi batas tepi","Mengalir lambat"],1,"Perhatikan bagian “hingga ke halaman”. Air sungai sudah melewati tepi sehingga mencapai halaman. Itulah makna “meluap”."],["Jadwal Rini padat hingga ia sulit mencari waktu. Apa arti padat?",["Keras","Berat","Penuh kegiatan"],2,"Rini sulit mencari waktu. Hal ini memberi petunjuk bahwa jadwalnya penuh kegiatan. Arti “keras” lebih cocok untuk benda, bukan jadwal."]],["Gagasan utama",["Pohon menahan air hujan. Akarnya menjaga tanah. Daunnya memberi teduh. Apa gagasan utamanya?",["Manfaat pohon","Ukuran daun","Musim hujan"],0,"Menahan air, menjaga tanah, dan memberi tempat teduh adalah tiga manfaat pohon. Jawaban tentang daun saja tidak mencakup dua kalimat lainnya."],["Botol bekas dijadikan pot. Kaleng bekas dibuat tempat pensil. Judul yang sesuai?",["Memelihara tanaman","Menggunakan kembali barang bekas","Membeli perlengkapan sekolah"],1,"Botol menjadi pot dan kaleng menjadi tempat pensil. Keduanya adalah contoh barang lama yang dipakai untuk fungsi baru. Judul perlu mewakili kedua contoh."]],["Hubungan antarkalimat",["Jalan licin sehingga pengendara melambat. Apa yang ditandai kata sehingga?",["Pilihan","Syarat","Akibat"],2,"Pisahkan kalimat menjadi penyebab dan akibat. Jalan licin adalah penyebab. Kata “sehingga” mengantar akibatnya, yaitu pengendara melambat."],["Kegiatan tetap berlangsung meskipun hujan. Apa hubungan kedua informasi?",["Keadaan yang berlawanan dengan dugaan","Urutan waktu","Tujuan kegiatan"],0,"Hujan bisa membuat kegiatan berhenti. Kata “meskipun” menunjukkan bahwa kenyataannya berbeda dari dugaan itu, yaitu kegiatan tetap berlangsung."]],["Kalimat efektif",["Pilih kalimat yang hemat kata.",["Ia mundur ke belakang.","Ia mundur dua langkah.","Ia mundur kembali ke belakang."],1,"Coba hilangkan “ke belakang” setelah “mundur”. Maknanya tetap sama. Sebaliknya, “dua langkah” menjelaskan seberapa jauh orang itu mundur."],["Pilih kalimat dengan subjek jelas.",["Kepada peserta diminta hadir.","Bagi peserta diharapkan hadir.","Peserta diminta hadir."],2,"Tanyakan siapa yang diminta hadir. Jawabannya peserta. Pada “Peserta diminta hadir”, kata peserta langsung menjadi subjek tanpa didahului kata depan."]],["Batas simpulan",["Dari 30 responden, 18 memilih buku digital. Apa simpulan yang didukung?",["Mayoritas responden memilih buku digital.","Semua siswa suka buku digital.","Buku cetak tidak digunakan lagi."],0,"Setengah dari 30 responden adalah 15 orang. Karena 18 lebih besar dari 15, mayoritas responden memilih buku digital. Kesimpulan ini terbatas pada peserta survei."],["Pameran ramai pada hari pertama. Apakah semua hari pasti ramai?",["Ya, karena hari pertama ramai.","Belum dapat disimpulkan.","Tidak, hari berikutnya pasti sepi."],1,"Keterangan waktu hanya mencakup hari pertama. Pameran bisa saja ramai atau sepi pada hari lain. Tanpa data tambahan, keduanya belum dapat dipastikan."]],["Fakta dan opini",["Pilih pernyataan yang dapat diverifikasi melalui daftar hadir.",["Peserta sangat antusias.","Acara berjalan ideal.","Sebanyak 38 peserta hadir."],2,"Daftar hadir memuat catatan kehadiran. Jumlah 38 orang bisa diuji dengan menghitung entri yang hadir. Antusiasme peserta tidak dapat dibaca dari jumlah itu saja."],["Ungkapan mana menunjukkan penilaian subjektif?",["Paling mengesankan","Berlangsung tiga jam","Dimulai hari Senin"],0,"Orang yang menghadiri acara yang sama bisa memberi penilaian berbeda tentang kesannya. Sebaliknya, hari dan durasi acara bisa dicocokkan dengan catatan kegiatan."]],["Menilai argumen",["Klaim menyebut membaca rutin meningkatkan kosakata. Bukti paling relevan?",["Harga buku","Hasil tes kosakata sebelum dan sesudah dengan kelompok pembanding","Jumlah toko buku"],1,"Tes kosakata mengukur kemampuan yang disebut dalam klaim. Mengukur sebelum dan sesudah latihan lalu membandingkan perubahan dengan kelompok lain memberi bukti lebih kuat daripada menghitung toko buku."],["Penulis menolak gagasan hanya karena pembicaranya muda. Apa kelemahannya?",["Terlalu banyak bukti","Tidak menyebut tanggal","Menilai orang tanpa membahas alasan"],2,"Usia pembicara tidak membuktikan bahwa gagasannya keliru. Untuk menguji argumen, periksa kebenaran bukti dan apakah alasan yang diberikan mendukung simpulannya."]],["Sintesis sumber",["Sumber A melaporkan pengunjung bertambah. Sumber B menyebut waktu tunggu bertambah. Sintesis paling hati-hati?",["Keduanya naik, hubungan sebab belum pasti.","Kunjungan pasti menyebabkan antrean.","Sumber B menyangkal sumber A."],0,"Sumber A membahas jumlah pengunjung dan B membahas waktu tunggu. Keduanya dapat meningkat bersamaan. Untuk menyatakan sebab, kita juga perlu memeriksa faktor lain seperti jumlah petugas."],["Dua survei memberi hasil berbeda. Apa yang diperiksa dulu?",["Warna grafik","Sampel, waktu, dan definisi pertanyaan","Popularitas penulis"],1,"Bandingkan siapa yang disurvei, kapan data diambil, dan apa yang ditanyakan. Misalnya, survei siswa satu kelas dan survei seluruh sekolah bisa memberi hasil berbeda walau keduanya dilakukan dengan baik."]]];
 const [mt,...mq]=math[n-1],[lt,...lq]=lang[n-1];
 const a=n<=3?n+2:5*n,b=n<=3?n+1:3*n,c=n<=3?n:4*n;
 const text='Buku yang dipinjam pada Senin '+a+', Selasa '+b+', dan Rabu '+c+'. ';
 function numberQ(question,v,near,far,explain){const opts=[v,near,far].map(String).sort((x,y)=>Number(x)-Number(y));return [text+question,opts,opts.indexOf(String(v)),explain]}
 const first=n<4?[text+'Hari apa yang paling banyak peminjamannya?', ['Selasa','Senin','Rabu'],1,'Bandingkan ketiga angka. Senin '+a+' buku, Selasa '+b+', dan Rabu '+c+'. Jumlah terbesar adalah '+a+' buku pada hari Senin.']:n<7?numberQ('Berapa selisih jumlah tertinggi dan terendah?',a-b,a-c,a+b,'Pilih dua nilai yang paling jauh. Senin paling banyak, yaitu '+a+' buku. Selasa paling sedikit, yaitu '+b+' buku. Selisihnya '+a+' − '+b+' = '+(a-b)+' buku.'):numberQ('Berapa rata-rata buku yang dipinjam per hari?',c,b,a,'Total pinjaman adalah '+a+' + '+b+' + '+c+' = '+(a+b+c)+' buku. Karena data berasal dari tiga hari, bagi total dengan 3. Rata-ratanya '+c+' buku per hari.');
 const second=n<7?numberQ('Berapa total pinjaman Senin dan Selasa?',a+b,a,a+b+1,'Ambil angka Senin dan Selasa saja. Jumlahkan '+a+' + '+b+' = '+(a+b)+' buku. Buku yang dipinjam Rabu tidak ikut dihitung.'):n<10?numberQ('Jika Kamis dipinjam '+(c+4)+' buku, berapa rata-rata empat hari?',c+1,c,c+4,'Jumlah tiga hari pertama adalah '+(a+b+c)+' buku. Setelah ditambah '+(c+4)+' buku pada Kamis, totalnya '+(4*c+4)+' buku. Sekarang ada empat hari, jadi bagi 4. Hasilnya '+(c+1)+' buku per hari.'):numberQ('Berapa buku harus dipinjam Kamis agar rata-rata empat hari menjadi '+(c+3)+'?',c+12,c+3,c+9,'Balik rumus rata-rata. Total yang dibutuhkan adalah 4 × '+(c+3)+' = '+(4*c+12)+' buku. Tiga hari pertama sudah terkumpul '+(3*c)+' buku. Kamis perlu '+(4*c+12)+' − '+(3*c)+' = '+(c+12)+' buku.');
 return [row('math','Matematika',mt,mq),row('language','Bahasa Indonesia',lt,lq),row('data','Membaca data',n<4?'Membandingkan jumlah':n<7?'Selisih dan total':'Rata-rata dan perubahan data',[first,second]),row('core','Latihan campuran','Matematika dan Bahasa Indonesia',core)];
}

// Portal sekolah. Setiap operasi mengambil identitas dan kelas aktif dari server.
function laSchoolDesk_(ctx){
 const {me,admin,profile,list,find,put,d,uid,ok}=ctx;
 const code=profile.code;
 ok(d.grade===code,'Kelas aktif berubah. Buka kembali dashboard.');
 const teacher=admin||(PropertiesService.getScriptProperties().getProperty(LA2_STAGE_==='PROD'?'LA2_PROD_TEACHERS':'LA2_TEACHERS')||'').split(',').map(v=>v.trim().toLowerCase()).includes(me);
 const clean=(v,n)=>{ok(typeof v==='string'&&v.trim().length>=2&&v.trim().length<=n&&!/[<>\r\n]/.test(v),'Periksa panjang dan isi teks.');return v.trim()};
 const groups=list('eduClass').filter(g=>g.grade===code),members=list('eduMember'),tasks=list('eduTask'),scores=list('eduScore');
 const op=d.op,now=Date.now(),room=groups.find(g=>g.id===d.room),owner=teacher&&room&&room.owner===me;
 const ownMember=room&&members.find(m=>m.room===room.id&&m.user===me),student=ownMember&&ownMember.status==='active';
 const modules=laModules_('school',code);
 let info='',paper=null,feedback=null;
 if(op==='create'){
  ok(teacher);const name=clean(d.name,55);ok(!groups.some(g=>g.owner===me&&g.name.toLowerCase()===name.toLowerCase()),'Nama kelas sudah ada.');
  const token=uid().replace(/-/g,'').slice(0,12).toUpperCase();ok(!groups.some(g=>g.token===token));
  groups.push(put('eduClass',{id:uid(),owner:me,grade:code,name,token}));info='Kelas dibuat. Bagikan kode secara pribadi.';
 }else if(op==='join'){
  const g=groups.find(x=>x.token===String(d.token).trim().toUpperCase());ok(g&&g.owner!==me,'Periksa kode, kelas dan akun. Guru dapat memakai pratinjau.');
  const alias=clean(d.alias,24);ok(!members.some(m=>m.room===g.id&&(m.user===me||m.alias.toLowerCase()===alias.toLowerCase())),'Sudah terdaftar atau nama panggilan digunakan.');
  members.push(put('eduMember',{id:uid(),room:g.id,user:me,alias,status:'pending'}));info='Permintaan terkirim. Tunggu persetujuan guru.';
 }else if(op==='approve'||op==='suspend'){
  ok(owner);const member=members.find(m=>m.id===d.member&&m.room===room.id);ok(member);member.status=op==='approve'?'active':'suspended';put('eduMember',member);info='Status anggota diperbarui.';
 }else if(op==='assign'){
  ok(owner);const title=clean(d.title,70),days=Number(d.days);ok([1,3,7,14].includes(days));
  ok(Array.isArray(d.parts));const chosen=modules.filter(m=>d.parts.includes(m.id));ok(chosen.length&&chosen.length===d.parts.length,'Pilih setidaknya satu modul.');
  ok(!tasks.some(t=>t.room===room.id&&t.title.toLowerCase()===title.toLowerCase()),'Judul tugas sudah dipakai.');
  tasks.push(put('eduTask',{id:uid(),room:room.id,title,until:now+days*86400000,labels:chosen.map(m=>m.title),items:chosen.flatMap(m=>m.items)}));info='Tugas tersedia untuk anggota yang disetujui.';
 }else if(['close','open','submit'].includes(op)){
  ok(owner||student);const t=tasks.find(t=>t.id===d.task&&t.room===room.id);ok(t);
  const result=scores.find(x=>x.task===t.id&&x.user===me);
  if(op==='close'){ok(owner);t.closed=now;put('eduTask',t);info='Tugas ditutup.'}
  else {
   ok(owner||(!result&&!t.closed&&now<t.until),'Tugas sudah ditutup atau jawaban sudah terkirim.');
   paper={id:t.id,room:t.room,title:t.title,preview:!!owner,items:t.items.map(x=>({q:x[0],a:x[1]}))};
   if(op==='submit'){
    ok(Array.isArray(d.answers)&&d.answers.length===t.items.length&&t.items.every((x,i)=>Number.isInteger(d.answers[i])&&d.answers[i]>=0&&d.answers[i]<x[1].length),'Lengkapi semua jawaban.');
    const marks=t.items.map((x,i)=>x[2]===d.answers[i]),score=marks.filter(Boolean).length;
    if(!owner){const recorded=put('eduScore',{id:uid(),task:t.id,user:me,time:now,score,marks});scores.push(recorded)}
    feedback={score,notes:t.items.map((x,i)=>({right:x[1][x[2]],why:x[3],ok:marks[i]}))};
   }
  }
 }else ok(op==='read');
 const rooms=groups.filter(g=>(teacher&&g.owner===me)||members.some(m=>m.room===g.id&&m.user===me)).map(g=>{
  const manage=teacher&&g.owner===me,roster=members.filter(m=>m.room===g.id),mine=roster.find(m=>m.user===me),status=manage?'teacher':mine.status;
  const assigned=(manage||status==='active')?tasks.filter(t=>t.room===g.id).map(t=>{
   const sent=scores.filter(x=>x.task===t.id),own=sent.find(x=>x.user===me);
   const base={id:t.id,title:t.title,labels:t.labels,size:t.items.length,until:t.closed||t.until,closed:!!t.closed||now>=t.until};
   if(!manage)return {...base,score:own?own.score:null};
   return {...base,results:sent.map(s=>({alias:roster.find(m=>m.user===s.user)?.alias||'Peserta',score:s.score,time:s.time})),errors:t.items.map((q,i)=>({q:q[0],count:sent.filter(s=>!s.marks[i]).length})).filter(x=>x.count>0)};
  }):[];
  return {id:g.id,name:g.name,status,assigned,...(manage?{token:g.token,roster:roster.map(m=>({alias:m.alias,id:m.id,status:m.status}))}:{})};
 });
 return {route:'desk',teacher,rooms,info,paper,feedback};
}

// Super Admin: rekap agregat dan daftar telaah, tanpa identitas peserta.
function laNormItem_(s){return String(s||'').normalize('NFKC').toLowerCase().replace(/\s+/g,' ').trim()}
function laOwnerOverview_({list,find,put,ok,questions,packs,sets,mode,now,d,action}){
 const catalog=[],seen=new Map(),ids=new Set(),notes=new Map(list('qualityNote').map(n=>[n.id,n]));
 const add=(program,id,topic,q,choices,weights,why,fig,feedback)=>{
  const flags=[],text=laNormItem_(q),expected=program==='CPNS'?5:3;
  if(!text||choices.length!==expected||choices.some(a=>!laNormItem_(a))||new Set(choices.map(laNormItem_)).size!==expected)flags.push('Opsi tidak lengkap atau sama');
  if(weights.length!==expected||(program==='CPNS'&&topic==='TKP'?[...weights].sort().join()!=='1,2,3,4,5':weights.filter(w=>w===5).length!==1||weights.some(w=>w!==0&&w!==5)))flags.push('Periksa bobot');
  if(!laNormItem_(why))flags.push('Pembahasan kosong');else if(why.trim().length<80)flags.push('Pembahasan ringkas');
  if(ids.has(id))flags.push('ID ganda');ids.add(id);
  const prev=seen.get(text);if(prev){flags.push('Teks soal sama');if(!prev.flags.includes('Teks soal sama'))prev.flags.push('Teks soal sama')}
  const note=notes.get('qc|'+id)||{};
  const row={program,id,topic,q,choices,weights,why,...(fig?{fig,feedback}:{}),flags,note:note.text||'',rev:note.rev||0};
  seen.set(text,row);catalog.push(row);
 };
 laPracticeEdition_(questions).forEach(x=>add('CPNS','C-'+x.id,x.t,x.q,x.a,x.w,x.why,x.fig,x.feedback));
 for(const code of ['guru','teknis','kesehatan',...Array.from({length:12},(_,i)=>String(i+1))]){
  const school=/^\d+$/.test(code),pr=school?'Sekolah':'PPPK';
  for(const mod of laModules_(school?'school':'pppk',code)){
   const shared=!school&&mod.id!=='core';if(shared&&code!=='guru')continue;
   const unit=school?'Kelas '+code:shared?'Lintas bidang':code;
   mod.items.forEach(([q,a,v,why],i)=>add(pr,(school?'S-':'P-')+(shared?'umum':code)+'-'+mod.id+'-'+i,unit+' · '+mod.title,q,a,a.map((_,j)=>j===v?5:0),why));
  }
 }
 if(action==='ownerNote'){
  const item=catalog.find(x=>x.id===d.item);ok(item&&item.rev===d.rev,'Catatan berubah. Perbarui data.');
  ok(typeof d.text==='string'&&d.text.trim().length<=350,'Maksimal 350 karakter.');
  item.note=d.text.trim();item.rev++;put('qualityNote',{id:'qc|'+item.id,text:item.note,rev:item.rev,time:now});
 }
 const profiles=list('programProfile'),attempts=list('attempt'),results=list('programResult');
 const programs=[['cpns','CPNS'],['pppk','PPPK'],['school','Sekolah']].map(([code,label])=>{
  const sessions=code==='cpns'?attempts.reduce((n,x)=>n+(x.history||[]).length+Number(!!x.done||now>=x.until),0):results.filter(x=>x.id.includes('|v1|'+code+'|')).reduce((n,x)=>n+(x.history||[]).length,0);
  return {label,accounts:profiles.filter(p=>p.program===code).length,sessions,items:catalog.filter(x=>x.program===label).length};
 });
 const orders=list('order'),live=orders.filter(laManualMatch_),paid=live.filter(o=>laMonthly_(o.pack)?laTierReceipt_(o,o.who,live):laReceipt_(o,o.who,packs.find(p=>p.id===o.pack)));
 return {route:'owner',now,catalog,programs,practice:sets.length,packs:packs.length,accounts:profiles.length,classes:list('eduClass').length,tasks:list('eduTask').length,submitted:list('eduScore').length,pending:list('eduMember').filter(x=>x.status==='pending').length,active:list('eduMember').filter(x=>x.status==='active').length,mode,oauth:!!laOauth_(),paid:paid.length,paidTotal:paid.reduce((n,x)=>n+x.amount,0),waiting:live.filter(x=>x.status==='Menunggu').length,sandbox:orders.filter(x=>x.mode==='SANDBOX').length,saved:action==='ownerNote'?d.item:''};
}

// QRIS MPM statis. Hanya pemilik terverifikasi yang dapat mengesahkan penerimaan.
function laManualMatch_(o){return !!o&&o.gateway==='qris-static'&&o.mode===LA2_STAGE_&&o.merchant==='ID1026521503486'}
function laManualApprove_(admin,o,p,d,orders,now){
 if(!admin||!laManualMatch_(o)||!p||o.pack!==p.id||o.status!=='Menunggu'||o.amount!==p.price||!Number.isSafeInteger(o.amount)||o.amount<=0||Number(d.amount)!==o.amount||d.checked!=='yes')throw Error('Cocokkan pesanan dan nominal dengan riwayat DANA Bisnis.');
 const ref=String(d.reference||'').trim().toUpperCase().replace(/[ -]/g,'');
 if(!/^[A-Z0-9]{6,64}$/.test(ref)||orders.some(x=>x.reference===ref||x.status==='Lunas'&&laManualMatch_(x)&&x.who===o.who&&x.pack===o.pack&&laLiveOrder_(x,now)))throw Error('Referensi tidak valid atau sudah digunakan. Periksa transaksi.');
 if(o.monthly&&(!laLiveOrder_(o,now)||(o.upgradeEnd||0)!==(p.upgradeEnd||0)))throw Error('Periode sudah berubah. Periksa pembayaran sebelum melanjutkan.');
 return {...o,reference:ref,status:'Lunas',checked:now,verifiedBy:laOwner_(),...(o.monthly?{expiresAt:o.upgradeEnd||laMonthEnd_(now)}:{})};
}
function laManualChecks_(){
 const o={gateway:'qris-static',mode:LA2_STAGE_,merchant:'ID1026521503486',pack:'sample',who:'example',status:'Menunggu',amount:12500},p={id:'sample',price:12500},d={amount:12500,reference:'DEMO0012',checked:'yes'};
 const tests=[[true,o,p,d,[],true],[false,o,p,d,[],false],[true,o,p,{...d,amount:1},[],false],[true,o,p,{...d,checked:''},[],false],[true,o,p,d,[{reference:'DEMO0012'}],false],[true,{...o,status:'Lunas'},p,d,[],false],[true,{...o,merchant:'other'},p,d,[],false],[true,o,{...p,price:20000},d,[],false],[true,o,p,{...d,reference:'x'},[],false],[true,o,p,d,[{...o,status:'Lunas'}],false],[true,{...o,mode:'other'},p,d,[],false]];
 return tests.filter(([a,b,c,e,f,w])=>{try{return (laManualApprove_(a,b,c,e,f,1).status==='Lunas')===w}catch(_){return !w}}).length+'/'+tests.length;
}
function laReceipt_(o,who,p){
 return !!(who&&p&&laManualMatch_(o)&&o.who===who&&o.pack===p.id&&o.status==='Lunas'&&o.verifiedBy===laOwner_()&&Number.isSafeInteger(o.checked)&&o.checked>=o.time&&typeof o.reference==='string'&&/^[A-Z0-9]{6,64}$/.test(o.reference)&&Number.isSafeInteger(o.amount)&&o.amount>0&&o.amount===p.price&&(!o.monthly||o.expiresAt===(o.upgradeEnd||laMonthEnd_(o.checked))&&o.expiresAt>o.checked));
}
function laPlanOrder_(me,p,h,orders,now,rosterFor,uid){
 if(!p||p.id==='max01')throw Error('Paket Max sudah digabung ke dalam Premium Rp150.000/bulan. Pilih paket Premium.');
 if(!me||!h||h.pack!==p.id||!Number.isSafeInteger(p.price)||p.price<=0||h.cancel||!(h.end>now+60000)||(!h.practice&&!rosterFor(h).includes(me)))throw Error('Jadwal atau paket tidak tersedia.');
 const mine=orders.filter(o=>laManualMatch_(o)&&o.who===me&&o.pack===p.id&&laLiveOrder_(o,now));
 if(mine.some(o=>o.status==='Lunas'))throw Error('Pesanan sudah tercatat lunas. Periksa akses di Latihan mandiri atau hubungi admin.');
 const prior=mine.find(o=>o.status==='Menunggu');
 if(prior){if(prior.amount!==p.price||prior.schedule!==h.id)throw Error('Hubungi admin untuk memeriksa pesanan sebelumnya. Jangan bayar ulang.');return {create:false,order:prior}}
 if(orders.filter(x=>x.who===me&&x.time>now-3600000).length>=12)throw Error('Batas pesanan tercapai.');
 return {create:true,order:{id:'LA-'+uid().replace(/-/g,'').toUpperCase().slice(0,16),gateway:'qris-static',mode:LA2_STAGE_,merchant:'ID1026521503486',who:me,pack:p.id,schedule:h.id,amount:p.price,status:'Menunggu',time:now,...(laMonthly_(p.id)?{monthly:true,upgradeEnd:p.upgradeEnd||0}:{})}};
}
function laFlowChecks_(){
 const p={id:'nv01',price:150000},h={id:'test',pack:p.id,practice:true,end:999999},who='test@example.invalid',plan=(rows,s=h,pk=p)=>laPlanOrder_(who,pk,s,rows,100,()=>[],()=> '0123456789abcdef'),fails=f=>{try{f();return false}catch(e){return true}};
 try{
 const first=plan([]),o=first.order,again=plan([o]),d={reference:'DEMO-2026',amount:150000,checked:'yes'},receipt=laManualApprove_(true,o,p,d,[o],200);
 const checks=[first.create&&o.amount===150000&&o.status==='Menunggu',!again.create&&again.order.id===o.id,!laReceipt_(o,who,p),laReceipt_(receipt,who,p),!laReceipt_(receipt,'other@example.invalid',p),!laReceipt_(receipt,who,{...p,id:'other'}),!laReceipt_({...receipt,verifiedBy:''},who,p),!laReceipt_({...receipt,checked:50},who,p),!laReceipt_({...receipt,amount:1},who,p),fails(()=>plan([receipt])),fails(()=>plan([],{...h,pack:'max01'},{id:'max01',price:200000})),fails(()=>plan([],{...h,cancel:true})),fails(()=>plan([],{...h,end:90})),fails(()=>plan([],{...h,practice:false})),fails(()=>laManualApprove_(true,{...o,who:'other'},p,d,[receipt],300))];
 return checks.filter(Boolean).length+'/'+checks.length;
 }catch(e){return 'Gagal'}
}
function laGoogleStatus_(){
 const p=PropertiesService.getScriptProperties();
 return laGoogleFields_(p.getProperty('LA_GOOGLE_CLIENT_ID'),p.getProperty('LA_GOOGLE_CLIENT_SECRET'),p.getProperty('LA_GOOGLE_REDIRECT'));
}
function laGoogleFields_(client,secret,uri){
 const missing=[];
 if(!/^[A-Za-z0-9_-]+\.apps\.googleusercontent\.com$/.test(client||''))missing.push('Client ID');
 if(!secret||/\s/.test(secret))missing.push('Client Secret');
 if(!/^https:\/\/script\.google\.com\/macros\/s\/[\w-]+\/exec$/.test(uri||''))missing.push('Redirect URI /exec');
 return missing;
}

function laPortalIndex_(rows){
 const buckets=new Map();
 function add(r){
  if(!buckets.has(r.kind))buckets.set(r.kind,new Map());
  const bucket=buckets.get(r.kind);
  if(bucket.has(r.id))throw Error('ID ganda di tabel Portal. Hubungi pemilik.');
  bucket.set(r.id,r);
 }
 rows.forEach(add);
 const row=(kind,id)=>buckets.has(kind)?buckets.get(kind).get(id):undefined;
 return {row,add,find:(k,id)=>{const r=row(k,id);return r&&r.data},list:k=>buckets.has(k)?Array.from(buckets.get(k).values(),r=>r.data):[]};
}
function laIsOwner_(me,native){return !!me&&me===laOwner_()&&native===me}
function laOwnGroup_(g,me,admin){return !!(me&&g&&(admin||g.manager===me))}
function laSeeOrder_(o,me,admin){return !!(me&&o&&(admin||o.who===me))}
function laSameAttempt_(r,d){return r.version===d.version&&(d.deadline===undefined||d.deadline===r.until)}
function laPortalChecks_(){
 const a='a@example.invalid',b='b@example.invalid',owner=laOwner_(),g={manager:a},o={who:b},r={version:4,until:300};
 const idx=laPortalIndex_([{kind:'group',id:'a',data:g},{kind:'order',id:'a',data:o}]);
 let duplicate=false;try{idx.add({kind:'group',id:'a'})}catch(e){duplicate=true}
 const tests=[laIsOwner_(owner,owner),!laIsOwner_(owner,''),!laIsOwner_(a,a),!laIsOwner_(a,owner),laOwnGroup_(g,a,false),!laOwnGroup_(g,b,false),laOwnGroup_(g,owner,true),!laSeeOrder_(o,a,false),laSeeOrder_(o,b,false),laSeeOrder_(o,owner,true),laSameAttempt_(r,{version:4,deadline:300}),!laSameAttempt_(r,{version:3,deadline:300}),!laSameAttempt_(r,{version:4,deadline:299}),idx.find('group','a')===g,idx.find('order','a')===o,idx.list('group').length===1,duplicate];
 return tests.filter(Boolean).length+'/'+tests.length;
}

// Hanya data sintetis. Tidak menerima ID spreadsheet, alamat email, atau jawaban dari klien.
function laWriteProbe(op,run,slot){
 const me=laWho_();if(!laIsOwner_(me,me))throw Error('Khusus pemilik.');
 const lock=LockService.getScriptLock(),start=Date.now();lock.waitLock(12000);
 try{
  const wait=Date.now()-start,p=PropertiesService.getScriptProperties(),key='LA_WRITE_LAB_V1',id=p.getProperty(key);
  if(id&&['LA2_PROD_DB','LA2_PILOT_DB','DATABASE_ID'].some(k=>p.getProperty(k)===id))throw Error('Penyimpanan uji tidak terpisah.');
  if(!id&&op!=='init')throw Error('Mulai ulang pengujian.');
  const db=id?SpreadsheetApp.openById(id):SpreadsheetApp.create('LulusAja • Laboratorium CAT (data contoh)'),sh=db.getSheets()[0];
  if(!id){sh.getRange(1,1).setValue('LA_TEST_ONLY_V1');SpreadsheetApp.flush();p.setProperty(key,db.getId())}
  if(sh.getRange(1,1).getValue()!=='LA_TEST_ONLY_V1')throw Error('Penanda uji tidak cocok.');
  if(op==='init'){
   const token=Utilities.getUuid(),row=sh.getLastRow()+1,until=Date.now()+120000;
   if(row+3>sh.getMaxRows())sh.insertRowsAfter(sh.getMaxRows(),100);
   sh.getRange(row,1,4,4).setValues(Array.from({length:4},(_,i)=>['attempt',token+'-'+i,JSON.stringify({id:token+'-'+i,version:0,until,a:Array(20).fill(-1),flags:Array(20).fill(false)}),new Date()]));
   SpreadsheetApp.flush();p.setProperty(key+'_RUN',JSON.stringify({token,row,until}));return token;
  }
  const info=JSON.parse(p.getProperty(key+'_RUN')||'{}');if(!info.token||info.token!==run||info.until<Date.now())throw Error('Sesi uji berakhir.');
  const read=(cells,i)=>{const r=JSON.parse(cells[2]);if(cells[0]!=='attempt'||cells[1]!==run+'-'+i||r.id!==cells[1])throw Error('Baris contoh berubah.');return r};
  if(op==='check')return sh.getRange(info.row,1,4,4).getValues().map((cells,i)=>{const r=read(cells,i);return r.version===1&&r.until===info.until&&r.a.length===20&&r.a.every((v,j)=>j===i?(v===i||i===0&&v===4):v===-1)&&r.flags.every((v,j)=>v===(j===i))?r.a[i]:-1});
  if(op!=='save'||!Number.isInteger(slot)||slot<0||slot>4)throw Error('Data uji tidak sesuai.');
  const i=slot%4,range=sh.getRange(info.row+i,1,1,4),r=read(range.getValues()[0],i);
  if(!laSameAttempt_(r,{version:0,deadline:info.until}))return {status:'conflict',wait};
  r.a[i]=slot;r.flags[i]=true;r.version++;range.setValues([['attempt',r.id,JSON.stringify(r),new Date()]]);SpreadsheetApp.flush();return {status:'saved',wait};
 }finally{lock.releaseLock()}
}

function laMonthEnd_(ts){
 const shift=7*3600000,d=new Date(ts+shift),day=d.getUTCDate();
 d.setUTCDate(1);d.setUTCMonth(d.getUTCMonth()+1);
 d.setUTCDate(Math.min(day,new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,0)).getUTCDate()));return d.getTime()-shift;
}
function laMonthly_(id){return id==='nv01'||id==='max01'}
function laLiveOrder_(o,now){if(!o.monthly)return true;return o.status==='Menunggu'?(!o.upgradeEnd||o.upgradeEnd>now):o.expiresAt>now}
function laBasicReceipt_(o,who){
 const okAmt=o&&o.monthly?(o.amount===150000||o.amount===100000):(o&&(o.amount===15000||o.amount===100000));
 return !!okAmt&&laReceipt_(o,who,{id:'nv01',price:o.amount});
}
function laTierReceipt_(o,who,orders){
 if(o.pack==='nv01')return laBasicReceipt_(o,who);
 if(o.pack!=='max01')return false;
 if(o.amount===200000)return !o.upgradeEnd&&laReceipt_(o,who,{id:'max01',price:200000});
 return orders.some(b=>laBasicReceipt_(b,who)&&b.checked<=o.time&&(!o.monthly||!!b.monthly&&b.expiresAt===o.upgradeEnd&&b.expiresAt>o.checked)&&laReceipt_(o,who,{id:'max01',price:200000-b.amount}));
}
function laActiveTier_(id,who,orders,now){
 return orders.find(o=>(o.pack===id||id==='nv01'&&o.pack==='max01')&&laLiveOrder_(o,now)&&laTierReceipt_(o,who,orders));
}
function laOffer_(p,who,orders,now=Date.now()){
 if(!p||!laMonthly_(p.id))return p;
 if(p.id==='nv01')return {...p,price:150000};
 const basic=orders.find(o=>laBasicReceipt_(o,who)&&laLiveOrder_(o,now));
 if(basic&&!basic.monthly)return {...p,price:200000,retired:true};
 return {...p,price:200000-(basic?basic.amount:0),upgradeEnd:basic?.expiresAt||0,retired:true};
}
function laApprovalPack_(basePack,o,orders,now){
 if(!basePack||!o)return null;
 if(!laMonthly_(o.pack))return basePack;
 if(o.pack==='nv01'){
  if(!o.monthly&&(o.amount===15000||o.amount===100000))return {...basePack,price:o.amount};
  if(o.monthly&&(o.amount===100000||o.amount===150000))return {...basePack,price:o.amount};
  return {...basePack,price:150000};
 }
 // Preserve manual approval only for pre-existing legacy pending max01 orders.
 return laOffer_(basePack,o.who,orders,now);
}
function laTierAccess_(id,who,orders,pack,now=Date.now()){
 if(laMonthly_(id))return !!laActiveTier_(id,who,orders,now);
 return orders.some(o=>laReceipt_(o,who,pack(id)));
}
function laTierChecks_(){
 const u='test@example.invalid',now=Date.now(),p=id=>({id,price:id==='max01'?200000:150000}),r=(pack,amount,extra={})=>({pack,amount,who:u,schedule:'self-'+pack,gateway:'qris-static',merchant:'ID1026521503486',mode:LA2_STAGE_,status:'Lunas',time:1,checked:2,verifiedBy:laOwner_(),reference:'TEST001',...extra}),prem150=r('nv01',150000,{checked:now,monthly:true,expiresAt:laMonthEnd_(now)}),basic=r('nv01',100000),max=r('max01',200000),up=r('max01',100000),check=(id,rows,user=u)=>laTierAccess_(id,user,rows,p);
 const tests=[check('nv01',[prem150]),check('nv01',[basic]),!check('max01',[basic]),check('nv01',[max]),check('max01',[max]),!check('max01',[up]),check('max01',[{...basic,checked:1},up]),!check('nv01',[max],'b@example.invalid'),!check('nv01',[{...max,status:'Menunggu'}]),check('nv01',[r('nv01',15000)]),!check('nv01',[r('nv01',150000)]),laOffer_(p('nv01'),u,[]).price===150000,laOffer_(p('nv01'),u,[basic]).price===150000,laLevel6_('max01')==='nv01',laLevel6_('speed05')==='nv01',laLevel6_('nv01')==='nv01'];return tests.filter(Boolean).length+'/'+tests.length;
}

function laMembership_(who,orders,now){
 const live=laActiveTier_('max01',who,orders,now)||laActiveTier_('nv01',who,orders,now);
 const past=orders.filter(o=>o.monthly&&laTierReceipt_(o,who,orders)).sort((a,b)=>b.expiresAt-a.expiresAt)[0];
 return {level:live?(live.pack==='max01'?'Max':'Premium'):'Gratis',legacyMax:!!(live&&live.pack==='max01'),end:live?live.expiresAt||0:past?.expiresAt||0,daily:live?laDaily_(now):[]};
}
function laDaily_(ts){
 const day=Math.floor((ts+25200000)/86400000),a=day%31+12,b=day%9+3,c=day%13+4,k=day%5+2;
 const rows=[['Persentase','Harga sebuah buku '+a*5+' ribu rupiah. Berapa ribu rupiah potongan 20%?',a,'20% adalah seperlima. Bagi '+a*5+' dengan 5.'],['Perbandingan','Sebanyak '+b+' kotak memuat '+b*c+' berkas, masing-masing sama banyak. Berapa berkas dalam '+(b+3)+' kotak?',(b+3)*c,'Satu kotak berisi '+c+' berkas. Kalikan dengan '+(b+3)+'.'],['Rata-rata','Rata-rata empat nilai adalah '+(a+30)+'. Jika jumlah tiga nilai pertama '+(3*(a+30)-k)+', berapa nilai keempat?',a+30+k,'Jumlah semua nilai adalah '+(4*(a+30))+'. Kurangi dengan jumlah tiga nilai pertama.'],['Pola bilangan','Deret ini memiliki selisih tetap. Berapa angka setelah '+[0,1,2,3].map(i=>a+i*b).join(', ')+'?',a+4*b,'Selisih setiap dua suku berurutan adalah '+b+'. Tambahkan sekali lagi.'],['Aljabar','Jika '+c+'x + '+b+' = '+(c*a+b)+', berapa nilai x?',a,'Kurangi kedua ruas dengan '+b+', kemudian bagi dengan '+c+'.']];
 return rows.map(([topic,q,value,why],i)=>{const a=[-2,-1,0,1,2].map(j=>value+j*(i%2+1));let seed=day*11+i*307;for(let n=4;n>0;n--){seed=seed*16807%2147483647;const k=seed%(n+1);[a[n],a[k]]=[a[k],a[n]]}return {topic,q,a,key:a.indexOf(value),why}});
}
function laMonthlyChecks_(){
 const u='qa@example.invalid',t=Date.parse('2028-01-31T15:00:00+07:00'),end=Date.parse('2028-02-29T15:00:00+07:00'),p={id:'nv01',price:150000},h={id:'self-nv01',pack:p.id,practice:true,end:4102444800000};
 const plan=(at,rows)=>laPlanOrder_(u,p,h,rows,at,()=>[],()=> 'ABCD1234').order;
 const approve=(o,rows,when,price,ref)=>laManualApprove_(true,o,price,{amount:o.amount,reference:ref,checked:'yes'},rows,when);
 try{
 const pending=plan(t-2000,[]),r=approve(pending,[pending],t,p,'TEST1001'),rows=[r];
 const legPending={id:'LA-LEG100',gateway:'qris-static',mode:LA2_STAGE_,merchant:'ID1026521503486',who:'leg@example.invalid',pack:'nv01',schedule:'self-nv01',amount:100000,status:'Menunggu',time:t-2000,monthly:true,upgradeEnd:0};
 const legBasic=approve(legPending,[legPending],t,{id:'nv01',price:100000},'TEST1002');
 const legMaxOffer=laOffer_({id:'max01'},'leg@example.invalid',[legBasic],t+1);
 const legUp={...legPending,id:'U',pack:'max01',schedule:'self-max01',time:t+1,upgradeEnd:legMaxOffer.upgradeEnd,amount:legMaxOffer.price};
 const legMax=approve(legUp,[legBasic],t+2,legMaxOffer,'TEST1003');
 const renewed=approve(plan(end,rows),rows,end+1,p,'TEST1004');
 let blockedMax=false;try{laPlanOrder_(u,{id:'max01',price:200000},{id:'self-max01',pack:'max01',practice:true,end:4102444800000},[],t,()=>[],()=> 'XXXX0000')}catch(_){blockedMax=true}
 const tests=[r.expiresAt===end,laMonthEnd_(Date.parse('2026-01-31T00:15:00+07:00'))===Date.parse('2026-02-28T00:15:00+07:00'),laMembership_(u,[pending],t).level==='Gratis',laMembership_(u,rows,end-1).level==='Premium',laMembership_(u,rows,end).level==='Gratis',legMaxOffer.price===100000,legMax.expiresAt===end,laMembership_('leg@example.invalid',[legBasic,legMax],t+3).level==='Max',laMembership_('leg@example.invalid',[legBasic,legMax],t+3).legacyMax===true,laMembership_('leg@example.invalid',[legBasic,legMax],end).level==='Gratis',laMembership_(u,[r,renewed],end+2).level==='Premium',blockedMax,!laLiveOrder_(legUp,end),laMembership_('z@example.invalid',rows,t+2).daily.length===0,laDaily_(t).every(x=>new Set(x.a).size===5&&x.a[x.key]>0),laDaily_(t)[0].q!==laDaily_(t+86400000)[0].q];return tests.filter(Boolean).length+'/'+tests.length;
 }catch(e){return 'Periksa simulasi'}
}

function laLevel6_(id){return 'nv01'}
function laNotes6_(practice,mine,pack,qs,allowed,now){
 const result=[],seen=new Set();
 for(const h of practice){
  const r=mine(h),p=pack(h.pack);
  if(!r||!allowed(p)||!(r.done||now>=r.until))continue;
  const items=r.edition===2?laPracticeEdition_(qs(p)):qs(p);
  items.forEach((q,i)=>{
   const marked=!!(r.flags||[])[i],answer=r.a[i],miss=q.w[answer]!==5;
   if(!(marked||miss)||seen.has(q.id))return;
   seen.add(q.id);result.push({q,answer,marked,miss,name:h.name});
  });
 }
 return result;
}
