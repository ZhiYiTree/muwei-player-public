param(
  [Parameter(Mandatory = $true)]
  [string[]]$Paths,
  [int]$HoldMilliseconds = 250
)

$ErrorActionPreference = "Stop"
$resolved = @($Paths | ForEach-Object { (Resolve-Path -LiteralPath $_).Path })
$folder = Split-Path -Parent $resolved[0]
if ($resolved | Where-Object { (Split-Path -Parent $_) -ne $folder }) {
  throw "All drag sources must be in the same folder."
}

$shell = New-Object -ComObject Shell.Application
$explorer = $shell.Windows() | Where-Object {
  try { $_.Document.Folder.Self.Path -eq $folder } catch { $false }
} | Select-Object -Last 1

if (-not $explorer) {
  Start-Process explorer.exe -ArgumentList $folder
  $deadline = (Get-Date).AddSeconds(8)
  do {
    Start-Sleep -Milliseconds 250
    $shell = New-Object -ComObject Shell.Application
    $explorer = $shell.Windows() | Where-Object {
      try { $_.Document.Folder.Self.Path -eq $folder } catch { $false }
    } | Select-Object -Last 1
  } until ($explorer -or (Get-Date) -gt $deadline)
}
if (-not $explorer) { throw "Explorer window did not open." }

$app = Get-Process -Name lumi-player | Select-Object -First 1
if (-not $app) { throw "Lumi Player is not running." }

Add-Type -AssemblyName UIAutomationClient
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class LumiDragInput {
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  [DllImport("user32.dll")] public static extern bool SetWindowPos(IntPtr h, IntPtr after, int x, int y, int w, int height, uint flags);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
  [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
  [DllImport("user32.dll")] public static extern void mouse_event(uint flags, uint dx, uint dy, uint data, UIntPtr extra);
}
'@ -ErrorAction SilentlyContinue

$explorerHandle = [IntPtr][int64]$explorer.HWND
$appHandle = $app.MainWindowHandle
$topMost = [IntPtr](-1)
$notTopMost = [IntPtr](-2)

[void][LumiDragInput]::ShowWindow($explorerHandle, 9)
[void][LumiDragInput]::ShowWindow($appHandle, 9)
[void][LumiDragInput]::SetWindowPos($appHandle, $topMost, 680, 0, 900, 850, 0x40)
[void][LumiDragInput]::SetWindowPos($explorerHandle, $topMost, 0, 0, 650, 850, 0x40)
[void][LumiDragInput]::SetForegroundWindow($explorerHandle)
Start-Sleep -Milliseconds 350

for ($index = 0; $index -lt $resolved.Count; $index++) {
  $folderItem = $explorer.Document.Folder.ParseName((Split-Path -Leaf $resolved[$index]))
  if (-not $folderItem) { throw "Explorer could not resolve $($resolved[$index])." }
  $flags = if ($index -eq 0) { 0x1D } else { 0x09 }
  $explorer.Document.SelectItem($folderItem, $flags)
}
Start-Sleep -Milliseconds 350

$root = [Windows.Automation.AutomationElement]::FromHandle($explorerHandle)
$condition = New-Object Windows.Automation.PropertyCondition(
  [Windows.Automation.AutomationElement]::NameProperty,
  (Split-Path -Leaf $resolved[0])
)
$element = $root.FindFirst([Windows.Automation.TreeScope]::Descendants, $condition)
if (-not $element) { throw "Selected Explorer item was not found." }
$element.GetCurrentPattern([Windows.Automation.ScrollItemPattern]::Pattern).ScrollIntoView()
Start-Sleep -Milliseconds 200

$rect = $element.Current.BoundingRectangle
$sourceX = [int]($rect.Left + [Math]::Min(80, $rect.Width / 3))
$sourceY = [int]($rect.Top + $rect.Height / 2)
$targetX = 1120
$targetY = 430

[void][LumiDragInput]::SetCursorPos($sourceX, $sourceY)
Start-Sleep -Milliseconds 100
[LumiDragInput]::mouse_event(0x0002, 0, 0, 0, [UIntPtr]::Zero)
for ($step = 1; $step -le 40; $step++) {
  [void][LumiDragInput]::SetCursorPos(
    [int]($sourceX + ($targetX - $sourceX) * $step / 40),
    [int]($sourceY + ($targetY - $sourceY) * $step / 40)
  )
  Start-Sleep -Milliseconds 18
}
Start-Sleep -Milliseconds $HoldMilliseconds
[LumiDragInput]::mouse_event(0x0004, 0, 0, 0, [UIntPtr]::Zero)
Start-Sleep -Milliseconds 700

[void][LumiDragInput]::SetWindowPos($explorerHandle, $notTopMost, 0, 0, 0, 0, 0x43)
[void][LumiDragInput]::SetWindowPos($appHandle, $notTopMost, 0, 0, 0, 0, 0x43)

[pscustomobject]@{
  Paths = $resolved
  Source = "$sourceX,$sourceY"
  Target = "$targetX,$targetY"
} | ConvertTo-Json -Compress
