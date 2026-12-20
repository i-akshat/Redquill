$ErrorActionPreference = 'Stop'
$root = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$release = Join-Path $root 'release'
$stage = Join-Path $release ('site-' + [guid]::NewGuid().ToString('N'))
$archive = Join-Path $release 'redquill-static.zip'
$legacyArchive = Join-Path $release 'marginalia-static.zip'

New-Item -ItemType Directory -Force -Path $release | Out-Null
$stageFull = [IO.Path]::GetFullPath($stage)
$releaseFull = [IO.Path]::GetFullPath($release)
if (-not $stageFull.StartsWith($releaseFull + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) {
  throw 'Build staging path escaped the release directory.'
}

# Build the Vite application into dist/, then stage its contents for the ZIP.
Push-Location $root
try {
  & npm.cmd run build
  if ($LASTEXITCODE -ne 0) { throw 'Vite build failed.' }
} finally {
  Pop-Location
}

$dist = Join-Path $root 'dist'
if (-not (Test-Path -LiteralPath $dist -PathType Container)) { throw 'Missing build output: dist' }
New-Item -ItemType Directory -Path $stageFull | Out-Null
Copy-Item -Path (Join-Path $dist '*') -Destination $stageFull -Recurse
foreach ($file in @('README.md', 'THIRD-PARTY-LICENSES.md', '.nojekyll')) {
  $source = Join-Path $root $file
  if (Test-Path -LiteralPath $source -PathType Leaf) {
    Copy-Item -LiteralPath $source -Destination (Join-Path $stageFull $file)
  }
}

if (Test-Path -LiteralPath $archive) { Remove-Item -LiteralPath $archive -Force }
Compress-Archive -Path (Join-Path $stageFull '*') -DestinationPath $archive -CompressionLevel Optimal
Get-Item -LiteralPath $archive | Select-Object FullName, Length
if (Test-Path -LiteralPath $legacyArchive) { Remove-Item -LiteralPath $legacyArchive -Force }
try {
  Remove-Item -LiteralPath $stageFull -Recurse -Force -ErrorAction Stop
} catch {
  Write-Warning "Build succeeded; temporary staging folder could not be removed: $stageFull"
}
