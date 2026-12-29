# Opt-in network test. Requires an already linked Windows player. Never run on PRs.
[CmdletBinding()]
param(
    [Parameter(Mandatory)][string]$PlayerFolder,
    [ValidateSet('Pair','Host','Guest')][string]$Mode = 'Pair',
    [ValidateRange(15,240)][int]$TimeoutSeconds = 200
)
$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'common.ps1')
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../Unity')).Path
$version = Get-TankVersion $project
$PlayerFolder = (Resolve-Path -LiteralPath $PlayerFolder).Path
Assert-TankPlayer $PlayerFolder
if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT) { throw 'Relay probe requires Windows.' }
$exe = Join-Path $PlayerFolder 'LetsTank.exe'
$work = Join-Path ([IO.Path]::GetTempPath()) ('LT Relay ' + [guid]::NewGuid().ToString('N'))
$jobs = @{}
$invite = Join-Path $work 'invite.txt'

function Start-TankPeer([string]$Role, [string]$Code) {
    $log = Join-Path $work "$Role.log"
    $flags = "-screen-fullscreen 0 -screen-width 800 -screen-height 480 -force-d3d11 -logFile `"$log`" -ltRelayProbe$Role"
    $info = [Diagnostics.ProcessStartInfo]::new($exe,$flags)
    $info.UseShellExecute = $false
    $info.WorkingDirectory = $PlayerFolder
    if ($Code) { $info.EnvironmentVariables['LT_PROBE_JOIN'] = $Code }
    $jobs[$Role] = [Diagnostics.Process]::Start($info)
}

function Wait-TankPeer([string]$Role) {
    $p = $jobs[$Role]
    $left = [Math]::Max(0, [int](1000 * $TimeoutSeconds - $timer.ElapsedMilliseconds))
    if (!$p.WaitForExit($left)) { throw "$Role timed out waiting for a Relay round trip." }
    Assert-TankRelayResult (Join-Path $work "$Role.log") $Role $version $p.ExitCode
    Write-Host "PASS  Unity Relay $Role / replicated yaw 17 then 26 / $version"
}

try {
    [void][IO.Directory]::CreateDirectory($work)
    $code = ''
    if ($Mode -eq 'Guest') {
        $code = (Read-Host 'Private Relay code from Host').Trim().ToUpperInvariant()
        if ($code -cnotmatch '^[A-Z0-9]{6,12}$') { throw 'Invalid room code.' }
    }
    $timer = [Diagnostics.Stopwatch]::StartNew()
    if ($Mode -ne 'Guest') {
        Start-TankPeer 'Host' ''
        while (!(Test-Path -LiteralPath $invite -PathType Leaf)) {
            if ($jobs.Host.HasExited) { Wait-TankPeer 'Host'; throw 'Host ended before issuing an invitation.' }
            if ($timer.Elapsed.TotalSeconds -ge $TimeoutSeconds) { throw 'No Relay invitation before timeout.' }
            Start-Sleep -Milliseconds 200
        }
        $code = [IO.File]::ReadAllText($invite).Trim()
        Remove-Item -LiteralPath $invite
        if ($code -cnotmatch '^[A-Z0-9]{6,12}$') { throw 'Invalid Relay invitation.' }
        if ($Mode -eq 'Host') { Write-Host "Give the other tester this temporary room code privately: $code" }
    }
    if ($Mode -ne 'Host') { Start-TankPeer 'Guest' $code; Wait-TankPeer 'Guest' }
    if ($Mode -ne 'Guest') { Wait-TankPeer 'Host' }
} finally {
    foreach ($p in $jobs.Values) {
        try {
            if (!$p.HasExited) { $p.Kill(); [void]$p.WaitForExit(5000) }
        } finally { $p.Dispose() }
    }
    if (Test-Path -LiteralPath $work) { Remove-Item -LiteralPath $work -Recurse -Force }
}
