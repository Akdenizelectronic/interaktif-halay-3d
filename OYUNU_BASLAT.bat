@echo off
setlocal
chcp 65001 >nul
title Halay 3D — Yerel Başlatıcı
cd /d "%~dp0"

echo.
echo ==================================================
echo   HALAY 3D — İnteraktif 3D Sahne Başlatıcı
echo ==================================================
echo.
echo Halay 3D başlatılıyor...
echo.

rem 1. Node.js ve npm kurulu mu kontrol et
where node >nul 2>&1
if errorlevel 1 (
  echo [HATA] Node.js kurulu değil veya PATH içinde bulunamadı.
  echo Lütfen https://nodejs.org adresinden Node.js LTS sürümünü kurup tekrar deneyin.
  echo.
  pause
  exit /b 1
)

where npm >nul 2>&1
if errorlevel 1 (
  echo [HATA] npm bulunamadı. Lütfen Node.js kurulumunuzu kontrol edin.
  echo.
  pause
  exit /b 1
)

rem 2. node_modules eksikse otomatik npm install çalıştır
if not exist "node_modules\" (
  echo Gerekli paketler kuruluyor ^(ilk açılışta birkaç saniye sürebilir^)...
  call npm install
  if errorlevel 1 (
    echo.
    echo [HATA] Paket kurulumu ^(npm install^) başarısız oldu.
    echo İnternet bağlantınızı kontrol edip tekrar deneyin.
    echo.
    pause
    exit /b 1
  )
  echo Paket kurulumu tamamlandı.
  echo.
)

rem 3. Halay 3D sunucusu zaten çalışıyor mu kontrol et ^(5174 / 5173^), değilse ilk boş portu bul
set "SERVER_MODE="
set "SERVER_PORT="

for /f "tokens=1,2" %%A in ('node -e "var http=require('http'),net=require('net');function checkHalay(p,host){return new Promise(function(res){var req=http.get({host:host,port:p,path:'/',timeout:350},function(r){var b='';r.on('data',function(d){b+=d;});r.on('end',function(){res(r.statusCode===200?b.indexOf('Halay')+1:0);});});req.on('error',function(){res(0);});req.on('timeout',function(){req.destroy();res(0);});});}function isFree(p){return new Promise(function(res){var s=net.createServer();s.once('error',function(){res(0);});s.once('listening',function(){s.close(function(){res(1);});});s.listen(p,'127.0.0.1');});}(async function(){var checkPorts=[5174,5173,5175,5176];for(var i=0;i in checkPorts;i++){var p=checkPorts[i];if(await checkHalay(p,'127.0.0.1')){console.log('RUNNING '+p);return;}if(await checkHalay(p,'::1')){console.log('RUNNING '+p);return;}}var freePorts=Array.from({length:26},function(_,k){return 5174+k;});for(var j=0;j in freePorts;j++){var q=freePorts[j];if(await isFree(q)){console.log('START '+q);return;}}console.log('NONE 0');})();"') do (
  set "SERVER_MODE=%%A"
  set "SERVER_PORT=%%B"
)

if "%SERVER_MODE%"=="RUNNING" (
  echo Halay 3D yerel sunucusu zaten arka planda çalışıyor.
  echo Açık adres: http://localhost:%SERVER_PORT%/
  echo Tarayıcı açılıyor...
  echo.
  if not "%HALAY_NO_OPEN%"=="1" start "" "http://localhost:%SERVER_PORT%/"
  if not "%HALAY_NO_OPEN%"=="1" timeout /t 2 /nobreak >nul
  exit /b 0
)

if not "%SERVER_MODE%"=="START" (
  echo [HATA] Uygun yerel port bulunamadı ^(5174-5199^).
  echo.
  pause
  exit /b 1
)

if not exist "node_modules\vite\bin\vite.js" (
  echo [HATA] Vite paketi bulunamadı. Lütfen "node_modules" klasörünü silip tekrar deneyin.
  echo.
  pause
  exit /b 1
)

set "APP_URL=http://localhost:%SERVER_PORT%/"
echo Açık adres: %APP_URL%
echo Sunucu hazır olunca tarayıcı otomatik açılacak...
echo Kapatmak için bu pencereyi kapatabilirsiniz.
echo.

rem 4. Sunucu hazır olduğu an varsayılan tarayıcıyı açan arka plan bekleyicisi
if not "%HALAY_NO_OPEN%"=="1" start "" /b node -e "var http=require('http'),cp=require('child_process');var p=Number(process.argv[1]);var n=0;function retry(){if(n===100)process.exit(0);setTimeout(go,250);}function go(){n++;var req=http.get({host:'127.0.0.1',port:p,path:'/',timeout:400},function(r){r.resume();if(r.statusCode===200){cp.exec('start \"\" \"http://localhost:'+p+'/\"');process.exit(0);}retry();});req.on('error',retry);req.on('timeout',function(){req.destroy();retry();});}setTimeout(go,300);" %SERVER_PORT%

rem 5. Vite geliştirme sunucusunu başlat ^(public/ dosyaları yeniden build gerekmeden anında görünür^)
node "node_modules\vite\bin\vite.js" --port %SERVER_PORT% --strictPort --host --clearScreen false --logLevel error
if errorlevel 1 (
  echo.
  echo [HATA] Halay 3D sunucusu beklenmedik bir hatayla durdu.
  echo.
  pause
  exit /b 1
)
