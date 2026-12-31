$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

Write-Host "[1/2] Packaging portable release files..." -ForegroundColor Cyan
& powershell -ExecutionPolicy Bypass -File (Join-Path $PSScriptRoot "package-portable.ps1")
if ($LASTEXITCODE -ne 0) { throw "Portable packaging failed" }

Write-Host "[2/2] Compiling Inno Setup installer..." -ForegroundColor Cyan
$isccCandidates = @(
  "$env:LOCALAPPDATA\Programs\Inno Setup 6\ISCC.exe",
  "C:\Program Files (x86)\Inno Setup 6\ISCC.exe",
  "C:\Program Files\Inno Setup 6\ISCC.exe"
)
$iscc = $isccCandidates | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $iscc) {
  $cmd = Get-Command "ISCC.exe" -ErrorAction SilentlyContinue
  if ($cmd) { $iscc = $cmd.Source }
}
if (-not $iscc) {
  throw "ISCC.exe (Inno Setup 6) not found. Install JRSoftware.InnoSetup first."
}

New-Item -ItemType Directory -Force -Path (Join-Path $root "dist-installer") | Out-Null
& $iscc (Join-Path $root "installer\yangitu.iss")
if ($LASTEXITCODE -ne 0) { throw "Inno Setup compilation failed" }

$setupExe = Join-Path $root "dist-installer\Yangitu-Setup-1.3.0.exe"
if (-not (Test-Path $setupExe)) { throw "Expected installer not found: $setupExe" }

$info = Get-Item $setupExe
$hash = (Get-FileHash -Path $setupExe -Algorithm SHA256).Hash
Write-Host "Installer ready: $setupExe" -ForegroundColor Green
Write-Host ("Size: {0:N2} MB ({1} bytes)" -f ($info.Length / 1MB), $info.Length) -ForegroundColor Green
Write-Host "SHA256: $hash" -ForegroundColor Green
