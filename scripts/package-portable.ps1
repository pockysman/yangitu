$ErrorActionPreference = "Stop"

$root = Split-Path -Parent $PSScriptRoot
Set-Location $root

$env:PATH = "$env:USERPROFILE\.cargo\bin;C:\mingw64\bin;$env:PATH"
$env:CARGO_TARGET_DIR = "C:\yangitu-target"

Write-Host "[1/4] Building Yangitu frontend (Vite)..." -ForegroundColor Cyan
& npm.cmd run build
if ($LASTEXITCODE -ne 0) { throw "Frontend build failed" }

Write-Host "[2/4] Building Yangitu Rust release binary..." -ForegroundColor Cyan
& cargo build --release --manifest-path "src-tauri/Cargo.toml"
if ($LASTEXITCODE -ne 0) { throw "Cargo release build failed" }

Write-Host "[3/4] Locating WebView2Loader.dll..." -ForegroundColor Cyan
$wv2 = $null
$searchRoots = @(
  "$env:CARGO_TARGET_DIR\release\build",
  "$env:USERPROFILE\.cargo\registry\src"
)
foreach ($sr in $searchRoots) {
  if (Test-Path $sr) {
    $found = Get-ChildItem -Path $sr -Filter "WebView2Loader.dll" -Recurse -ErrorAction SilentlyContinue |
      Where-Object { $_.FullName -match "x64" } |
      Select-Object -First 1
    if ($found) {
      $wv2 = $found.FullName
      break
    }
  }
}

$distApp = Join-Path $root "dist-app"
New-Item -ItemType Directory -Force -Path $distApp | Out-Null

$exeSrc = Join-Path $env:CARGO_TARGET_DIR "release\yangitu.exe"
Copy-Item -Path $exeSrc -Destination (Join-Path $distApp "yangitu.exe") -Force
Copy-Item -Path (Join-Path $root "Restore-Windows-Taskbar.bat") -Destination (Join-Path $distApp "Restore-Windows-Taskbar.bat") -Force

if ($wv2) {
  Write-Host "Found WebView2Loader.dll at $wv2" -ForegroundColor Green
  Copy-Item -Path $wv2 -Destination (Join-Path $distApp "WebView2Loader.dll") -Force
  Copy-Item -Path $wv2 -Destination (Join-Path $env:CARGO_TARGET_DIR "release\WebView2Loader.dll") -Force
  $debugDir = Join-Path $env:CARGO_TARGET_DIR "debug"
  if (Test-Path $debugDir) {
    Copy-Item -Path $wv2 -Destination (Join-Path $debugDir "WebView2Loader.dll") -Force
  }
} else {
  Write-Warning "WebView2Loader.dll not found automatically; verify dist-app manually."
}

Write-Host "[4/4] Packaged portable app at $distApp" -ForegroundColor Green
Get-ChildItem $distApp | Select-Object Name, Length
