$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$Task = Get-ScheduledTask -TaskName 'MangaArchive-Background' -ErrorAction SilentlyContinue
if (-not $Task) { Write-Host 'Background task is not installed. Run Install-MangaArchive-Background.bat once.'; exit 1 }
$Info = Get-ScheduledTaskInfo -TaskName 'MangaArchive-Background'
Write-Host "Task state: $($Task.State)"
Write-Host "Last run: $($Info.LastRunTime)"
Write-Host "Last result: $($Info.LastTaskResult)"
$Port = 3002
$EnvFile = Join-Path $Root '.env'
if (Test-Path $EnvFile) {
    $Line = Get-Content $EnvFile | Where-Object { $_ -match '^\s*PORT\s*=' } | Select-Object -First 1
    if ($Line -and $Line -match '^\s*PORT\s*=\s*(\d+)') { $Port = [int]$Matches[1] }
}
try {
    $Response = Invoke-WebRequest -Uri "http://127.0.0.1:$Port/" -UseBasicParsing -TimeoutSec 3
    Write-Host "HTTP check: $($Response.StatusCode) at http://localhost:$Port/" -ForegroundColor Green
} catch { Write-Host "HTTP check failed at http://localhost:$Port/. Check the logs folder." -ForegroundColor Yellow }
