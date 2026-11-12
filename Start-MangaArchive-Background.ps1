$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$TaskName = 'MangaArchive-Background'
$StopFile = Join-Path $Root 'logs\manga-archive.stop'
if (-not (Get-ScheduledTask -TaskName $TaskName -ErrorAction SilentlyContinue)) { throw 'Background task is not installed. Run Install-MangaArchive-Background.bat once.' }
Remove-Item $StopFile -Force -ErrorAction SilentlyContinue
Start-ScheduledTask -TaskName $TaskName
Start-Sleep -Seconds 2
Write-Host 'Manga Archive background task started.'
