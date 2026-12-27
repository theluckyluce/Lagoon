#Requires -Version 7.2
[CmdletBinding()]
param([string]$OutputDirectory, [string]$NodeLicense)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
if (!$IsWindows -or (node -p "process.arch") -ne 'x64' -or [int](node -p "process.versions.node.split('.')[0]") -lt 24) {
    throw 'Build on Windows with the official Node.js x64 runtime, version 24 or later.'
}
$runtime = (Get-Command node.exe).Source
$signature = Get-AuthenticodeSignature -LiteralPath $runtime
if ($signature.Status -ne 'Valid' -or $signature.SignerCertificate.Subject -notmatch 'OpenJS Foundation') {
    throw 'Expected a signed OpenJS Foundation Windows runtime.'
}
$nodeVersion = node -p process.version
$version = (Get-Content -Raw -LiteralPath "$root\app\package.json" | ConvertFrom-Json).version
if (!$OutputDirectory) { $OutputDirectory = Join-Path $root 'portable-dist' }
$out = [IO.Path]::GetFullPath($OutputDirectory)
$zip = Join-Path $out "Lagoon-Portable-$version-win-x64.zip"
if ((Test-Path -LiteralPath $zip) -or (Test-Path -LiteralPath "$zip.sha256")) {
    throw 'Choose a new output directory. Existing packages will not be overwritten.'
}
$temp = Join-Path $root ('.baseline\portable-' + [guid]::NewGuid().ToString('N').Substring(0,10))
$source = "$temp\app"
$package = "$temp\Lagoon Portable"
$system = "$package\System"
New-Item -ItemType Directory -Path $temp | Out-Null
Write-Host "Clean staging folder $temp"
foreach ($folder in $system,"$package\Data","$package\Backups","$system\Notices") {
    New-Item -ItemType Directory -Path $folder | Out-Null
}

# Rebuild from tracked application inputs. Never stage an existing installation or data directory.
$files = git -C $root ls-files -- app/package.json app/scripts/check-build.cjs app/backend/src app/backend/package.json app/backend/package-lock.json app/backend/tsconfig.json app/frontend
if ($LASTEXITCODE -or !$files) { throw 'Build from a Git checkout.' }
foreach ($file in $files) {
    if ($file -match '/(data|dist|node_modules|\.env[^/]*)/' -or $file -match '/\.env') { throw 'Unexpected build input.' }
    $target = Join-Path $temp $file
    [IO.Directory]::CreateDirectory((Split-Path -Parent $target)) | Out-Null
    Copy-Item -LiteralPath (Join-Path $root $file) -Destination $target
}
foreach ($project in 'frontend','backend') {
    npm.cmd ci --prefix "$source\$project" --include=dev --ignore-scripts --no-audit --no-fund --prefer-offline
    if ($LASTEXITCODE) { throw "Dependency install failed for $project" }
}
npm.cmd run build --prefix $source
if ($LASTEXITCODE) { throw 'Production build failed' }
foreach ($name in 'package.json','package-lock.json','dist','public') {
    Copy-Item -LiteralPath "$source\backend\$name" -Destination $system -Recurse
}
npm.cmd ci --prefix $system --omit=dev --ignore-scripts --no-audit --no-fund --prefer-offline --no-bin-links
if ($LASTEXITCODE) { throw 'Production dependency install failed' }
Copy-Item -LiteralPath $runtime -Destination "$system\node.exe"
Copy-Item -LiteralPath "$root\app\LICENSE" -Destination "$system\Notices\Lagoon-MIT.txt"
$notice = "$system\Notices\Node-$nodeVersion.txt"
if ($NodeLicense) {
    Copy-Item -LiteralPath $NodeLicense -Destination $notice
} else {
    Invoke-WebRequest "https://raw.githubusercontent.com/nodejs/node/$nodeVersion/LICENSE" -OutFile $notice
}
if ((Get-Content -LiteralPath $notice -First 1) -notmatch 'Node.js is licensed') { throw 'Invalid Node license' }
# Frontend dependencies are bundled by Vite. Server modules retain their original licenses.
$packages = (Get-Content -Raw "$source\frontend\package-lock.json" | ConvertFrom-Json -AsHashtable).packages
foreach ($key in $packages.Keys) {
    if (!$key -or $packages[$key].dev) { continue }
    $dir = "$source\frontend\$key"
    if (!(Test-Path -LiteralPath $dir)) { continue }
    $name = $key -replace 'node_modules/','' -replace '/','-'
    foreach ($license in (Get-ChildItem -LiteralPath $dir -File | Where-Object Name -Match '^(LICEN[CS]E|NOTICE|COPYING)(\.|$)')) {
        Copy-Item -LiteralPath $license.FullName -Destination "$system\Notices\$name-$($license.Name).txt"
    }
}
Copy-Item -LiteralPath "$root\portable\portable.cjs","$root\tools\archive.cjs" -Destination $system
Copy-Item -LiteralPath "$root\portable\Read Me.html","$root\portable\Recovery.txt" -Destination $package
$launchers = @{'Start Lagoon'='play'; 'Start Practice'='practice'; 'Backup Games'='backup'}
foreach ($name in $launchers.Keys) {
    $lines = @(
        '@echo off', 'setlocal DisableDelayedExpansion', 'cd /d "%~dp0" || exit /b 1',
        'set "NODE_OPTIONS="', 'set "NODE_PATH="',
        ('".\System\node.exe" ".\System\portable.cjs" ' + $launchers[$name]),
        'set "result=%errorlevel%"', 'if not defined LAGOON_NO_PAUSE pause', 'exit /b %result%'
    )
    Set-Content -LiteralPath "$package\$name.bat" -Value $lines -Encoding ascii
}
if (Get-ChildItem -LiteralPath $package -Recurse -Force -Attributes ReparsePoint) { throw 'Unexpected package link' }
[IO.Directory]::CreateDirectory($out) | Out-Null
[IO.Compression.ZipFile]::CreateFromDirectory($package,$zip,[IO.Compression.CompressionLevel]::Optimal,$true)
$hash = (Get-FileHash -LiteralPath $zip -Algorithm SHA256).Hash.ToLowerInvariant()
Set-Content -LiteralPath "$zip.sha256" -Encoding ascii -Value "$hash  $(Split-Path -Leaf $zip)"
Write-Host "Created $zip with Node $nodeVersion"
