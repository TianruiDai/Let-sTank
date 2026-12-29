# Use only with a trusted Unity build. The mandatory smoke check launches its EXE.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$PlayerFolder,
    [switch]$TestRelay,
    [string]$ReportFolder,
    [string]$Destination,
    [ValidateRange(10,900)][int]$TimeoutSeconds = 120
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../Unity')).Path
$version = Get-TankVersion $project
$run = [guid]::NewGuid().ToString('N')
$PlayerFolder = (Resolve-Path -LiteralPath $PlayerFolder).Path
Assert-TankPlayer $PlayerFolder
if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { throw 'Native smoke requires Windows.' }
if (!$ReportFolder) { $ReportFolder = Join-Path $project "TestResults/$run/Smoke" }
if (!$Destination) { $Destination = Join-Path $project 'Builds/Artifacts' }
if (Test-Path -LiteralPath $ReportFolder) { throw 'Use a fresh report folder for this run.' }
$ReportFolder = [IO.Directory]::CreateDirectory($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($ReportFolder)).FullName
$work = Join-Path ([IO.Path]::GetTempPath()) "LT Smoke $run"
$archive = "LetsTank-v$version-win-x64.zip"
$zip = Join-Path $work $archive
$stage = Join-Path $work 'stage'
$unpacked = Join-Path $work 'play test'
Add-Type -AssemblyName System.IO.Compression.FileSystem
try {
    Copy-TankPlayer $PlayerFolder $stage -Top
    [IO.Compression.ZipFile]::CreateFromDirectory($stage, $zip)
    # Launch the exact payload a player will unzip, outside of Unity and its caches.
    [IO.Compression.ZipFile]::ExtractToDirectory($zip, $unpacked)
    Assert-TankPlayer $unpacked
    $log = Join-Path $ReportFolder 'Player.log'
    $flags = @('-screen-fullscreen','0','-screen-width','1024','-screen-height','576',
        '-force-d3d11','-logFile',$log,'-ltWindowsSmoke')
    Write-Host "Testing Win64 player with graphics enabled. Full log: $log"
    Invoke-TankProcess (Join-Path $unpacked 'LetsTank.exe') $flags $TimeoutSeconds $log
    Assert-TankSmoke $ReportFolder $version
    if ($TestRelay) {
        & (Join-Path $PSScriptRoot 'test-relay.ps1') -PlayerFolder $unpacked
    }

    # Publish locally only after the extracted player has passed all requested checks.
    $hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
    $Destination = [IO.Directory]::CreateDirectory($ExecutionContext.SessionState.Path.GetUnresolvedProviderPathFromPSPath($Destination)).FullName
    $release = Join-Path $Destination $archive
    [IO.File]::Copy($zip, $release, $true)
    if ((Get-FileHash -LiteralPath $release -Algorithm SHA256).Hash -ne $hash) { throw 'ZIP verification failed.' }
    [IO.File]::WriteAllText("$release.sha256", "$hash  $archive`n", [Text.Encoding]::ASCII)
    Write-Host "Verified Win64 ZIP: $release"
    Write-Host "SHA256: $hash"
} finally {
    if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force }
}
