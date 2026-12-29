# Shared by verify-unity, package-windows and the no-editor checks. PS 5.1+.
function Get-TankVersion([string]$Project) {
    $settings = [IO.File]::ReadAllText((Join-Path $Project 'ProjectSettings/ProjectSettings.asset'))
    if ($settings -notmatch '(?m)^\s*bundleVersion:\s*([0-9][A-Za-z0-9.-]*)\s*$') {
        throw 'Expected a safe bundleVersion in ProjectSettings.asset.'
    }
    return $Matches[1]
}

function Invoke-TankProcess([string]$File, [string[]]$Flags, [int]$Seconds, [string]$Log) {
    # Quote paths explicitly. Use the same wait and exit-code handling on PS 5 and PS 7.
    $argv = foreach ($flag in $Flags) {
        if ($flag.Contains('"')) { throw 'Invalid argument.' }
        '"' + $flag + '"'
    }
    $start = [Diagnostics.ProcessStartInfo]::new($File, ($argv -join ' '))
    $start.WorkingDirectory = Split-Path -Parent $File
    $start.UseShellExecute = $false
    $p = [Diagnostics.Process]::Start($start)
    try {
        if (!$p.WaitForExit(1000 * $Seconds)) {
            $p.Kill()
            [void]$p.WaitForExit(10000)
            throw "Timed out after $Seconds seconds. Check $Log"
        }
        if ($p.ExitCode -ne 0) { throw "Process exited with code $($p.ExitCode). Check $Log" }
        if (!(Test-Path -LiteralPath $Log -PathType Leaf) -or (Get-Item -LiteralPath $Log).Length -eq 0) {
            throw "Missing or empty log $Log"
        }
    } finally { $p.Dispose() }
}

function Assert-TankTestRun([string]$XmlFile) {
    [xml]$xml = [IO.File]::ReadAllText($XmlFile)
    $root = $xml.DocumentElement
    if ($root.Name -ne 'test-run' -or $root.result -ne 'Passed' -or
        [int]$root.passed -lt 1 -or $root.failed -ne '0' -or [int]$root.inconclusive -gt 0) {
        throw "Missing tests or unsuccessful run. Check $XmlFile"
    }
    Write-Host "$($root.passed) tests passed in $XmlFile"
}

function Assert-TankX64([string]$Binary) {
    $reader = [IO.BinaryReader]::new([IO.File]::OpenRead($Binary))
    try {
        if ($reader.BaseStream.Length -lt 64 -or $reader.ReadUInt16() -ne 0x5a4d) {
            throw "Missing DOS header in $Binary"
        }
        $reader.BaseStream.Position = 0x3c
        $offset = $reader.ReadUInt32()
        if ($offset -lt 64 -or $offset + 26 -gt $reader.BaseStream.Length) { throw "Invalid PE offset in $Binary" }
        $reader.BaseStream.Position = $offset
        if ($reader.ReadUInt32() -ne 0x4550 -or $reader.ReadUInt16() -ne 0x8664) {
            throw "Expected AMD64 PE in $Binary"
        }
        $reader.BaseStream.Position = $offset + 24
        if ($reader.ReadUInt16() -ne 0x20b) { throw "Expected PE32+ in $Binary" }
    } finally { $reader.Dispose() }
}

function Assert-TankPlayer([string]$Folder) {
    foreach ($name in @('LetsTank.exe', 'UnityPlayer.dll', 'MonoBleedingEdge/EmbedRuntime/mono-2.0-bdwgc.dll',
            'LetsTank_Data/globalgamemanagers', 'LetsTank_Data/level0', 'LetsTank_Data/resources.assets',
            'LetsTank_Data/Managed/LetsTank.Runtime.dll')) {
        $file = Join-Path $Folder $name
        if (!(Test-Path -LiteralPath $file -PathType Leaf) -or (Get-Item -LiteralPath $file).Length -eq 0) {
            throw "Incomplete Mono player. Missing or empty $name"
        }
    }
    foreach ($name in @('LetsTank.exe', 'UnityPlayer.dll', 'MonoBleedingEdge/EmbedRuntime/mono-2.0-bdwgc.dll')) {
        Assert-TankX64 (Join-Path $Folder $name)
    }
}

function Copy-TankPlayer([string]$From, [string]$To, [switch]$Top) {
    [void][IO.Directory]::CreateDirectory($To)
    foreach ($item in (Get-ChildItem -LiteralPath $From -Force)) {
        if ($Top -and $item.Name -notin @('LetsTank.exe','UnityPlayer.dll','UnityCrashHandler64.exe',
                'LetsTank_Data','MonoBleedingEdge','D3D12','WinPixEventRuntime.dll')) { continue }
        if ($item.Name -match '(?i)(DoNotShip|DontShipItWithYourGame|\.(pdb|mdb|log|key|pem|pfx|ulf|env)$)') { continue }
        if ($item.Attributes -band [IO.FileAttributes]::ReparsePoint) { throw "Linked build entry: $($item.Name)" }
        $target = Join-Path $To $item.Name
        if ($item.PSIsContainer) { Copy-TankPlayer $item.FullName $target }
        else { [IO.File]::Copy($item.FullName, $target) }
    }
}

function Assert-TankSmoke([string]$Folder, [string]$Version) {
    $log = [IO.File]::ReadAllText((Join-Path $Folder 'Player.log'))
    if ($log -match 'LT_SMOKE_FAILED' -or $log -notmatch ('(?m)^LT_SMOKE_PASSED ' + [regex]::Escape($Version) + '\s*$')) {
        throw "Missing success marker or version mismatch. Check $Folder"
    }
    foreach ($frame in @('Hangar','Cabin','Range')) {
        $image = Join-Path $Folder "$frame.png"
        if ($log -notmatch "LT_FRAME $frame colors=" -or !(Test-Path -LiteralPath $image -PathType Leaf) -or
            (Get-Item -LiteralPath $image).Length -lt 128) { throw "Missing frame evidence: $image" }
    }
}

function Assert-TankRelayResult([string]$Log, [string]$Role, [string]$Version, [int]$ExitCode) {
    if (!(Test-Path -LiteralPath $Log -PathType Leaf)) { throw "No Relay log for $Role." }
    $text = [IO.File]::ReadAllText($Log)
    if ($text -cmatch 'LT_RELAY_FAILED ([A-Z_]+)') { throw "Relay $Role failed: $($Matches[1])" }
    $marker = [regex]::Escape("LT_RELAY_PASSED $Role $Version")
    if ($ExitCode -ne 0 -or $text -cnotmatch "(?m)^$marker\s*$") {
        throw "Incomplete Relay handshake for $Role (exit $ExitCode). Check Cloud linkage and player version."
    }
}
