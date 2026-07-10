param(
  [switch]$SkipTauriBuild
)

$ErrorActionPreference = "Stop"

$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$srcTauri = Join-Path $root "src-tauri"
$installerDir = Join-Path $root "installer"
$distDir = Join-Path $root "dist-installer"

Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  幕微 安装器构建" -ForegroundColor Cyan
Write-Host "========================================" -ForegroundColor Cyan
Write-Host ""

# ── Step 1: Build frontend ──
Write-Host "[1/5] 构建前端..." -ForegroundColor Yellow
Push-Location $root
try {
  npm run build
  if ($LASTEXITCODE -ne 0) { throw "前端构建失败" }
} finally { Pop-Location }
Write-Host "      前端构建完成" -ForegroundColor Green

# ── Step 2: Build lumi-installer.exe (first pass, no NSIS bundle) ──
Write-Host "[2/5] 构建安装器外壳 (第一遍)..." -ForegroundColor Yellow
Push-Location $installerDir
try {
  cargo build --release
  if ($LASTEXITCODE -ne 0) { throw "安装器构建失败" }
} finally { Pop-Location }

$firstPassExe = Join-Path $installerDir "target\release\lumi-installer.exe"
if (-not (Test-Path -LiteralPath $firstPassExe)) {
  throw "第一遍产物未找到: $firstPassExe"
}

# Copy to src-tauri for NSIS packaging
Copy-Item -LiteralPath $firstPassExe -Destination (Join-Path $srcTauri "lumi-installer.exe") -Force
Write-Host "      安装器外壳构建完成" -ForegroundColor Green

# ── Step 3: Tauri build (generates NSIS installer) ──
$nsisExe = Join-Path $srcTauri "target\release\bundle\nsis\幕微_0.1.0-beta.6_x64-setup.exe"

if (-not $SkipTauriBuild) {
  Write-Host "[3/5] 构建主程序 + NSIS 安装包..." -ForegroundColor Yellow
  Push-Location $root
  try {
    npm run tauri build
    if ($LASTEXITCODE -ne 0) { throw "Tauri 构建失败" }
  } finally { Pop-Location }

  if (-not (Test-Path -LiteralPath $nsisExe)) {
    # Try to find it with a different name pattern
    $bundleDir = Join-Path $srcTauri "target\release\bundle\nsis"
    $found = Get-ChildItem -LiteralPath $bundleDir -Filter "*_x64-setup.exe" -ErrorAction SilentlyContinue | Select-Object -First 1
    if ($found) { $nsisExe = $found.FullName }
    else { throw "NSIS 安装包未找到: $nsisExe" }
  }
  Write-Host "      NSIS 安装包生成完成" -ForegroundColor Green
} else {
  Write-Host "[3/5] 跳过 Tauri 构建 (--SkipTauriBuild)" -ForegroundColor DarkYellow
  if (-not (Test-Path -LiteralPath $nsisExe)) {
    throw "未找到已有 NSIS 安装包: $nsisExe"
  }
}

# ── Step 4: Build lumi-installer.exe (second pass, with NSIS embedded) ──
Write-Host "[4/5] 构建最终安装器 (嵌入 NSIS)..." -ForegroundColor Yellow
$env:LUMI_NSIS_PATH = $nsisExe
Push-Location $installerDir
try {
  cargo build --release --features bundled-setup
  if ($LASTEXITCODE -ne 0) { throw "最终安装器构建失败" }
} finally {
  Pop-Location
  Remove-Item Env:\LUMI_NSIS_PATH -ErrorAction SilentlyContinue
}

$finalExe = Join-Path $installerDir "target\release\lumi-installer.exe"
if (-not (Test-Path -LiteralPath $finalExe)) {
  throw "最终安装器未找到: $finalExe"
}
Write-Host "      最终安装器构建完成" -ForegroundColor Green

# ── Step 5: Copy to distribution directory ──
Write-Host "[5/5] 输出安装包..." -ForegroundColor Yellow
New-Item -ItemType Directory -Path $distDir -Force | Out-Null
$versionPart = "0.1.0-beta.6"
$outputExe = Join-Path $distDir "幕微_${versionPart}_x64-setup.exe"
Copy-Item -LiteralPath $finalExe -Destination $outputExe -Force

Write-Host ""
Write-Host "========================================" -ForegroundColor Cyan
Write-Host "  安装器构建完成!" -ForegroundColor Green
Write-Host "  输出: $outputExe" -ForegroundColor White
Write-Host "  大小: $('{0:N0}' -f (Get-Item $outputExe).Length) 字节" -ForegroundColor White
Write-Host "========================================" -ForegroundColor Cyan

Get-Item -LiteralPath $outputExe
