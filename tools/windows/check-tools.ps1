# No editor, activation or display needed. No player or UGS services are started.
[CmdletBinding()]
param()
$ErrorActionPreference = 'Stop'
$verify = Join-Path $PSScriptRoot '../verify-unity.ps1'
$package = Join-Path $PSScriptRoot 'package-windows.ps1'
$paths = @($verify) + @(Get-ChildItem -LiteralPath $PSScriptRoot -Filter '*.ps1' -File | ForEach-Object { $_.FullName })
foreach ($file in $paths) {
    $tokens = $parseErrors = $null
    [void][Management.Automation.Language.Parser]::ParseFile($file, [ref]$tokens, [ref]$parseErrors)
    if ($parseErrors.Count) { throw "$file parse errors: $parseErrors" }
}
. (Join-Path $PSScriptRoot 'common.ps1')
$project = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../../Unity')).Path
$version = Get-TankVersion $project
function Expect-Rejection([string]$Reason, [scriptblock]$Operation) {
    try { & $Operation }
    catch {
        if ($_.Exception.Message -notlike "*$Reason*") { throw }
        Write-Host "Rejected as expected: $Reason"
        return
    }
    throw "Unexpected success: $Reason"
}
$temp = Join-Path ([IO.Path]::GetTempPath()) ('Lets Tank checks ' + [guid]::NewGuid().ToString('N'))
try {
    [void][IO.Directory]::CreateDirectory($temp)
    $output = Join-Path $temp 'never publish'
    $exe = Join-Path $temp 'LetsTank.exe'
    Expect-Rejection 'activated Unity' { & $verify -Unity $exe -BuildWindows }
    Expect-Rejection 'Missing or empty LetsTank.exe' { & $package -PlayerFolder $temp -Destination $output }
    [IO.File]::WriteAllText($exe, 'invalid')
    Expect-Rejection 'Missing or empty UnityPlayer.dll' { & $package -PlayerFolder $temp -Destination $output }
    Expect-Rejection 'Missing DOS header' { Assert-TankX64 $exe }
    if (Test-Path -LiteralPath $output) { throw 'A failed input produced an artifact.' }

    $pe = [byte[]]::new(96)
    $pe[0] = 0x4d; $pe[1] = 0x5a; $pe[60] = 64
    $pe[64] = 0x50; $pe[65] = 0x45; $pe[68] = 0x4c; $pe[69] = 0x01
    $header = Join-Path $temp 'header.bin'
    [IO.File]::WriteAllBytes($header,$pe)
    Expect-Rejection 'Expected AMD64' { Assert-TankX64 $header }
    if ([Environment]::OSVersion.Platform -eq [PlatformID]::Win32NT -and [Environment]::Is64BitProcess) {
        Assert-TankX64 (Join-Path $env:WINDIR 'System32/cmd.exe')
    }
    $from = Join-Path $temp 'input'
    $to = Join-Path $temp 'stage'
    $data = Join-Path $from 'LetsTank_Data'
    [void][IO.Directory]::CreateDirectory($data)
    foreach ($name in @('resources.assets','scratch.log','symbols.pdb','local.key','test.ulf')) {
        [IO.File]::WriteAllText((Join-Path $data $name),'fixture')
    }
    [IO.File]::WriteAllText((Join-Path $from 'internal.txt'),'fixture')
    Copy-TankPlayer $from $to -Top
    if (!(Test-Path -LiteralPath (Join-Path $to 'LetsTank_Data/resources.assets')) -or
        @(Get-ChildItem -LiteralPath $to -Recurse -File).Count -ne 1) { throw 'Incorrect shipping filter.' }

    $xml = Join-Path $temp 'Test Results.xml'
    [IO.File]::WriteAllText($xml,'<test-run result="Passed" passed="1" failed="0" />')
    Assert-TankTestRun $xml
    foreach ($test in @('<test-run result="Passed" passed="0" failed="0" />',
            '<test-run result="Failed" passed="1" failed="1" />',
            '<test-run result="Inconclusive" passed="1" failed="0" />')) {
        [IO.File]::WriteAllText($xml,$test)
        Expect-Rejection 'unsuccessful run' { Assert-TankTestRun $xml }
    }
    $shell = [Diagnostics.Process]::GetCurrentProcess().MainModule.FileName
    $log = Join-Path $temp 'Player.log'
    $escaped = $log.Replace("'", "''")
    $flags = @('-NoProfile','-NonInteractive','-Command',"[IO.File]::WriteAllText('$escaped','ok')")
    Invoke-TankProcess $shell $flags 30 $log
    Expect-Rejection 'exited with code 17' {
        Invoke-TankProcess $shell @('-NoProfile','-NonInteractive','-Command','exit 17') 30 $log
    }
    [IO.File]::WriteAllText($log, 'LT_SMOKE_PASSED 0.0.0-invalid')
    Expect-Rejection 'version mismatch' { Assert-TankSmoke $temp $version }
    [IO.File]::WriteAllText($log, "LT_SMOKE_PASSED $version")
    Expect-Rejection 'Missing frame evidence' { Assert-TankSmoke $temp $version }
    Expect-Rejection 'with -BuildWindows' { & $verify -TestRelay }
    [IO.File]::WriteAllText($log, "LT_RELAY_PASSED Guest $version")
    Assert-TankRelayResult $log 'Guest' $version 0
    Expect-Rejection 'Incomplete Relay handshake' { Assert-TankRelayResult $log 'Host' $version 0 }
    Expect-Rejection 'Incomplete Relay handshake' { Assert-TankRelayResult $log 'Guest' $version 41 }
    Expect-Rejection 'Incomplete Relay handshake' { Assert-TankRelayResult $log 'Guest' '0.0.0' 0 }
    [IO.File]::AppendAllText($log, "`nLT_RELAY_FAILED CLOUD_NOT_LINKED")
    Expect-Rejection 'CLOUD_NOT_LINKED' { Assert-TankRelayResult $log 'Guest' $version 0 }
    Write-Host "Windows tool checks passed for $version. No Unity player was built or run."
} finally {
    if (Test-Path -LiteralPath $temp) { Remove-Item -LiteralPath $temp -Recurse -Force }
}
