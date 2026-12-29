[CmdletBinding()]
param(
    [string]$Unity = "C:\Program Files\Unity\Hub\Editor\6000.3.10f1\Editor\Unity.exe",
    [switch]$BuildWindows
)
$ErrorActionPreference = 'Stop'
$Project = (Resolve-Path (Join-Path $PSScriptRoot '..\Unity')).Path
if (-not (Test-Path -LiteralPath $Unity -PathType Leaf)) { throw "Pass the path to Unity.exe with -Unity." }
$Reports = Join-Path $Project 'TestResults'
New-Item -ItemType Directory -Path $Reports -Force | Out-Null
function Invoke-TankEditor([string]$Name, [string[]]$Arguments) {
    $Log = Join-Path $Reports "$Name.log"
    $Flags = @('-batchmode', '-projectPath', ('"'+$Project+'"'), '-logFile', ('"'+$Log+'"')) + $Arguments
    $Process = Start-Process -FilePath $Unity -ArgumentList $Flags -PassThru -Wait
    if ($Process.ExitCode -ne 0) { throw "$Name failed. Read $Log" }
}
Invoke-TankEditor 'Import' @('-quit','-executeMethod','LetsTank.Editor.ProjectSetup.Check')
foreach ($Suite in @('EditMode','PlayMode')) {
    $Path = Join-Path $Reports "$Suite.xml"
    if (Test-Path $Path) { Remove-Item -LiteralPath $Path }
    Invoke-TankEditor $Suite @('-runTests','-testPlatform',$Suite,'-testResults',('"'+$Path+'"'))
    [xml]$Results = Get-Content -Raw -LiteralPath $Path
    if ([int]$Results.'test-run'.passed -lt 1 -or [int]$Results.'test-run'.failed -gt 0) { throw "Check $Path" }
    Write-Host "$Suite passed" $Results.'test-run'.passed
}
if ($BuildWindows) { Invoke-TankEditor 'Windows' @('-quit','-executeMethod','LetsTank.Editor.ProjectSetup.BuildWindows') }
