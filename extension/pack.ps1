# Builds the Chrome Web Store upload: dist\juiced-up-twitch-<version>.zip
# Only the files the extension needs (no dev/ test page, no README, no this script).
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$version = (Get-Content manifest.json -Raw | ConvertFrom-Json).version
$stage = Join-Path $env:TEMP "jut-pack"
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory $stage | Out-Null
Copy-Item manifest.json $stage
foreach ($d in 'src', 'icons', 'fonts') { Copy-Item $d (Join-Path $stage $d) -Recurse }
New-Item -ItemType Directory dist -Force | Out-Null
$zip = "dist\juiced-up-twitch-$version.zip"
if (Test-Path $zip) { Remove-Item $zip }
# Windows' built-in tar writes standard zip paths (Compress-Archive in PowerShell 5 uses backslashes, which the store can reject)
& "$env:SystemRoot\System32\tar.exe" -a -c -f $zip -C $stage manifest.json src icons fonts
if ($LASTEXITCODE) { throw 'zip failed' }
Remove-Item $stage -Recurse -Force
Write-Host "Built $zip"
