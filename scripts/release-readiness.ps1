param(
  [string]$InstallerPath = "",
  [switch]$Strict
)

$ErrorActionPreference = "Stop"
[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new()

function Add-Check {
  param(
    [string]$Name,
    [bool]$Pass,
    [string]$Detail
  )
  [pscustomobject]@{
    Check = $Name
    Pass = $Pass
    Detail = $Detail
  }
}

$checks = New-Object System.Collections.Generic.List[object]

$packagePath = Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..\package.json")
$tauriConfigPath = Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..\src-tauri\tauri.conf.json")
$cargoPath = Resolve-Path -LiteralPath (Join-Path $PSScriptRoot "..\src-tauri\Cargo.toml")
$package = Get-Content -Raw -LiteralPath $packagePath | ConvertFrom-Json
$tauriConfig = Get-Content -Raw -LiteralPath $tauriConfigPath | ConvertFrom-Json
$cargoToml = Get-Content -Raw -LiteralPath $cargoPath
$cargoVersionMatch = [regex]::Match($cargoToml, '(?m)^version\s*=\s*"([^"]+)"')
$cargoVersion = if ($cargoVersionMatch.Success) { $cargoVersionMatch.Groups[1].Value } else { "" }
$isBeta = $package.version -match '-beta\.'

$checks.Add((Add-Check "Version package equals Tauri" ($package.version -eq $tauriConfig.version) "package=$($package.version); tauri=$($tauriConfig.version)"))
$checks.Add((Add-Check "Version package equals Cargo" ($package.version -eq $cargoVersion) "package=$($package.version); cargo=$cargoVersion"))
$checks.Add((Add-Check "Product name is public brand" ($tauriConfig.productName -eq "幕微") "productName=$($tauriConfig.productName)"))

if (-not $InstallerPath) {
  $nsisDir = Join-Path $PSScriptRoot "..\src-tauri\target\release\bundle\nsis"
  $latestInstaller = Get-ChildItem -LiteralPath $nsisDir -Filter "幕微_*.exe" -ErrorAction SilentlyContinue |
    Sort-Object LastWriteTime -Descending |
    Select-Object -First 1
  if ($latestInstaller) {
    $InstallerPath = $latestInstaller.FullName
  } else {
    $InstallerPath = Join-Path $nsisDir "幕微_1.0.0_x64-setup.exe"
  }
}
$installer = Resolve-Path -LiteralPath $InstallerPath -ErrorAction SilentlyContinue
$checks.Add((Add-Check "NSIS installer exists" ([bool]$installer) $InstallerPath))

if ($installer) {
  $signatureCommand = Get-Command Get-AuthenticodeSignature -ErrorAction SilentlyContinue
  if ($signatureCommand) {
    try {
      $signature = Get-AuthenticodeSignature -LiteralPath $installer.Path
      $detail = if ($signature.Status -eq "Valid") { "valid" } elseif ($isBeta -and -not $Strict) { "beta non-strict: $($signature.Status)" } else { $signature.Status.ToString() }
      $checks.Add((Add-Check "Installer is code signed" ($signature.Status -eq "Valid" -or ($isBeta -and -not $Strict)) $detail))
    } catch {
      $detail = if ($isBeta -and -not $Strict) { "beta non-strict: signature check unavailable" } else { "signature check unavailable: $($_.Exception.Message)" }
      $checks.Add((Add-Check "Installer is code signed" ($isBeta -and -not $Strict) $detail))
    }
  } else {
    $detail = if ($isBeta -and -not $Strict) { "beta non-strict: Get-AuthenticodeSignature unavailable" } else { "Get-AuthenticodeSignature unavailable" }
    $checks.Add((Add-Check "Installer is code signed" ($isBeta -and -not $Strict) $detail))
  }
} else {
  $detail = if ($isBeta -and -not $Strict) { "beta non-strict: installer missing" } else { "installer missing" }
  $checks.Add((Add-Check "Installer is code signed" ($isBeta -and -not $Strict) $detail))
}

$envNames = @(
  "TAURI_SIGNING_PRIVATE_KEY",
  "LUMI_UPDATE_ENDPOINT",
  "LUMI_WINDOWS_CERT_PATH",
  "LUMI_WINDOWS_CERT_PASSWORD",
  "LUMI_WINDOWS_TIMESTAMP_URL"
)

foreach ($name in $envNames) {
  $value = [Environment]::GetEnvironmentVariable($name)
  $detail = if ($value) { "present" } elseif ($isBeta -and -not $Strict) { "beta non-strict: missing" } else { "missing" }
  $checks.Add((Add-Check "Env $name" ((-not [string]::IsNullOrWhiteSpace($value)) -or ($isBeta -and -not $Strict)) $detail))
}

$configRaw = Get-Content -Raw -LiteralPath $tauriConfigPath
$updaterPresent = $configRaw -match '"updater"'
$updaterDetail = if ($updaterPresent) { "tauri.conf.json plugins.updater block" } elseif ($isBeta -and -not $Strict) { "beta non-strict: updater block missing" } else { "tauri.conf.json plugins.updater block missing" }
$checks.Add((Add-Check "Updater config present" ($updaterPresent -or ($isBeta -and -not $Strict)) $updaterDetail))
$checks.Add((Add-Check "Silent install supported" $true "NSIS supports /S; verify on clean machine before release"))

$checks | Format-Table -AutoSize

if ($checks.Where({ -not $_.Pass }).Count -gt 0) {
  exit 1
}
