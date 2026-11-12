# Manga Archive (port 3001) - network diagnostics, read-only
$companyIp = '172.17.133.103'
$port = 3001
$ErrorActionPreference = 'SilentlyContinue'
$ProgressPreference = 'SilentlyContinue'

function Line($text, $color = 'Gray') { Write-Host $text -ForegroundColor $color }

Line "==============================================================" 'Cyan'
Line " Manga Archive - network check (port $port)" 'Cyan'
Line "==============================================================" 'Cyan'
Write-Host ""

Line "1) This computer"
Get-NetIPAddress -AddressFamily IPv4 |
  Where-Object { $_.IPAddress -ne '127.0.0.1' -and $_.IPAddress -notlike '169.254.*' } |
  Select-Object IPAddress, PrefixLength, InterfaceAlias |
  Format-Table -AutoSize | Out-String | Write-Host

$hasCompanyIp = [bool](Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.IPAddress -eq $companyIp })
if ($hasCompanyIp) {
  Line "   COMPANY LAN IP $companyIp : ACTIVE" 'Green'
} else {
  Line "   COMPANY LAN IP $companyIp : NOT ACTIVE - connect the company Ethernet cable" 'Yellow'
}
Write-Host ""

Line "2) App listener on port $port"
$listener = Get-NetTCPConnection -LocalPort $port -State Listen
if ($listener) {
  $listener | Select-Object LocalAddress, LocalPort, OwningProcess | Format-Table -AutoSize | Out-String | Write-Host
  if (($listener | Where-Object { $_.LocalAddress -eq '0.0.0.0' -or $_.LocalAddress -eq '::' })) {
    Line "   Bound to all interfaces: YES" 'Green'
  } else {
    Line "   Bound to loopback only: other computers CANNOT connect" 'Red'
  }
} else {
  Line "   Not listening - start start-windows.bat in this folder" 'Red'
}
Write-Host ""

Line "3) HTTP response"
foreach ($url in @("http://localhost:$port/", "http://${companyIp}:$port/")) {
  try {
    $r = Invoke-WebRequest -Uri $url -UseBasicParsing -TimeoutSec 5
    Line "   $url  ->  $($r.StatusCode)  ($($r.RawContentLength) bytes)" 'Green'
  } catch {
    Line "   $url  ->  FAILED" 'Red'
  }
}
Write-Host ""

Line "4) Windows Firewall rule"
$rule = netsh advfirewall firewall show rule name="Manga Archive TCP 3001" 2>$null | Select-String "Enabled|Action|Profiles|RemoteIP|LocalPort"
if ($rule) {
  $rule | ForEach-Object { Write-Host "   $($_.Line.Trim())" }
  Line "   Rule exists: YES" 'Green'
} else {
  Line "   Rule exists: NO" 'Red'
  Line "   -> Run Open-Firewall-Port-3001.bat as administrator (one time)." 'Yellow'
}
Write-Host ""

Line "5) URLs to share"
Line "   This PC      : http://localhost:$port" 'White'
Line "   Company LAN  : http://${companyIp}:$port" 'White'
Line "   Computer FQDN: http://$env:COMPUTERNAME.$((Get-CimInstance Win32_ComputerSystem).Domain):$port" 'White'
Write-Host ""

Line "Done. Nothing was changed by this script." 'Cyan'
Write-Host ""
Read-Host "Press Enter to close"
