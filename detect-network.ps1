# Manga Archive - network auto-detect
# Reads .env, inspects the current adapters, probes the Oracle hosts from
# tnsnames.ora and reports which connection actually works.
#   -Apply  : also write the working alias back to .env (backup kept)
param([switch]$Apply, [int]$WaitSeconds = 0)

$ErrorActionPreference = 'SilentlyContinue'
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$logDir = Join-Path $root 'logs'
New-Item -ItemType Directory -Force -Path $logDir | Out-Null
$report = @()

function Say($text, $color = 'Gray') { Write-Host $text -ForegroundColor $color; $script:report += $text }

# ---------------------------------------------------------------- settings
$settings = @{}
$envFile = Join-Path $root '.env'
if (Test-Path $envFile) {
  foreach ($line in (Get-Content $envFile)) {
    if ($line -match '^\s*#' -or $line -notmatch '=') { continue }
    if ($line -match '^\s*([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$') { $settings[$matches[1]] = $matches[2] }
  }
}
$port = if ($settings['PORT']) { [int]$settings['PORT'] } else { 3001 }
$tnsDir = $settings['TNS_ADMIN']
$currentAlias = $settings['ORACLE_CONNECT_STRING']

Say "==============================================================" 'Cyan'
Say " Manga Archive - network auto-detect" 'Cyan'
Say "==============================================================" 'Cyan'
Say ""

# ---------------------------------------------------------------- adapters
Say "1) Current network" 'White'
$adapters = @(Get-NetIPAddress -AddressFamily IPv4 | Where-Object {
  $_.IPAddress -ne '127.0.0.1' -and $_.IPAddress -notlike '169.254.*'
})
if ($adapters.Count -eq 0) {
  Say "   No active IPv4 address (only loopback). App will run on this PC only." 'Yellow'
} else {
  foreach ($a in $adapters) {
    $iface = Get-NetAdapter -InterfaceIndex $a.InterfaceIndex
    $gw = (Get-NetRoute -InterfaceIndex $a.InterfaceIndex -DestinationPrefix '0.0.0.0/0' | Select-Object -First 1).NextHop
    Say ("   {0,-15} {1,-24} {2,-10} gateway {3}" -f $a.IPAddress, $a.InterfaceAlias, $iface.Status, ($gw -replace '^$', '-')) 'Gray'
  }
}
$ssidLine = (netsh wlan show interfaces) | Select-String -Pattern '^\s*SSID\s+:' | Select-Object -First 1
if ($ssidLine) { Say ("   Wi-Fi SSID: " + ($ssidLine.Line -replace '.*:\s*', '')) 'Gray' }
$profile = Get-NetConnectionProfile | Select-Object -First 1
if ($profile) { Say ("   Network profile: " + $profile.NetworkCategory) 'Gray' }
Say ""

# ---------------------------------------------------------------- VPN
Say "   VPN (FortiClient)" 'White'
$vpnAdapters = @(Get-NetAdapter | Where-Object { $_.InterfaceDescription -match 'Fortinet|VPN' })
$vpnIp = $null
if ($vpnAdapters.Count -eq 0) {
  Say "   No Fortinet adapter found on this PC." 'DarkGray'
} else {
  $vpnIfIndexes = @($vpnAdapters | ForEach-Object { $_.ifIndex })
  foreach ($v in $vpnAdapters) {
    $ip = @(Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $_.ifIndex -eq $v.ifIndex -and $_.IPAddress -notlike '169.254.*' }) | Select-Object -First 1
    $color = if ($v.Status -eq 'Up' -and $ip) { 'Green' } elseif ($v.Status -eq 'Disabled') { 'Red' } else { 'DarkGray' }
    Say ("   {0,-34} {1,-12} {2}" -f $v.Name, $v.Status, $(if ($ip) { $ip.IPAddress } else { '-' })) $color
  }
  $vpnIp = @(Get-NetIPAddress -AddressFamily IPv4 | Where-Object { $vpnIfIndexes -contains $_.ifIndex -and $_.IPAddress -notlike '169.254.*' }) | Select-Object -First 1
  if ($vpnIp) {
    Say ("   Tunnel IP: {0}  (VPN is connected)" -f $vpnIp.IPAddress) 'Green'
  } else {
    Say "   Tunnel IP: none  ->  VPN is NOT connected" 'Yellow'
    if ($vpnAdapters | Where-Object { $_.Status -eq 'Disabled' }) {
      Say "   A Fortinet adapter is DISABLED - run Enable-FortiVPN-Adapters.bat as administrator." 'Red'
    }
  }
}
Say ""

# ---------------------------------------------------------------- port usage
$busyListen = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
$reuse = [bool]$busyListen
if ($reuse) {
  Say ("   Port {0}: an app is already running (PID {1}) - the launcher will reuse it." -f $port, $busyListen[0].OwningProcess) 'Yellow'
  Say ""
}

# ---------------------------------------------------------------- tns
Say "2) Oracle connections found in tnsnames.ora" 'White'
$targets = @()
$tnsFile = if ($tnsDir) { Join-Path $tnsDir 'tnsnames.ora' } else { $null }
if ($tnsFile -and (Test-Path $tnsFile)) {
  $text = [System.IO.File]::ReadAllText($tnsFile)
  $aliasMatches = [regex]::Matches($text, '(?m)^\s*([A-Za-z0-9_.$#]+)\s*=')
  foreach ($m in $aliasMatches) {
    $alias = $m.Groups[1].Value
    $start = $m.Index + $m.Length
    $rest = $text.Substring($start)
    $next = [regex]::Match($rest, '(?m)^\s*[A-Za-z0-9_.$#]+\s*=')
    $body = if ($next.Success) { $rest.Substring(0, $next.Index) } else { $rest }
    $h = [regex]::Match($body, 'HOST\s*=\s*([^\s)]+)')
    $p = [regex]::Match($body, 'PORT\s*=\s*(\d+)')
    if ($h.Success) {
      $targets += [pscustomobject]@{
        Alias = $alias
        Host  = $h.Groups[1].Value
        Port  = if ($p.Success) { [int]$p.Groups[1].Value } else { 1521 }
      }
    }
  }
} else {
  Say "   tnsnames.ora not found at: $tnsDir" 'Yellow'
}

# Only the APEX entries matter for this app; the rest are listed but not probed
# (probing everything would make the start-up script slow).
$preferred = @($targets | Where-Object { $_.Alias -eq $currentAlias }) + @($targets | Where-Object { $_.Alias -match 'APEX' -and $_.Alias -ne $currentAlias })
$others = @($targets | Where-Object { $_.Alias -notmatch 'APEX' })
$seen = @{}
Say ""

function Test-Port([string]$h, [int]$p, [int]$ms = 2000) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $iar = $client.BeginConnect($h, $p, $null, $null)
    if (-not $iar.AsyncWaitHandle.WaitOne($ms)) { return $false }
    $client.EndConnect($iar)
    return $true
  } catch { return $false } finally { $client.Close() }
}

$working = $null
foreach ($t in $preferred) {
  $key = "$($t.Host):$($t.Port)"
  if ($seen.ContainsKey($key)) { continue }
  $seen[$key] = $true
  $ok = Test-Port $t.Host $t.Port
  $pref = if ($t.Alias -eq $currentAlias) { ' <== configured in .env' } else { '' }
  Say ("   {0,-14} {1,-22} {2}{3}" -f $t.Alias, $key, ($(if ($ok) { 'REACHABLE' } else { 'not reachable' })), $pref) $(if ($ok) { 'Green' } else { 'DarkGray' })
  if ($ok -and -not $working -and $t.Alias -match 'APEX') { $working = $t }
}

foreach ($t in $others) {
  Say ("   {0,-14} {1,-22} listed (not needed by this app)" -f $t.Alias, "$($t.Host):$($t.Port)") 'DarkGray'
}

# Optional wait: the user can connect FortiClient VPN while this runs.
if (-not $working -and $WaitSeconds -gt 0) {
  Say ""
  Say ("   Waiting up to {0}s for the company network / VPN ..." -f $WaitSeconds) 'Yellow'
  $deadline = (Get-Date).AddSeconds($WaitSeconds)
  while (-not $working -and (Get-Date) -lt $deadline) {
    Start-Sleep -Seconds 3
    foreach ($t in $preferred) {
      if (Test-Port $t.Host $t.Port 1500) { $working = $t; break }
    }
    if (-not $working) {
      Write-Host ("   ... still waiting ({0}s left) - connect FortiClient VPN now" -f [Math]::Max(0, [int]($deadline - (Get-Date)).TotalSeconds)) -ForegroundColor DarkYellow
    }
  }
  if ($working) { Say ("   Connected via {0}" -f $working.Alias) 'Green' }
  else { Say "   Timed out - continuing with the saved copy." 'Yellow' }
}
Say ""

# ---------------------------------------------------------------- verdict
Say "3) Result" 'White'
if ($working) {
  Say ("   Company Oracle is REACHABLE via {0} ({1}:{2})." -f $working.Alias, $working.Host, $working.Port) 'Green'
  Say "   Live data: ON" 'Green'
  if ($Apply) {
    $best = $working.Alias
    if ($best -ne $currentAlias) {
      Copy-Item $envFile "$envFile.bak" -Force
      $content = [System.IO.File]::ReadAllText($envFile)
      if ($content -match '(?m)^\s*ORACLE_CONNECT_STRING\s*=') {
        $content = [regex]::Replace($content, '(?m)^\s*ORACLE_CONNECT_STRING\s*=.*$', "ORACLE_CONNECT_STRING=$best")
      } else {
        $content = $content.TrimEnd() + "`r`nORACLE_CONNECT_STRING=$best`r`n"
      }
      [System.IO.File]::WriteAllText($envFile, $content, (New-Object System.Text.UTF8Encoding($false)))
      Say ("   Updated .env: ORACLE_CONNECT_STRING=$best (backup: .env.bak)") 'Green'
    }
    [System.IO.File]::WriteAllText((Join-Path $logDir 'detected-alias.txt'), $best, (New-Object System.Text.UTF8Encoding($false)))
  }
} else {
  Say "   Company Oracle is NOT reachable from this network." 'Yellow'
  Say "   Live data: OFF - the app will show the last saved copy (data/live-cache.json)." 'Yellow'
  if ($vpnIp) {
    Say "   VPN tunnel up hai, magar 172.22.x.x phir bhi reachable nahi." 'Yellow'
    Say "   Iska matlab DB aap ke 'remote connection' wale PC se milta hai - app usi remote PC par chalayein," 'Yellow'
    Say "   ya IT se VPN route / firewall ACL (172.22.24.127:1521) check karwayein." 'Yellow'
  } else {
    Say "   FortiClient VPN connect karein (profile P_20250930), phir dobara chalayein - ya isi window ka intezar rakhein." 'Yellow'
  }
  Say "   Note: domain join (sngpl.com.pk) khud 172.22.x.x ka route nahi banata." 'DarkGray'
  if ($Apply) {
    [System.IO.File]::WriteAllText((Join-Path $logDir 'detected-alias.txt'), '', (New-Object System.Text.UTF8Encoding($false)))
  }
}
Say ""
Say ("   App URL: http://localhost:{0}" -f $port) 'White'
$lan = $adapters | Where-Object { $_.IPAddress -notlike '169.254.*' } | Select-Object -First 1
if ($lan) { Say ("   Others  : http://{0}:{1}" -f $lan.IPAddress, $port) 'White' }
Say ""

# ---------------------------------------------------------------- files
[System.IO.File]::WriteAllText((Join-Path $logDir 'detected-port.txt'), [string]$port, (New-Object System.Text.UTF8Encoding($false)))
[System.IO.File]::WriteAllText((Join-Path $logDir 'reuse-port.txt'), $(if ($reuse) { '1' } else { '0' }), (New-Object System.Text.UTF8Encoding($false)))
$json = [pscustomobject]@{
  detectedAt = (Get-Date).ToString('o')
  port = $port
  wifi = if ($ssidLine) { $ssidLine.Line -replace '.*:\s*', '' } else { $null }
  profile = if ($profile) { [string]$profile.NetworkCategory } else { $null }
  addresses = @($adapters | ForEach-Object { [pscustomobject]@{ ip = $_.IPAddress; iface = $_.InterfaceAlias } })
  targets = @($targets | ForEach-Object { [pscustomobject]@{ alias = $_.Alias; host = $_.Host; port = $_.Port } })
  workingAlias = if ($working) { $working.Alias } else { $null }
  live = [bool]$working
}
[System.IO.File]::WriteAllText((Join-Path $logDir 'network-detect.json'), ($json | ConvertTo-Json -Depth 6), (New-Object System.Text.UTF8Encoding($false)))
