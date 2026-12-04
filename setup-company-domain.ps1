$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$envFile = Join-Path $root '.env'
$certDir = Join-Path $root 'certs'
New-Item -ItemType Directory -Path $certDir -Force | Out-Null

$port = 3002
$httpsPort = 3443
$hostName = 'manga-archive.sngpl.com.pk'
$pfxPass = 'MangaArchiveSSL2026'
if (Test-Path $envFile) {
  foreach ($line in (Get-Content $envFile)) {
    if ($line -match '^\s*PORT\s*=\s*(\d+)') { $port = [int]$matches[1] }
    if ($line -match '^\s*HTTPS_PORT\s*=\s*(\d+)') { $httpsPort = [int]$matches[1] }
    if ($line -match '^\s*APP_HOSTNAME\s*=\s*([^\s#]+)') { $hostName = $matches[1].Trim() }
    if ($line -match '^\s*SSL_PFX_PASSPHRASE\s*=\s*([^\s#]+)') { $pfxPass = $matches[1].Trim() }
  }
}

$ipObj = Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.IPAddress -notlike '169.254.*' } |
  Select-Object -First 1
$serverIp = if ($ipObj) { $ipObj.IPAddress } else { '172.17.133.103' }

# 1. Generate & trust a 5-year SAN TLS certificate for HTTPS
$pfxPath = Join-Path $certDir 'manga-archive.pfx'
$cerPath = Join-Path $certDir 'manga-archive.cer'
$securePass = ConvertTo-SecureString -String $pfxPass -Force -AsPlainText

Write-Host "Creating TLS certificate for $hostName ($serverIp)..." -ForegroundColor Cyan
$cert = New-SelfSignedCertificate `
  -Subject "CN=$hostName" `
  -DnsName $hostName, 'localhost', $serverIp `
  -FriendlyName "Manga Archive HTTPS ($hostName)" `
  -CertStoreLocation 'Cert:\LocalMachine\My' `
  -KeyAlgorithm RSA `
  -KeyLength 2048 `
  -HashAlgorithm SHA256 `
  -KeyExportPolicy Exportable `
  -NotAfter (Get-Date).AddYears(5)

Export-PfxCertificate -Cert $cert -FilePath $pfxPath -Password $securePass -Force | Out-Null
Export-Certificate -Cert $cert -FilePath $cerPath -Force | Out-Null

# Trust this certificate on THIS PC so Edge/Chrome shows a trusted HTTPS padlock
Import-Certificate -FilePath $cerPath -CertStoreLocation 'Cert:\LocalMachine\Root' | Out-Null

# 2. Map domain in Windows hosts file
$hostsPath = Join-Path $env:SystemRoot 'System32\drivers\etc\hosts'
$escapedHost = [regex]::Escape($hostName)
$existing = @()
if (Test-Path $hostsPath) {
  $existing = @(Get-Content -Path $hostsPath -ErrorAction SilentlyContinue | Where-Object { $_ -notmatch "(?i)(^|\s)$escapedHost(\s|$)" })
}
if ($existing.Count -eq 0) {
  $existing = @('127.0.0.1       localhost')
}
$existing += "$serverIp    $hostName    # Manga Archive"

$item = Get-Item $hostsPath -ErrorAction SilentlyContinue
if ($item -and ($item.Attributes -band [IO.FileAttributes]::ReadOnly)) {
  $item.Attributes = $item.Attributes -bxor [IO.FileAttributes]::ReadOnly
}
[System.IO.File]::WriteAllLines($hostsPath, [string[]]$existing, [System.Text.Encoding]::ASCII)
ipconfig /flushdns | Out-Null

# 3. Forward standard HTTPS 443 -> 3443 and HTTP 80 -> 3002 (persistent)
try {
  $svc = Get-Service -Name 'iphlpsvc' -ErrorAction SilentlyContinue
  if ($svc -and $svc.Status -ne 'Running') { Start-Service -Name 'iphlpsvc' }
} catch {}
netsh interface portproxy delete v4tov4 listenaddress=0.0.0.0 listenport=443 2>$null | Out-Null
netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=443 connectaddress=127.0.0.1 connectport=$httpsPort | Out-Null
netsh interface portproxy delete v4tov4 listenaddress=0.0.0.0 listenport=80 2>$null | Out-Null
netsh interface portproxy add v4tov4 listenaddress=0.0.0.0 listenport=80 connectaddress=127.0.0.1 connectport=$port | Out-Null

# 4. Open Windows Firewall for TCP 443, 80, 3443, 3002 on Domain, Private, Public
foreach ($p in @(443, 80, $httpsPort, $port)) {
  $ruleName = "Manga Archive TCP $p"
  netsh advfirewall firewall delete rule name="$ruleName" 2>$null | Out-Null
  netsh advfirewall firewall add rule name="$ruleName" dir=in action=allow protocol=TCP localport=$p profile=domain,private,public remoteip=any | Out-Null
}

Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host " Manga Archive HTTPS configured successfully!" -ForegroundColor Green
Write-Host "   HTTPS URL     : https://$hostName" -ForegroundColor White
Write-Host "   HTTP redirect : http://$hostName -> https://$hostName" -ForegroundColor White
Write-Host "   Certificate   : $pfxPath" -ForegroundColor White
Write-Host "   Port forward  : 443 -> $httpsPort, 80 -> $port (persistent)" -ForegroundColor White
Write-Host "   Hosts entry   : $serverIp -> $hostName" -ForegroundColor White
Write-Host "   Firewall open : TCP 443, 80, $httpsPort, $port" -ForegroundColor White
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""
Write-Host " IMPORTANT: Restart Manga Archive (close old server window and run start-windows.bat)" -ForegroundColor Yellow
Write-Host " so Node.js loads the new HTTPS certificate!" -ForegroundColor Yellow
Write-Host ""
Write-Host " For OTHER PCs on SNGPL network:" -ForegroundColor Cyan
Write-Host "   1. Ask IT/DNS team to add A-Record: manga-archive.sngpl.com.pk -> $serverIp" -ForegroundColor Gray
Write-Host "   2. To remove browser warning on other PCs, install $cerPath" -ForegroundColor Gray
Write-Host "      into Trusted Root Certification Authorities (or replace certs\manga-archive.pfx with an SNGPL CA cert)." -ForegroundColor Gray
Write-Host ""
