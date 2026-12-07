# Validate data\src\*.json question files and merge them into data\questions.js
# Usage (PowerShell):  .\build-data.ps1
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$src = Join-Path $here 'data\src'
$out = Join-Path $here 'data\questions.js'
$utf8 = New-Object System.Text.UTF8Encoding($false)

$parts = @(); $all = @()
foreach ($f in Get-ChildItem $src -Filter *.json | Sort-Object Name) {
    $raw = [System.IO.File]::ReadAllText($f.FullName, $utf8).Trim()
    $q = $raw | ConvertFrom-Json
    foreach ($x in $q) {
        if ($x.choices.Count -ne 4 -or $x.answer -lt 1 -or $x.answer -gt 4 -or -not $x.question -or -not $x.explanation) {
            throw "Invalid item: $($f.Name) / $($x.id)"
        }
    }
    $all += $q
    $parts += "/* $($f.Name) */`n" + $raw
    Write-Output ("{0,-10} {1,3} items" -f $f.Name, @($q).Count)
}
$dup = $all | Group-Object id | Where-Object Count -gt 1
if ($dup) { throw "Duplicate id: $($dup.Name -join ', ')" }

$js = "/* AUTO-GENERATED: edit data/src/*.json then run build-data.ps1 */`n" +
      "window.QUESTION_BANK = [].concat(`n" + ($parts -join ",`n") + "`n);`n"
[System.IO.File]::WriteAllText($out, $js, $utf8)
Write-Output "Total $($all.Count) items -> $out"
