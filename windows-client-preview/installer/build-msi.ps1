param(
    [Parameter(Mandatory)][string]$PublishDir,
    [Parameter(Mandatory)][string]$OutputDir,
    [ValidateSet('x64', 'arm64')][string]$Arch = 'x64'
)
$ErrorActionPreference = 'Stop'
$PublishDir = (Resolve-Path -LiteralPath $PublishDir).Path
$OutputDir = [IO.Path]::GetFullPath($OutputDir)
$exeName = 'ElectricalWorkbench.WindowsPreview.exe'
$metadata = [Diagnostics.FileVersionInfo]::GetVersionInfo((Join-Path $PublishDir 'ElectricalWorkbench.WindowsPreview.dll'))
$previewVersion = "$($metadata.FileMajorPart).$($metadata.FileMinorPart).$($metadata.FileBuildPart)"
if ($metadata.FileMajorPart -gt 255 -or $metadata.FileMinorPart -gt 255 -or $metadata.FileBuildPart -gt 65535) { throw 'Assembly version exceeds MSI version limits' }
Write-Host "Packaging preview version $previewVersion"
if (!(Test-Path -LiteralPath (Join-Path $PublishDir $exeName) -PathType Leaf)) { throw 'Published app executable is missing' }
if (!(Test-Path -LiteralPath (Join-Path $PublishDir 'Assets/electrician-calculator.html') -PathType Leaf)) { throw 'Published offline assets missing' }
# Use the WiX 3 toolchain already present on the Windows build agent. No package downloads or signing.
$candidates = @()
if ($env:WIX) { $candidates += (Join-Path $env:WIX 'bin') }
$candidates += (Join-Path ${env:ProgramFiles(x86)} 'WiX Toolset v3.14/bin')
$candle = Get-Command candle.exe -ErrorAction SilentlyContinue
if ($candle) { $candidates += (Split-Path $candle.Source) }
$bin = $candidates | Where-Object { (Test-Path (Join-Path $_ 'heat.exe')) -and (Test-Path (Join-Path $_ 'candle.exe')) -and (Test-Path (Join-Path $_ 'light.exe')) } | Select-Object -First 1
if (!$bin) { throw 'WiX 3 build tools not found. Use the existing Windows CI runner or install WiX 3 build tools locally.' }
New-Item -ItemType Directory -Force -Path $OutputDir | Out-Null
$work = Join-Path ([IO.Path]::GetTempPath()) ('ewb-msi-' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $work | Out-Null
function Invoke-Wix([string]$Tool, [string[]]$Arguments) {
    & (Join-Path $bin $Tool) @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Tool exited with code $LASTEXITCODE" }
}
try {
    $harvest = Join-Path $work 'Payload.wxs'
    Invoke-Wix 'heat.exe' @('dir', $PublishDir, '-nologo', '-ag', '-scom', '-sreg', '-sfrag', '-srd', '-dr', 'INSTALLFOLDER', '-cg', 'PreviewFiles', '-var', 'var.PublishDir', '-out', $harvest)
    [xml]$xml = Get-Content -LiteralPath $harvest -Raw
    $ns = New-Object System.Xml.XmlNamespaceManager($xml.NameTable)
    $ns.AddNamespace('w', 'http://schemas.microsoft.com/wix/2006/wi')
    $main = @($xml.SelectNodes('//w:File', $ns) | Where-Object { $_.GetAttribute('Source').EndsWith('\'+$exeName, [StringComparison]::OrdinalIgnoreCase) })
    if ($main.Count -ne 1) { throw 'Expected exactly one main executable in harvested payload' }
    # Start menu and desktop shortcuts. Preview.wxs turns advertising off, so they point at the program and use its icon.
    # Never give them an Icon: Windows Installer deletes that file at each update, and pinned taskbar buttons turn white.
    foreach ($place in @(@('PreviewStartMenu', 'ProgramMenuFolder'), @('PreviewDesktop', 'DesktopFolder'))) {
        $shortcut = $xml.CreateElement('Shortcut', $ns.LookupNamespace('w'))
        $shortcut.SetAttribute('Id', $place[0])
        $shortcut.SetAttribute('Directory', $place[1])
        $shortcut.SetAttribute('Name', 'Electrical Workbench Windows Preview')
        $shortcut.SetAttribute('Description', 'Electrical Workbench for Windows (C# preview)')
        $shortcut.SetAttribute('WorkingDirectory', 'INSTALLFOLDER')
        $shortcut.SetAttribute('Advertise', 'yes')
        [void]$main[0].AppendChild($shortcut)
    }
    foreach ($component in $xml.SelectNodes('//w:Component', $ns)) { $component.SetAttribute('Win64', 'yes') }
    $xml.Save($harvest)
    $productObj = Join-Path $work 'Preview.wixobj'
    $payloadObj = Join-Path $work 'Payload.wixobj'
    Invoke-Wix 'candle.exe' @('-nologo', '-ext', 'WixUtilExtension', '-arch', $Arch, "-dPreviewVersion=$previewVersion", "-dIconFile=$(Join-Path $PSScriptRoot '../Workbench.ico')", '-out', $productObj, (Join-Path $PSScriptRoot 'Preview.wxs'))
    Invoke-Wix 'candle.exe' @('-nologo', '-ext', 'WixUtilExtension', '-arch', $Arch, "-dPublishDir=$PublishDir", '-out', $payloadObj, $harvest)
    $msi = Join-Path $OutputDir "ElectricalWorkbench-WindowsPreview-$Arch.msi"
    Invoke-Wix 'light.exe' @('-nologo', '-ext', 'WixUtilExtension', '-out', $msi, $productObj, $payloadObj)
    if (!(Test-Path -LiteralPath $msi -PathType Leaf)) { throw 'MSI not produced' }
    Get-FileHash -Algorithm SHA256 -LiteralPath $msi | ForEach-Object {
        "$($_.Hash.ToLowerInvariant())  $([IO.Path]::GetFileName($_.Path))" | Set-Content -Encoding ascii -LiteralPath ($msi + '.sha256')
    }
    Get-Item -LiteralPath $msi | Select-Object Name, Length
} finally { Remove-Item -LiteralPath $work -Recurse -Force }
