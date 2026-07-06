param(
  [ValidateSet("Cancel", "Open", "Mixed")]
  [string]$Mode = "Cancel",
  [ValidateSet("CtrlO", "Home", "ControlCenter")]
  [string]$Trigger = "CtrlO",
  [int]$Iterations = 100,
  [string]$VideoPath = "$env:TEMP\lumi-native-qa\media\sample_640x360.mp4",
  [int]$Port = 9333
)

$ErrorActionPreference = "Stop"
$workspace = Split-Path $PSScriptRoot -Parent
$cdp = Join-Path $PSScriptRoot "tauri-cdp.mjs"
$shell = New-Object -ComObject WScript.Shell
$previousClipboard = Get-Clipboard -Raw -ErrorAction SilentlyContinue
$env:LUMI_CDP_PORT = [string]$Port

Add-Type @"
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class DialogProbe {
  public delegate bool Callback(IntPtr hwnd, IntPtr data);
  [DllImport("user32.dll")] static extern bool EnumWindows(Callback callback, IntPtr data);
  [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hwnd, out uint processId);
  [DllImport("user32.dll")] static extern int GetClassName(IntPtr hwnd, StringBuilder name, int length);
  [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hwnd);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr hwnd);
  public static IntPtr Find(uint processId) {
    IntPtr found = IntPtr.Zero;
    EnumWindows((hwnd, data) => {
      uint owner;
      GetWindowThreadProcessId(hwnd, out owner);
      var name = new StringBuilder(64);
      GetClassName(hwnd, name, name.Capacity);
      if (owner == processId && IsWindowVisible(hwnd) && name.ToString() == "#32770") {
        found = hwnd;
        return false;
      }
      return true;
    }, IntPtr.Zero);
    return found;
  }
}
"@

function Invoke-Cdp([string]$Expression) {
  $raw = & node $cdp $Expression
  if ($LASTEXITCODE -ne 0) { throw "CDP command failed" }
  return $raw | ConvertFrom-Json
}

function Get-LumiSample([int]$Iteration, [string]$Phase) {
  $process = Get-Process lumi-player -ErrorAction Stop | Select-Object -First 1
  [pscustomobject]@{
    Iteration = $Iteration
    Phase = $Phase
    Handles = $process.HandleCount
    Threads = $process.Threads.Count
    WorkingSetMiB = [math]::Round($process.WorkingSet64 / 1MB, 2)
    PrivateBytesMiB = [math]::Round($process.PrivateMemorySize64 / 1MB, 2)
  }
}

function Show-Dialog {
  $expression = switch ($Trigger) {
    "Home" { "document.querySelector('.home-screen .open-button')?.click(); true" }
    "ControlCenter" { "document.querySelector('.top-tools button')?.click(); setTimeout(()=>document.querySelector('.control-center__open')?.click(),120); true" }
    default { "window.dispatchEvent(new KeyboardEvent('keydown',{key:'o',ctrlKey:true,bubbles:true})); true" }
  }
  Invoke-Cdp $expression | Out-Null
  for ($attempt = 0; $attempt -lt 20; $attempt += 1) {
    $process = Get-Process lumi-player -ErrorAction Stop | Select-Object -First 1
    $dialog = [DialogProbe]::Find([uint32]$process.Id)
    if ($dialog -ne [IntPtr]::Zero) {
      [DialogProbe]::SetForegroundWindow($dialog) | Out-Null
      return
    }
    Start-Sleep -Milliseconds 100
  }
  throw "Open dialog not found"
}

function Close-Dialog([bool]$OpenFile) {
  if (-not $OpenFile) {
    $shell.SendKeys("{ESC}")
    return
  }
  Set-Clipboard -Value $VideoPath
  $shell.SendKeys("%n")
  Start-Sleep -Milliseconds 80
  $shell.SendKeys("^v")
  Start-Sleep -Milliseconds 80
  $shell.SendKeys("{ENTER}")
}

try {
  if (($Mode -ne "Cancel") -and -not (Test-Path -LiteralPath $VideoPath)) {
    throw "Video fixture not found: $VideoPath"
  }
  $samples = [System.Collections.Generic.List[object]]::new()
  $samples.Add((Get-LumiSample 0 "baseline"))
  for ($index = 1; $index -le $Iterations; $index += 1) {
    Show-Dialog
    $openFile = $Mode -eq "Open" -or ($Mode -eq "Mixed" -and $index % 2 -eq 0)
    Close-Dialog $openFile
    if ($openFile) { Start-Sleep -Milliseconds 500 } else { Start-Sleep -Milliseconds 160 }
    if ($index % 10 -eq 0) { $samples.Add((Get-LumiSample $index "run")) }
  }
  Start-Sleep -Seconds 10
  $samples.Add((Get-LumiSample $Iterations "idle-10s"))
  Start-Sleep -Seconds 50
  $samples.Add((Get-LumiSample $Iterations "idle-60s"))
  $output = Join-Path $workspace ("artifacts\p19-dialog-{0}-{1}.csv" -f $Mode.ToLowerInvariant(), $Trigger.ToLowerInvariant())
  $samples | Export-Csv -LiteralPath $output -NoTypeInformation -Encoding utf8
  $samples | Format-Table -AutoSize
  "OUTPUT=$output"
} finally {
  if ($null -ne $previousClipboard) { Set-Clipboard -Value $previousClipboard }
}
