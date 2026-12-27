# The published app updating itself: installs the previous published release, waits for its own notice about the newest one,
# presses its own Update now button and checks that the newest version replaced it and opened again.
# Also checks the published files and the website's download buttons. Needs a clean Windows CI runner. Changes nothing online.
param(
    [Parameter(Mandatory)][ValidateSet('x64', 'arm64')][string]$Arch,
    [Parameter(Mandatory)][string]$EvidenceDir,
    [string]$Site = 'https://electricalworkbench.ca'
)
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
Add-Type -AssemblyName UIAutomationClient, UIAutomationTypes
New-Item -ItemType Directory -Force -Path $EvidenceDir | Out-Null
$repo = 'GFH-GhostsFromHell/electrical-workbench'
$installDir = Join-Path $env:ProgramFiles 'GFH Electrical Workbench Windows Preview'
$exe = Join-Path $installDir 'ElectricalWorkbench.WindowsPreview.exe'
$headers = @{ 'User-Agent' = 'ElectricalWorkbenchReleaseCheck' }; if ($env:GH_TOKEN) { $headers.Authorization = "Bearer $env:GH_TOKEN" }
function Api($path) { Invoke-RestMethod "https://api.github.com/repos/$repo/$path" -Headers $headers }
function Say($text) { Write-Host $text; Add-Content -Path (Join-Path $EvidenceDir "published-update-$Arch.txt") -Value $text }
function Installed { if (Test-Path -LiteralPath $exe) { $v = [Diagnostics.FileVersionInfo]::GetVersionInfo((Join-Path $installDir 'ElectricalWorkbench.WindowsPreview.dll')); "$($v.FileMajorPart).$($v.FileMinorPart).$($v.FileBuildPart)" } }
function Msi($verb, $file) { $p = Start-Process msiexec.exe -ArgumentList @($verb, "`"$file`"", '/qn', '/norestart') -PassThru -Wait; if ($p.ExitCode -ne 0) { throw "msiexec $verb returned $($p.ExitCode)" } }
# The published installer, checked against GitHub's own digest and the published SHA256SUMS.txt.
function Fetch($release, $version) {
    $name = "ElectricalWorkbench-$version-$Arch.msi"; $asset = $release.assets | Where-Object name -eq $name
    if (!$asset -or $asset.state -ne 'uploaded') { throw "$name is not published" }
    $file = Join-Path $env:RUNNER_TEMP $name; Invoke-WebRequest $asset.browser_download_url -OutFile $file -UseBasicParsing
    $hash = (Get-FileHash $file -Algorithm SHA256).Hash.ToLowerInvariant()
    if ((Get-Item $file).Length -ne $asset.size -or "sha256:$hash" -ne $asset.digest) { throw "$name does not match its published size and digest" }
    $sums = Join-Path $env:RUNNER_TEMP "sums-$version.txt"; Invoke-WebRequest ($release.assets | Where-Object name -eq 'SHA256SUMS.txt').browser_download_url -OutFile $sums -UseBasicParsing
    if (!(Select-String -Path $sums -Pattern "^$hash\s+\*?$([regex]::Escape($name))$")) { throw "$name does not match SHA256SUMS.txt" }
    Say "$name matches its published digest and SHA256SUMS.txt ($hash)"; $file
}
function Find($process, $id) {
    $process.Refresh(); if ($process.HasExited -or $process.MainWindowHandle -eq 0) { return }
    $by = New-Object Windows.Automation.PropertyCondition([Windows.Automation.AutomationElement]::AutomationIdProperty, $id)
    try { [Windows.Automation.AutomationElement]::FromHandle($process.MainWindowHandle).FindFirst([Windows.Automation.TreeScope]::Descendants, $by) } catch { }
}
if (Installed) { throw 'Expected a clean runner' }

$versions = @(Api "git/matching-refs/tags/windows-v" | ForEach-Object { $_ } | Where-Object { $_.ref -match '^refs/tags/windows-v(\d+\.\d+\.\d+)$' } | ForEach-Object { [version]($_.ref -replace '^refs/tags/windows-v', '') } | Sort-Object -Descending)
$published = @(); foreach ($v in $versions) { if ($published.Count -eq 2) { break }; try { $r = Api "releases/tags/windows-v$v" } catch { continue }; if (!$r.draft) { $published += [pscustomobject]@{ Version = "$v"; Release = $r } } }
if ($published.Count -lt 2) { throw 'Two published releases are needed' }
$new = $published[0]; $old = $published[1]; Say "Newest published release: $($new.Version). Updating from $($old.Version) on $Arch."
$newMsi = Fetch $new.Release $new.Version; $oldMsi = Fetch $old.Release $old.Version

# The website's button must lead to that same newest installer.
$query = if ($Arch -eq 'arm64') { '?arch=arm64' } else { '' }
$target = (& curl.exe -sS -o NUL -w '%{redirect_url}' --retry 5 --retry-all-errors --max-time 90 "$Site/api/public/releases/windows/download$query")
function Link($version) { "https://github.com/$repo/releases/download/windows-v$version/ElectricalWorkbench-$version-$Arch.msi" }
# The website remembers the newest release for 30 minutes, so just after publishing it may still give the previous one.
$age = [DateTime]::UtcNow - ([DateTimeOffset]$new.Release.published_at).UtcDateTime
if ($target -eq (Link $new.Version)) { Say "The website's $Arch button leads to $target" }
elseif ($target -eq (Link $old.Version) -and $age.TotalMinutes -lt 40) { Say "The website's $Arch button still leads to $($old.Version). $($new.Version) was published $([int]$age.TotalMinutes) minutes ago." }
else { throw "The website's $Arch button leads to '$target', not $(Link $new.Version)" }

Msi '/i' $oldMsi; if ((Installed) -ne $old.Version) { throw "Installed $(Installed), expected $($old.Version)" }
$running = $null; $ready = $false; $text = ''
# The app asks GitHub without an account, and shared runner addresses are sometimes refused. A restart asks again.
for ($try = 1; $try -le 5 -and !$ready; $try++) {
    $running = Start-Process -FilePath $exe -PassThru
    for ($i = 0; $i -lt 90 -and !$ready; $i++) {
        Start-Sleep -Seconds 2; if ($running.HasExited) { throw 'The installed app closed by itself' }
        $banner = Find $running 'UpdateBannerText'; if ($banner -and $banner.Current.Name -and $banner.Current.Name -ne $text) { $text = $banner.Current.Name; Say "App says: $text" }
        $ready = $text -like "Version $($new.Version) is ready*"
    }
    if (!$ready) { Say "No update notice on try $try."; $running | Stop-Process -Force; Start-Sleep -Seconds 60 }
}
if (!$ready) { throw 'The installed app never offered the newest release' }
$button = Find $running 'UpdateNowButton'; if (!$button) { throw 'Update now was not found' }
$button.GetCurrentPattern([Windows.Automation.InvokePattern]::Pattern).Invoke(); Say 'Pressed Update now.'
$again = $null
for ($i = 0; $i -lt 150 -and !$again; $i++) { Start-Sleep -Seconds 2; $again = Get-Process ElectricalWorkbench.WindowsPreview -ErrorAction SilentlyContinue | Where-Object Id -ne $running.Id | Select-Object -First 1 }
if (!$running.HasExited) { throw 'The old app was left open' }
if (!$again) { throw "The app did not open again (installed: $(Installed))" }
if ((Installed) -ne $new.Version) { throw "Installed $(Installed), expected $($new.Version)" }
$after = ''; for ($i = 0; $i -lt 30 -and !$after; $i++) { Start-Sleep -Seconds 1; $banner = Find $again 'UpdateBannerText'; if ($banner) { $after = $banner.Current.Name } }
Say "App says: $after"; if ($after -ne "Updated to version $($new.Version).") { throw 'The updated app did not confirm its version' }
$again.Refresh(); if ($again.HasExited) { throw 'The updated app closed by itself' }
Say "PASS: the published $($old.Version) updated itself to $($new.Version) on $Arch and opened again."
$again | Stop-Process -Force; Start-Sleep -Seconds 2
Msi '/x' $newMsi; if (Installed) { throw 'Uninstall after the update failed' }
