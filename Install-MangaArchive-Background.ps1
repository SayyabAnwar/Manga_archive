$ErrorActionPreference = 'Stop'
$Root = Split-Path -Parent $MyInvocation.MyCommand.Path
$LogDir = Join-Path $Root 'logs'
New-Item -ItemType Directory -Path $LogDir -Force | Out-Null
$EnvFile = Join-Path $Root '.env'
$ExampleEnv = Join-Path $Root '.env.example'
if (-not (Test-Path $EnvFile)) {
    if (Test-Path $ExampleEnv) { Copy-Item $ExampleEnv $EnvFile } else { throw '.env is missing. Restore the supplied .env.example and copy it to .env.' }
    throw '.env was missing, so a template was created. Edit .env with the DATACENT Oracle password and correct Oracle paths, then run this installer again.'
}
$EnvLines = Get-Content $EnvFile
$PasswordLine = $EnvLines | Where-Object { $_ -match '^\s*ORACLE_PASSWORD\s*=' } | Select-Object -First 1
$OraclePassword = if ($PasswordLine) { ($PasswordLine -split '=',2)[1].Trim().Trim('"').Trim("'") } else { '' }
if (-not $OraclePassword -or $OraclePassword -match '^(your_|replace_|placeholder|change_me)' ) {
    throw 'Set ORACLE_PASSWORD in .env to the DATACENT Oracle database password (not the LDAP user password), then run this installer again. Do not send the password in chat.'
}
function Read-EnvValue([string]$Name, [string]$Default='') {
    $Line = $EnvLines | Where-Object { $_ -match ('^\s*' + [regex]::Escape($Name) + '\s*=') } | Select-Object -First 1
    if ($Line) { return (($Line -split '=',2)[1].Trim().Trim('"').Trim("'")) }
    return $Default
}
$TnsPath = Read-EnvValue 'TNS_ADMIN'
$SqlPlusPath = Read-EnvValue 'ORACLE_SQLPLUS_PATH'
$ConnectString = Read-EnvValue 'ORACLE_CONNECT_STRING' 'APEXDB_PROD'

function Set-EnvValue([string]$Name,[string]$Value) {
    $Pattern='^\s*'+[regex]::Escape($Name)+'\s*='
    $Updated=$false
    $Lines=@(Get-Content $EnvFile | ForEach-Object {
        if ($_ -match $Pattern) { $Updated=$true; "$Name=$Value" } else { $_ }
    })
    if (-not $Updated) { $Lines += "$Name=$Value" }
    Set-Content -Path $EnvFile -Value $Lines -Encoding UTF8
    $script:EnvLines=$Lines
}

# Correct stale example paths automatically. The earlier project setup found
# Instant Client in D:\SOFTWARE\instantclient_21_8 on this host.
$OracleRoots=@()
if ($SqlPlusPath -and (Test-Path $SqlPlusPath -PathType Leaf)) { $OracleRoots += Split-Path -Parent $SqlPlusPath }
if ($env:ORACLE_HOME -and (Test-Path $env:ORACLE_HOME -PathType Container)) { $OracleRoots += $env:ORACLE_HOME }
$OracleRoots += @(
    'D:\SOFTWARE\instantclient_21_8',
    'D:\SOFTWARE',
    'C:\Oracle',
    (Join-Path $env:ProgramFiles 'Oracle'),
    (Join-Path $env:LOCALAPPDATA 'Oracle')
) | Where-Object { $_ -and (Test-Path $_ -PathType Container) }
$OracleRoots=@($OracleRoots | Select-Object -Unique)

if (-not $SqlPlusPath -or -not (Test-Path $SqlPlusPath -PathType Leaf)) {
    $FoundSqlPlus=$null
    foreach($Candidate in @(
        'D:\SOFTWARE\instantclient_21_8\sqlplus.exe',
        (Join-Path (Join-Path $env:ProgramFiles 'Oracle') 'sqlplus.exe')
    )) { if(Test-Path $Candidate -PathType Leaf){$FoundSqlPlus=$Candidate;break} }
    if(-not $FoundSqlPlus){
        foreach($SearchRoot in $OracleRoots){
            $FoundSqlPlus=Get-ChildItem -Path $SearchRoot -Filter 'sqlplus.exe' -File -Recurse -ErrorAction SilentlyContinue | Select-Object -First 1 -ExpandProperty FullName
            if($FoundSqlPlus){break}
        }
    }
    if($FoundSqlPlus){$SqlPlusPath=$FoundSqlPlus;Set-EnvValue 'ORACLE_SQLPLUS_PATH' $SqlPlusPath}
    else{throw 'sqlplus.exe was not found. Install Oracle Instant Client with SQL*Plus, then set ORACLE_SQLPLUS_PATH in .env.'}
}

# Direct host:port/service connections do not need tnsnames.ora.
$NeedsTns=($ConnectString -notmatch '[:/\\]')
if($TnsPath){$ExistingTns=Join-Path $TnsPath 'tnsnames.ora';if((-not (Test-Path $ExistingTns -PathType Leaf)) -or ($NeedsTns -and -not (Select-String -Path $ExistingTns -Pattern ('(?im)^\s*'+[regex]::Escape($ConnectString)+'\s*=') -Quiet))){$TnsPath=''}}
if($NeedsTns -and -not $TnsPath){
    $AliasPattern='(?im)^\s*'+[regex]::Escape($ConnectString)+'\s*='
    foreach($SearchRoot in $OracleRoots){
        $QuickCandidates=@((Join-Path $SearchRoot 'network\admin'),$SearchRoot)
        foreach($Candidate in $QuickCandidates){
            $TnsFile=Join-Path $Candidate 'tnsnames.ora'
            if((Test-Path $TnsFile -PathType Leaf) -and (Select-String -Path $TnsFile -Pattern $AliasPattern -Quiet)){$TnsPath=$Candidate;break}
        }
        if($TnsPath){break}
        $FoundFiles=Get-ChildItem -Path $SearchRoot -Filter 'tnsnames.ora' -File -Recurse -ErrorAction SilentlyContinue
        foreach($FoundFile in $FoundFiles){
            if(Select-String -Path $FoundFile.FullName -Pattern $AliasPattern -Quiet){$TnsPath=$FoundFile.DirectoryName;break}
        }
        if($TnsPath){break}
    }
    if(-not $TnsPath){
        Add-Type -AssemblyName System.Windows.Forms
        $Picker=New-Object System.Windows.Forms.FolderBrowserDialog
        $Picker.Description="Select the folder containing tnsnames.ora with alias '$ConnectString' (usually an Oracle network\\admin folder)."
        $Picker.ShowNewFolderButton=$false
        $Preferred='D:\SOFTWARE\instantclient_21_8\network\admin'
        if(Test-Path $Preferred -PathType Container){$Picker.SelectedPath=$Preferred}
        while(-not $TnsPath){
            $Choice=$Picker.ShowDialog()
            if($Choice -ne [System.Windows.Forms.DialogResult]::OK){throw "Oracle network folder was not selected. Select the folder whose tnsnames.ora contains alias '$ConnectString', then run the installer again."}
            $TnsFile=Join-Path $Picker.SelectedPath 'tnsnames.ora'
            if((Test-Path $TnsFile -PathType Leaf) -and (Select-String -Path $TnsFile -Pattern $AliasPattern -Quiet)){$TnsPath=$Picker.SelectedPath}
            else{[System.Windows.Forms.MessageBox]::Show("That folder must contain tnsnames.ora with the '$ConnectString' alias.",'Manga Archive Oracle setup') | Out-Null}
        }
    }
    Set-EnvValue 'TNS_ADMIN' $TnsPath
}
if($TnsPath -and (Test-Path $TnsPath -PathType Container) -and (Read-EnvValue 'TNS_ADMIN') -ne $TnsPath){Set-EnvValue 'TNS_ADMIN' $TnsPath}
$Node = (Get-Command node.exe -ErrorAction Stop).Source
$NodeVersion = (& $Node --version).Trim()
if ($LASTEXITCODE -ne 0) { throw 'Node.js could not be started.' }
Set-Content -Path (Join-Path $LogDir 'node-path.txt') -Value $Node -Encoding UTF8
$TaskName = 'MangaArchive-Background'
$Runner = Join-Path $Root 'Run-MangaArchive-Background.ps1'
$PowerShell = Join-Path $env:SystemRoot 'System32\WindowsPowerShell\v1.0\powershell.exe'
$Arguments = '-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File "' + $Runner + '"'
$Action = New-ScheduledTaskAction -Execute $PowerShell -Argument $Arguments -WorkingDirectory $Root
$CurrentUser = "$env:USERDOMAIN\$env:USERNAME"
$Trigger = New-ScheduledTaskTrigger -AtLogOn -User $CurrentUser
$Settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -ExecutionTimeLimit ([TimeSpan]::Zero) -MultipleInstances IgnoreNew -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
# Interactive-token task needs no saved Windows password. It runs hidden while this account is signed in.
$Principal = New-ScheduledTaskPrincipal -UserId $CurrentUser -LogonType Interactive -RunLevel Limited
$Task = New-ScheduledTask -Action $Action -Trigger $Trigger -Settings $Settings -Principal $Principal -Description 'Runs the Manga Archive Node.js app hidden in the background while the Windows user is signed in; Node is supervised and restarted if it exits.'
Register-ScheduledTask -TaskName $TaskName -InputObject $Task -Force | Out-Null
Remove-Item (Join-Path $LogDir 'manga-archive.stop') -Force -ErrorAction SilentlyContinue
Start-ScheduledTask -TaskName $TaskName
Start-Sleep -Seconds 3
$State = (Get-ScheduledTask -TaskName $TaskName).State
Write-Host ''
Write-Host 'Manga Archive background task installed.' -ForegroundColor Green
Write-Host "Node.js: $NodeVersion ($Node)"
Write-Host "Task state: $State"
Write-Host 'It starts at Windows sign-in, runs without an open console window, and retries if Node exits.'
Write-Host 'No Windows password prompt is required. Keep the Windows account signed in; signing out stops this task until next sign-in.'
Write-Host 'Check the site at the PORT configured in .env (included config defaults to 3002).'
Write-Host 'Use Start-MangaArchive-Background.bat, Stop-MangaArchive-Background.bat, or MangaArchive-Background-Status.bat to control/check it.'
Write-Host 'Logs are saved in the project logs folder.'
