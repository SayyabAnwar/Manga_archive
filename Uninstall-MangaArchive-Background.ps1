$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
& (Join-Path $Root 'Stop-MangaArchive-Background.ps1')
Unregister-ScheduledTask -TaskName 'MangaArchive-Background' -Confirm:$false -ErrorAction SilentlyContinue
Write-Host 'Manga Archive background startup task removed. Project files and data were not deleted.'
