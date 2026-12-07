# Dung he thong thu nghiem. Mac dinh GIU du lieu Postgres. Dung -Purge de xoa ca du lieu (docker compose down -v).
param([switch]$Purge)
foreach ($port in 3000, 8081, 8090) {
  Get-NetTCPConnection -State Listen -LocalPort $port -ErrorAction SilentlyContinue | ForEach-Object {
    Get-CimInstance Win32_Process -Filter "ProcessId=$($_.OwningProcess)" | Out-Null
    Stop-Process -Id $_.OwningProcess -Force -ErrorAction SilentlyContinue
  }
}
$compose = Join-Path $PSScriptRoot 'docker-compose.yml'
if ($Purge) { docker compose -f $compose down -v } else { docker compose -f $compose stop }
Write-Host 'Da dung.'
