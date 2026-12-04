$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$LogDir = Join-Path $Root 'logs'
New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
$StopFile = Join-Path $LogDir 'manga-archive.stop'
$PidFile = Join-Path $LogDir 'manga-archive-node.pid'
$NodeFile = Join-Path $LogDir 'node-path.txt'

# Clear a stop request left by the previous Windows session, then supervise Node.
Remove-Item $StopFile -Force -ErrorAction SilentlyContinue
$Node = if (Test-Path $NodeFile) { (Get-Content $NodeFile -Raw).Trim() } else { (Get-Command node.exe -ErrorAction Stop).Source }
if (-not (Test-Path $Node)) { throw "Node.js executable not found: $Node" }

# Clean up any orphaned Node process recorded from an earlier supervisor run
if (Test-Path $PidFile) {
    $OldPid = (Get-Content $PidFile -Raw -ErrorAction SilentlyContinue).Trim()
    if ($OldPid -match '^\d+$') {
        $OldProc = Get-Process -Id ([int]$OldPid) -ErrorAction SilentlyContinue
        if ($OldProc -and $OldProc.ProcessName -eq 'node') {
            try { Stop-Process -Id $OldProc.Id -Force -ErrorAction SilentlyContinue } catch {}
            Start-Sleep -Seconds 1
        }
    }
}

while (-not (Test-Path $StopFile)) {
    $Stamp = Get-Date -Format 'yyyy-MM-dd'
    $Stdout = Join-Path $LogDir "server-background-$Stamp.log"
    $Stderr = Join-Path $LogDir "server-background-error-$Stamp.log"
    $SupLog = Join-Path $LogDir "supervisor-$Stamp.log"
    try {
        Add-Content -Path $SupLog -Value "[$(Get-Date -Format s)] Starting Manga Archive Node process..."
        $Process = Start-Process -FilePath $Node -ArgumentList 'server.js' -WorkingDirectory $Root -RedirectStandardOutput $Stdout -RedirectStandardError $Stderr -WindowStyle Hidden -PassThru
        Set-Content -Path $PidFile -Value $Process.Id -Encoding ASCII
        Add-Content -Path $SupLog -Value "[$(Get-Date -Format s)] Manga Archive background process started (PID $($Process.Id))."
        while (-not $Process.HasExited) {
            Start-Sleep -Seconds 2
            $Process.Refresh()
            if (Test-Path $StopFile) {
                try { Stop-Process -Id $Process.Id -Force -ErrorAction SilentlyContinue } catch {}
                break
            }
        }
        $Process.Refresh()
        if (Test-Path $PidFile) { Remove-Item $PidFile -Force -ErrorAction SilentlyContinue }
        if (Test-Path $StopFile) { break }
        Add-Content -Path $SupLog -Value "[$(Get-Date -Format s)] Node exited with code $($Process.ExitCode); retrying in 10 seconds."
    } catch {
        Add-Content -Path $SupLog -Value "[$(Get-Date -Format s)] ERROR: $($_.Exception.Message)"
    }
    for ($i = 0; $i -lt 10 -and -not (Test-Path $StopFile); $i++) { Start-Sleep -Seconds 1 }
}
Remove-Item $PidFile -Force -ErrorAction SilentlyContinue
