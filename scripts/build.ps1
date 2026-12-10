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
New-Item -ItemType Directory -Path $stageFull | Out-Null

$files = @(
  'index.html',
  'review-engine.js',
  'sw.js',
  'manifest.webmanifest',
  'icon.svg',
  'netlify.toml',
  '.nojekyll',
  'README.md',
  'THIRD-PARTY-LICENSES.md'
)
foreach ($file in $files) {
  $source = Join-Path $root $file
  if (-not (Test-Path -LiteralPath $source -PathType Leaf)) { throw "Missing deployment file: $file" }
  Copy-Item -LiteralPath $source -Destination (Join-Path $stageFull $file)
}

foreach ($directory in @('img', 'vendor', 'assets')) {
  $source = Join-Path $root $directory
  if (-not (Test-Path -LiteralPath $source -PathType Container)) { throw "Missing deployment directory: $directory" }
  Copy-Item -LiteralPath $source -Destination (Join-Path $stageFull $directory) -Recurse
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
