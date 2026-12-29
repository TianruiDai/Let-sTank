[CmdletBinding()]
param(
    [string]$Unity,
    [switch]$BuildWindows,
    [switch]$TestRelay,
    [ValidateRange(1, 240)][int]$TimeoutMinutes = 40
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'windows/common.ps1')
if ($TestRelay -and !$BuildWindows) { throw 'Use -TestRelay with -BuildWindows.' }
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../Unity')).Path
$versionText = [IO.File]::ReadAllText((Join-Path $project 'ProjectSettings/ProjectVersion.txt'))
if ($versionText -notmatch '(?m)^m_EditorVersion: ([0-9a-z.]+)\s*$') { throw 'Missing Unity editor version.' }
$expected = $Matches[1]
if (!$Unity) { $Unity = "C:\Program Files\Unity\Hub\Editor\$expected\Editor\Unity.exe" }
if (!(Test-Path -LiteralPath $Unity -PathType Leaf)) {
    throw "Pass an activated Unity $expected editor with -Unity <path to Unity.exe>."
}
$Unity = (Resolve-Path -LiteralPath $Unity).Path
$run = [guid]::NewGuid().ToString('N')
$reports = Join-Path $project "TestResults/$run"
[void][IO.Directory]::CreateDirectory($reports)

function Invoke-TankEditor([string]$Name, [string[]]$Arguments) {
    $log = Join-Path $reports "$Name.log"
    Write-Host "Running $Name. Full log: $log"
    $flags = @('-batchmode', '-projectPath', $project, '-buildTarget', 'Win64', '-logFile', $log) + $Arguments
    Invoke-TankProcess $Unity $flags ($TimeoutMinutes * 60) $log
}

$setup = @('-quit','-executeMethod','LetsTank.Editor.ProjectSetup.Check')
if ($TestRelay) { $setup += '-ltRequireRelay' }
$import = Join-Path $reports 'Import.log'
try { Invoke-TankEditor 'Import' $setup }
catch {
    if ((Test-Path -LiteralPath $import) -and (Select-String -LiteralPath $import -SimpleMatch 'LT_CLOUD_NOT_LINKED' -Quiet)) {
        throw 'Link a Unity Cloud project in Project Settings > Services before using -TestRelay.'
    }
    throw
}
if (!(Select-String -LiteralPath $import -SimpleMatch "LT_PROJECT_READY $expected" -Quiet)) {
    throw "Expected a completed import using Unity $expected. Check $import"
}
foreach ($suite in @('EditMode','PlayMode')) {
    $xml = Join-Path $reports "$suite.xml"
    # The test runner quits the editor itself. -quit can abort it before any test runs.
    Invoke-TankEditor $suite @('-runTests','-testPlatform',$suite,'-testResults',$xml)
    Assert-TankTestRun $xml
}
if ($BuildWindows) {
    Invoke-TankEditor 'Windows' @('-quit','-executeMethod','LetsTank.Editor.ProjectSetup.BuildWindows','-ltBuildId',$run)
    $log = Join-Path $reports 'Windows.log'
    if (!(Select-String -LiteralPath $log -SimpleMatch "bytes at Builds/Runs/$run/Windows" -Quiet)) {
        throw "Missing Win64 build report. Check $log"
    }
    & (Join-Path $PSScriptRoot 'windows/package-windows.ps1') -PlayerFolder (Join-Path $project "Builds/Runs/$run/Windows") -ReportFolder (Join-Path $reports 'Smoke') -TestRelay:$TestRelay
}
