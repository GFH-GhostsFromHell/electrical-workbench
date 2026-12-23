param(
    [Parameter(Mandatory)][string]$PublishDir,
    [Parameter(Mandatory)][string]$Msi,
    [Parameter(Mandatory)][string]$EvidenceDir
)
$ErrorActionPreference = 'Stop'
$Msi = (Resolve-Path -LiteralPath $Msi).Path
$PublishDir = (Resolve-Path -LiteralPath $PublishDir).Path
New-Item -ItemType Directory -Force -Path $EvidenceDir | Out-Null
$EvidenceDir = (Resolve-Path -LiteralPath $EvidenceDir).Path
$installDir = Join-Path $env:ProgramFiles 'GFH Electrical Workbench Windows Preview'
$shortcut = Join-Path ([Environment]::GetFolderPath('CommonPrograms')) 'Electrical Workbench Windows Preview.lnk'
$desktop = Join-Path ([Environment]::GetFolderPath('CommonDesktopDirectory')) 'Electrical Workbench Windows Preview.lnk'
$report = [ordered]@{ passed = $false; install = $false; payloadFiles = 0; shortcut = $false; launch = $false; uninstall = $false }
$installed = $false
function Invoke-Msi([string]$Operation, [string]$Log) {
    $p = Start-Process msiexec.exe -ArgumentList @($Operation, ('"' + $Msi + '"'), '/qn', '/norestart', '/L*v', ('"' + (Join-Path $EvidenceDir $Log) + '"')) -PassThru -Wait
    if ($p.ExitCode -ne 0) { throw "msiexec $Operation exited with $($p.ExitCode); inspect $Log" }
}
try {
    if ((Test-Path -LiteralPath $installDir) -or (Test-Path -LiteralPath $shortcut) -or (Test-Path -LiteralPath $desktop)) { throw 'Expected clean Windows CI runner' }
    Invoke-Msi '/i' 'install.log'
    $installed = $true
    $report.install = $true
    foreach ($file in Get-ChildItem -LiteralPath $PublishDir -File -Recurse) {
        $relative = [IO.Path]::GetRelativePath($PublishDir, $file.FullName)
        $actual = Join-Path $installDir $relative
        if (!(Test-Path -LiteralPath $actual -PathType Leaf)) { throw "Installed file missing: $relative" }
        if ((Get-FileHash -LiteralPath $actual).Hash -ne (Get-FileHash -LiteralPath $file.FullName).Hash) { throw "Installed file differs: $relative" }
        $report.payloadFiles += 1
    }
    if (!(Test-Path -LiteralPath $shortcut -PathType Leaf)) { throw 'Start menu shortcut missing' }
    if (!(Test-Path -LiteralPath $desktop -PathType Leaf)) { throw 'Desktop shortcut missing' }
    $report.shortcut = $true
    $exe = Join-Path $installDir 'ElectricalWorkbench.WindowsPreview.exe'
    $smoke = Join-Path $EvidenceDir 'installed-smoke.json'
    $p = Start-Process -FilePath $exe -ArgumentList @('--smoke-test', ('"' + $smoke + '"')) -PassThru
    if (!$p.WaitForExit(240000)) { Stop-Process -Id $p.Id -Force; throw 'Installed app timed out' }
    if (!(Test-Path $smoke) -or $p.ExitCode -ne 0 -or !(Get-Content $smoke -Raw | ConvertFrom-Json).passed) { if (Test-Path $smoke) { Write-Host "::error::$((Get-Content $smoke -Raw) -replace '\s+',' ')" }; throw 'Installed application smoke failed' }
    $report.launch = $true
    Invoke-Msi '/x' 'uninstall.log'
    $installed = $false
    if ((Test-Path -LiteralPath $installDir) -or (Test-Path -LiteralPath $shortcut) -or (Test-Path -LiteralPath $desktop)) { throw 'Uninstall left program files or Start menu shortcut' }
    $report.uninstall = $true
    $report.passed = $true
} catch {
    $report.error = $_.Exception.Message
    throw
} finally {
    if ($installed) {
        try { Invoke-Msi '/x' 'cleanup.log' } catch { Write-Warning $_.Exception.Message }
    }
    $report | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $EvidenceDir 'installer-report.json')
    $report | ConvertTo-Json
}
