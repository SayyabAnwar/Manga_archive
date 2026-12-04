$ErrorActionPreference = 'Stop'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$serverIp = '172.17.133.103'
$hostName = 'manga-archive.sngpl.com.pk'

$envFile = Join-Path $root '.env'
if (Test-Path $envFile) {
  foreach ($line in (Get-Content $envFile)) {
    if ($line -match '^\s*APP_HOSTNAME\s*=\s*([^\s#]+)') { $hostName = $matches[1].Trim() }
  }
}

$hostsPath = Join-Path $env:SystemRoot 'System32\drivers\etc\hosts'
$escapedHost = [regex]::Escape($hostName)
$existing = @()
if (Test-Path $hostsPath) {
  $existing = @(Get-Content -Path $hostsPath -ErrorAction SilentlyContinue | Where-Object { $_ -notmatch "(?i)(^|\s)$escapedHost(\s|$)" })
}
if ($existing.Count -eq 0) {
  $existing = @('127.0.0.1       localhost')
}
$entry = "$serverIp    $hostName    # Manga Archive"
$existing += $entry

$item = Get-Item $hostsPath -ErrorAction SilentlyContinue
if ($item -and ($item.Attributes -band [IO.FileAttributes]::ReadOnly)) {
  $item.Attributes = $item.Attributes -bxor [IO.FileAttributes]::ReadOnly
}
[System.IO.File]::WriteAllLines($hostsPath, [string[]]$existing, [System.Text.Encoding]::ASCII)
ipconfig /flushdns | Out-Null

Write-Host ""
Write-Host "Updated hosts file:" -ForegroundColor Green
Write-Host "  $entry" -ForegroundColor Cyan

$cerPath = Join-Path $root 'certs\manga-archive.cer'
if (Test-Path $cerPath) {
  Import-Certificate -FilePath $cerPath -CertStoreLocation 'Cert:\LocalMachine\Root' | Out-Null
  Write-Host "Trusted HTTPS certificate installed from $cerPath" -ForegroundColor Green
}

Write-Host ""
$dns = Resolve-DnsName $hostName -ErrorAction SilentlyContinue | Select-Object -First 1
if ($dns) {
  Write-Host "DNS check : $hostName -> $($dns.IPAddress)" -ForegroundColor Green
} else {
  Write-Host "DNS check : Could not resolve $hostName" -ForegroundColor Red
}

$tcp = Test-NetConnection -ComputerName $serverIp -Port 443 -WarningAction SilentlyContinue
if ($tcp.TcpTestSucceeded) {
  Write-Host "Port check: ${serverIp}:443 REACHABLE" -ForegroundColor Green
  try {
    $resp = Invoke-WebRequest -Uri "https://${hostName}/" -UseBasicParsing -TimeoutSec 5
    Write-Host "HTTPS check: https://${hostName}/ -> $($resp.StatusCode) OK" -ForegroundColor Green
  } catch {
    Write-Host "HTTPS check: $($_.Exception.Message)" -ForegroundColor Yellow
  }
} else {
  Write-Host "Port check: BLOCKED - Cannot reach ${serverIp}:443 from this PC." -ForegroundColor Red
  Write-Host "  Ensure: (1) Host PC server is running (start-windows.bat), (2) Host PC is on company Ethernet LAN." -ForegroundColor Yellow
}
Write-Host ""
