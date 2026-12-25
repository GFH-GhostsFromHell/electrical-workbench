# Real update: installs the published 0.8.3, updates it with this build's installer through the app's own update code,
# and checks that the open app was closed, replaced and opened again. Needs a clean Windows CI runner.
param(
    [Parameter(Mandatory)][string]$Msi,
    [Parameter(Mandatory)][string]$EvidenceDir,
    [ValidateSet('x64', 'arm64')][string]$Arch = 'x64'
)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force -Path $EvidenceDir | Out-Null
$tests = Join-Path $PSScriptRoot '../SmokeTests/PreviewPolicy.Tests.csproj'
$installDir = Join-Path $env:ProgramFiles 'GFH Electrical Workbench Windows Preview'
$exe = Join-Path $installDir 'ElectricalWorkbench.WindowsPreview.exe'
function Installed { if (Test-Path -LiteralPath $exe) { $v = [Diagnostics.FileVersionInfo]::GetVersionInfo((Join-Path $installDir 'ElectricalWorkbench.WindowsPreview.dll')); "$($v.FileMajorPart).$($v.FileMinorPart).$($v.FileBuildPart)" } }
if (Installed) { throw 'Expected a clean runner' }
# The same check, download and verification the app does, against the real published releases.
$feed = Join-Path $EvidenceDir 'feed'
dotnet run --project $tests -c Release -- --live-feed $feed
if ($LASTEXITCODE -ne 0) { throw 'The published release could not be checked and downloaded' }
$old = Join-Path $env:RUNNER_TEMP 'ewb-old.msi'
Invoke-WebRequest "https://github.com/GFH-GhostsFromHell/electrical-workbench/releases/download/windows-v0.8.3/ElectricalWorkbench-0.8.3-$Arch.msi" -OutFile $old
$p = Start-Process msiexec.exe -ArgumentList @('/i', "`"$old`"", '/qn', '/norestart') -PassThru -Wait
if ($p.ExitCode -ne 0 -or (Installed) -ne '0.8.3') { throw "Old version did not install ($($p.ExitCode), $(Installed))" }
$running = Start-Process -FilePath $exe -PassThru
Start-Sleep -Seconds 8
if ($running.HasExited) { throw 'The old app did not stay open' }
$log = Join-Path $EvidenceDir 'update.log'
dotnet run --project $tests -c Release -- --install (Resolve-Path -LiteralPath $Msi).Path $exe $log
if ($LASTEXITCODE -ne 0) { throw 'The update did not start' }
$again = $null
for ($i = 0; $i -lt 150 -and !$again; $i++) { Start-Sleep -Seconds 2; $again = Get-Process ElectricalWorkbench.WindowsPreview -ErrorAction SilentlyContinue | Where-Object { $_.Id -ne $running.Id } | Select-Object -First 1 }
$now = Installed
Remove-Item -LiteralPath $feed -Recurse -Force
if (!$running.HasExited) { throw 'The old app was left open' }
if (!$again) { throw "The app did not open again after updating (installed: $now)" }
if ($now -eq '0.8.3' -or !$now) { throw "The version did not change ($now)" }
$link = (New-Object -ComObject WScript.Shell).CreateShortcut((Join-Path ([Environment]::GetFolderPath('CommonPrograms')) 'Electrical Workbench Windows Preview.lnk'))
if ($link.TargetPath -ne $exe -or $link.IconLocation -match '\\Installer\\') { throw "The shortcut was not replaced by the update: $($link.TargetPath) / $($link.IconLocation)" }
Start-Sleep -Seconds 6
$again.Refresh(); if ($again.HasExited) { throw 'The updated app closed by itself' }
Write-Host "Updated 0.8.3 to $now and the app opened again."
$again | Stop-Process -Force; Start-Sleep -Seconds 2
$p = Start-Process msiexec.exe -ArgumentList @('/x', "`"$((Resolve-Path -LiteralPath $Msi).Path)`"", '/qn', '/norestart') -PassThru -Wait
if ($p.ExitCode -ne 0 -or (Installed)) { throw 'Uninstall after the update failed' }
