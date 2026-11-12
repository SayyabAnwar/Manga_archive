$ErrorActionPreference = 'Continue'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$TaskName = 'MangaArchive-Background'
$LogDir = Join-Path $Root 'logs'
$StopFile = Join-Path $LogDir 'manga-archive.stop'
$PidFile = Join-Path $LogDir 'manga-archive-node.pid'
New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
Set-Content -Path $StopFile -Value 'stop' -Encoding ASCII
if (Test-Path $PidFile) {
    $RawPid = (Get-Content $PidFile -Raw).Trim()
    $NodePid = 0
    if ([int]::TryParse($RawPid, [ref]$NodePid)) {
        $Process = Get-CimInstance Win32_Process -Filter "ProcessId = $NodePid" -ErrorAction SilentlyContinue
        if ($Process -and $Process.Name -ieq 'node.exe' -and $Process.CommandLine -like '*server.js*') { Stop-Process -Id $NodePid -Force -ErrorAction SilentlyContinue }
    }
}
Stop-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue
Write-Host 'Manga Archive background task stopped. Run Start-MangaArchive-Background.bat to start it again.'
