param(
  [switch]$SkipTauriBuild
)

$ErrorActionPreference = "Stop"

$root = Resolve-Path (Join-Path $PSScriptRoot "..")
$srcTauri = Join-Path $root "src-tauri"
$assetsDir = Join-Path $srcTauri "installer-assets"
$nsiDir = Join-Path $srcTauri "target\release\nsis\x64"
$nsiPath = Join-Path $nsiDir "installer.nsi"
$bundleDir = Join-Path $srcTauri "target\release\bundle\nsis"
$setupPath = Join-Path $bundleDir "幕微_0.1.0-beta.6_x64-setup.exe"
$makensis = Join-Path $env:LOCALAPPDATA "tauri\NSIS\Bin\makensis.exe"

if (-not (Test-Path -LiteralPath $makensis)) {
  throw "makensis.exe not found at $makensis"
}

python (Join-Path $root "scripts\generate-installer-art.py") --out-dir $assetsDir | Out-Null

if (-not $SkipTauriBuild) {
  Push-Location $root
  try {
    npm run tauri build
  } finally {
    Pop-Location
  }
}

if (-not (Test-Path -LiteralPath $nsiPath)) {
  throw "Generated NSIS script not found: $nsiPath"
}

$heroPath = (Resolve-Path (Join-Path $assetsDir "lumi-oneclick-hero.bmp")).Path
$nsi = Get-Content -Raw -LiteralPath $nsiPath
$englishLanguageFile = Join-Path $nsiDir "English.nsh"
if ((Get-Content -Raw -LiteralPath $englishLanguageFile) -notmatch 'lumiInstallNow') {
  Add-Content -LiteralPath $englishLanguageFile -Encoding Ascii -Value @'
LangString lumiInstallNow ${LANG_ENGLISH} "Install now"
LangString lumiCustomInstall ${LANG_ENGLISH} "Custom install"
'@
}

if ($nsi -notmatch '!include nsDialogs\.nsh') {
  $nsi = $nsi.Replace('!include MUI2.nsh', "!include MUI2.nsh`r`n!include nsDialogs.nsh")
}
if ($nsi -notmatch 'LUMI_ONECLICK_HERO') {
  $nsi = [regex]::Replace(
    $nsi,
    '(!define UNINSTALLERHEADERIMAGE "[^"]+")',
    "`$1`r`n!define LUMI_ONECLICK_HERO `"$heroPath`"",
    1
  )
}
if ($nsi -notmatch 'Var LumiQuickInstallMode') {
  $nsi = $nsi.Replace(
    'Var OldMainBinaryName',
    "Var OldMainBinaryName`r`nVar LumiQuickInstallMode`r`nVar LumiInstallButton`r`nVar LumiCustomButton"
  )
}
if ($nsi -notmatch 'Page custom LumiOneClickPage LumiOneClickLeave') {
  $nsi = $nsi.Replace(
    "; 1. Welcome Page`r`n!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive`r`n!insertmacro MUI_PAGE_WELCOME",
    "; 1. Lumi one-click page`r`nPage custom LumiOneClickPage LumiOneClickLeave"
  )
}
if ($nsi -notmatch 'SkipDirectoryIfQuick') {
  $nsi = $nsi.Replace(
    "; 5. Choose install directory page`r`n!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipIfPassive`r`n!insertmacro MUI_PAGE_DIRECTORY",
    "; 5. Choose install directory page`r`n!define MUI_PAGE_CUSTOMFUNCTION_PRE SkipDirectoryIfQuick`r`n!insertmacro MUI_PAGE_DIRECTORY"
  )
}

$lumiFunctions = @'
Function LumiPolishInstallerShell
  ; Windows 7/10 fallback: clip the native NSIS dialog into a rounded rectangle.
  System::Call '*(i 0, i 0, i 0, i 0) p .r0'
  System::Call 'user32::GetWindowRect(p $HWNDPARENT, p r0) i .r1'
  ${If} $1 <> 0
    System::Call '*$0(i .r2, i .r3, i .r4, i .r5)'
    IntOp $4 $4 - $2
    IntOp $5 $5 - $3
    IntOp $4 $4 + 1
    IntOp $5 $5 + 1
    System::Call 'gdi32::CreateRoundRectRgn(i 0, i 0, i r4, i r5, i 34, i 34) p .r6'
    ${If} $6 P<> 0
      System::Call 'user32::SetWindowRgn(p $HWNDPARENT, p r6, i 1) i .r7'
    ${EndIf}
  ${EndIf}
  System::Free $0

  ; Windows 11: ask DWM for native rounded corners when available.
  System::Call 'dwmapi::DwmSetWindowAttribute(p $HWNDPARENT, i 33, *i 2, i 4)'
FunctionEnd

Function LumiOneClickPage
  ${If} $PassiveMode = 1
    Abort
  ${EndIf}

  StrCpy $LumiQuickInstallMode ""
  Call LumiPolishInstallerShell
  nsDialogs::Create 1018
  Pop $0
  SetCtlColors $0 0x172033 0xFBFCFF
  ${IfThen} $(^RTL) = 1 ${|} nsDialogs::SetRTL $(^RTL) ${|}

  GetDlgItem $1 $HWNDPARENT 1
  ShowWindow $1 0
  GetDlgItem $1 $HWNDPARENT 3
  ShowWindow $1 0

  InitPluginsDir
  File "/oname=$PLUGINSDIR\lumi-oneclick-hero.bmp" "${LUMI_ONECLICK_HERO}"

  ${NSD_CreateLabel} 12u 8u 70u 12u "${PRODUCTNAME}"
  Pop $1
  SetCtlColors $1 0x172033 0xFBFCFF

  ${NSD_CreateLabel} 240u 8u 16u 12u "-"
  Pop $1
  SetCtlColors $1 0x7E8796 0xFBFCFF

  ${NSD_CreateLabel} 270u 8u 14u 12u "x"
  Pop $1
  SetCtlColors $1 0x7E8796 0xFBFCFF

  ${NSD_CreateBitmap} 18u 18u 264u 112u ""
  Pop $1
  ${NSD_SetImage} $1 "$PLUGINSDIR\lumi-oneclick-hero.bmp" $2

  nsDialogs::CreateControl STATIC "${DEFAULT_STYLES}|${SS_CENTER}|${SS_CENTERIMAGE}|${SS_NOTIFY}" 0 42u 130u 216u 30u "$(lumiInstallNow)"
  Pop $LumiInstallButton
  SetCtlColors $LumiInstallButton 0xFFFFFF 0x4555FF
  ${NSD_OnClick} $LumiInstallButton LumiStartQuickInstall

  nsDialogs::CreateControl STATIC "${DEFAULT_STYLES}|${SS_CENTER}|${SS_NOTIFY}" 0 86u 170u 128u 14u "$(lumiCustomInstall)"
  Pop $LumiCustomButton
  SetCtlColors $LumiCustomButton 0x172033 0xFBFCFF
  ${NSD_OnClick} $LumiCustomButton LumiStartCustomInstall

  nsDialogs::Show
FunctionEnd

Function LumiStartQuickInstall
  StrCpy $LumiQuickInstallMode 1
  GetDlgItem $0 $HWNDPARENT 1
  ShowWindow $0 5
  SendMessage $0 ${BM_CLICK} 0 0
FunctionEnd

Function LumiStartCustomInstall
  StrCpy $LumiQuickInstallMode 0
  GetDlgItem $0 $HWNDPARENT 1
  ShowWindow $0 5
  SendMessage $0 ${BM_CLICK} 0 0
FunctionEnd

Function LumiOneClickLeave
  ${If} $LumiQuickInstallMode == ""
    StrCpy $LumiQuickInstallMode 1
  ${EndIf}
  GetDlgItem $0 $HWNDPARENT 1
  ShowWindow $0 5
  GetDlgItem $0 $HWNDPARENT 3
  ShowWindow $0 5
FunctionEnd

Function SkipDirectoryIfQuick
  ${If} $PassiveMode = 1
  ${OrIf} $LumiQuickInstallMode = 1
    Abort
  ${EndIf}
FunctionEnd

'@

if ($nsi -notmatch 'Function LumiOneClickPage') {
  $nsi = $nsi.Replace("Function RunMainBinary", $lumiFunctions + "Function RunMainBinary")
}
$utf8Bom = New-Object System.Text.UTF8Encoding($true)
[System.IO.File]::WriteAllText($nsiPath, $nsi, $utf8Bom)

Push-Location $nsiDir
try {
  & $makensis /V2 installer.nsi
  if ($LASTEXITCODE -ne 0) {
    throw "makensis failed with exit code $LASTEXITCODE"
  }
  $rawOutput = Join-Path $nsiDir "nsis-output.exe"
  if (-not (Test-Path -LiteralPath $rawOutput)) {
    throw "NSIS output was not created: $rawOutput"
  }
  New-Item -ItemType Directory -Path $bundleDir -Force | Out-Null
  Copy-Item -LiteralPath $rawOutput -Destination $setupPath -Force
} finally {
  Pop-Location
}

Get-Item -LiteralPath $setupPath
