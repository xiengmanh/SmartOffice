# Khoi chay moi truong Smart Office: PostgreSQL + Mosquitto (Docker) + Backend NestJS (da bien dich) (+ Metro cho Expo; + mo phong thiet bi MQTT tuy chon).
# Backend nam o ..\smart-office-backend (ban clone cuc bo, da bo sung phan quyen/IoT). Cau hinh nam trong smart-office-backend\.env (KHONG commit).
# Du lieu Postgres nam trong Docker volume va luon duoc GIU (khong bao gio reset/xoa o script nay).
#   -Metro      : chay them Metro (Expo) tren cong 8081
#   -Simulator  : chay MO PHONG thieu bi MQTT (KHONG phai ESP32 that) de thu luong xac nhan lenh
param([switch]$Metro, [switch]$Simulator, [switch]$Visualization)
$ErrorActionPreference = 'Continue'
$env_dir = $PSScriptRoot
$backend = Join-Path (Split-Path $env_dir) 'smart-office-backend'
$mobile = Join-Path (Split-Path $env_dir) 'SmartOffice-Mobile'
$logs = Join-Path $env_dir 'logs'; New-Item -ItemType Directory -Force $logs | Out-Null

function Get-LanIp {
  $ip = Get-NetIPConfiguration | Where-Object { $_.IPv4DefaultGateway -ne $null -and $_.NetAdapter.Status -eq 'Up' } | Select-Object -First 1 -ExpandProperty IPv4Address | Select-Object -ExpandProperty IPAddress
  if (-not $ip) { throw 'Khong tim thay IPv4 LAN (dang noi Wi-Fi/Ethernet chua?)' }
  $ip
}
function Test-Port($port) { [bool](Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue) }

# 1. Docker (Postgres + Mosquitto), cong chi mo tren 127.0.0.1
docker info *> $null
if ($LASTEXITCODE -ne 0) { Write-Host 'Docker chua chay. Mo Docker Desktop roi chay lai.'; exit 1 }
docker compose -f (Join-Path $env_dir "docker-compose.yml") up -d 2>$null | Out-Null
for ($i = 0; $i -lt 30; $i++) { docker exec smart_office_postgres pg_isready -U postgres *> $null; if ($LASTEXITCODE -eq 0) { break }; Start-Sleep 1 }

# 2. Backend (cong 3000). Bien dich roi chay node dist/main.js; migration tu dong chay khi khoi dong (xem SmartOffice-Mobile/docs/implementation/DATABASE_MIGRATION_REPORT.md).
if (-not (Test-Port 3000)) {
  if (-not (Test-Path (Join-Path $backend '.env'))) { Write-Host "Thieu $backend\.env (sao chep tu .env.example va dien JWT_SECRET, DB_PASSWORD)."; exit 1 }
  Push-Location $backend; npm run build 2>&1 | Out-Null; Pop-Location
  Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'node dist\main.js' -WorkingDirectory $backend -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logs 'backend.out.log') -RedirectStandardError (Join-Path $logs 'backend.err.log')
  for ($i = 0; $i -lt 60 -and -not (Test-Port 3000); $i++) { Start-Sleep 1 }
}
if (-not (Test-Port 3000)) { Write-Host "Backend chua len. Xem $logs\backend.out.log va backend.err.log"; exit 1 }

# 3. Mo phong thiet bi MQTT (tuy chon)
if ($Simulator) {
  Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'simulate-esp32' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', ('node "' + (Join-Path $env_dir 'simulate-esp32.cjs') + '"') -WorkingDirectory $backend -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logs 'simulator.out.log') -RedirectStandardError (Join-Path $logs 'simulator.err.log')
}

# 4. Metro cho Expo (tuy chon)
$ip = Get-LanIp
if ($Metro -and -not (Test-Port 8081)) {
  & node (Join-Path $mobile 'scripts\set-lan-env.cjs') | Out-Null
  $env:REACT_NATIVE_PACKAGER_HOSTNAME = $ip
  Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'npx expo start --host lan --port 8081' -WorkingDirectory $mobile -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logs 'metro.out.log') -RedirectStandardError (Join-Path $logs 'metro.err.log')
  for ($i = 0; $i -lt 90 -and -not (Test-Port 8081); $i++) { Start-Sleep 1 }
}

# 5. Mo hinh van phong 3D (tuy chon, chi 127.0.0.1:8090)
if ($Visualization -and -not (Test-Port 8090)) {
  Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'node scripts\serve-visualization.cjs' -WorkingDirectory $mobile -WindowStyle Hidden `
    -RedirectStandardOutput (Join-Path $logs 'visualization.out.log') -RedirectStandardError (Join-Path $logs 'visualization.err.log')
  for ($i = 0; $i -lt 15 -and -not (Test-Port 8090); $i++) { Start-Sleep 1 }
}

Write-Host "Backend API : http://${ip}:3000"
Write-Host "Swagger     : http://${ip}:3000/api"
Write-Host "PostgreSQL  : 127.0.0.1:5432 (chi may nay)   MQTT Broker: 127.0.0.1:1883 (chi may nay)"
if ($Simulator) { Write-Host 'Mo phong thiet bi: DANG CHAY (giao thuc MQTT mo phong, KHONG phai ESP32 that)' }
if (Test-Port 8081) { Write-Host "Expo Go URL : exp://${ip}:8081" }
if (Test-Port 8090) { Write-Host 'Mo hinh 3D  : http://127.0.0.1:8090' }
