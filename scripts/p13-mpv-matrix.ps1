param(
    [ValidateSet("smoke", "refresh", "profiles", "all")]
    [string]$Mode = "all",
    [string]$VideoPath = "$env:USERPROFILE\Videos\样.mp4",
    [int]$DurationSeconds = 60
)

$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $PSScriptRoot
$mpv = Join-Path $root "src-tauri\binaries\mpv-x86_64-pc-windows-msvc.exe"
$probe = Join-Path $PSScriptRoot "mpv-p13-probe.lua"
$outputDir = Join-Path $root "output\p13-matrix"
New-Item -ItemType Directory -Force -Path $outputDir | Out-Null

if (!(Test-Path -LiteralPath $mpv) -or !(Test-Path -LiteralPath $probe) -or !(Test-Path -LiteralPath $VideoPath)) {
    throw "Missing mpv, probe script, or video file."
}

Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class LumiDisplayMode {
  public const int ENUM_CURRENT_SETTINGS = -1;
  public const int DM_DISPLAYFREQUENCY = 0x00400000;
  [StructLayout(LayoutKind.Sequential, CharSet=CharSet.Unicode)]
  public struct DEVMODE {
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst=32)] public string dmDeviceName;
    public short dmSpecVersion, dmDriverVersion, dmSize, dmDriverExtra;
    public int dmFields, dmPositionX, dmPositionY, dmDisplayOrientation, dmDisplayFixedOutput;
    public short dmColor, dmDuplex, dmYResolution, dmTTOption, dmCollate;
    [MarshalAs(UnmanagedType.ByValTStr, SizeConst=32)] public string dmFormName;
    public short dmLogPixels;
    public int dmBitsPerPel, dmPelsWidth, dmPelsHeight, dmDisplayFlags, dmDisplayFrequency;
    public int dmICMMethod, dmICMIntent, dmMediaType, dmDitherType, dmReserved1, dmReserved2, dmPanningWidth, dmPanningHeight;
  }
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern bool EnumDisplaySettings(string device, int mode, ref DEVMODE value);
  [DllImport("user32.dll", CharSet=CharSet.Unicode)] static extern int ChangeDisplaySettings(ref DEVMODE value, int flags);
  public static int CurrentRefresh() {
    var mode = new DEVMODE(); mode.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE));
    if (!EnumDisplaySettings(null, ENUM_CURRENT_SETTINGS, ref mode)) return 0;
    return mode.dmDisplayFrequency;
  }
  public static bool SetRefresh(int hz) {
    var mode = new DEVMODE(); mode.dmSize = (short)Marshal.SizeOf(typeof(DEVMODE));
    if (!EnumDisplaySettings(null, ENUM_CURRENT_SETTINGS, ref mode)) return false;
    mode.dmDisplayFrequency = hz; mode.dmFields |= DM_DISPLAYFREQUENCY;
    return ChangeDisplaySettings(ref mode, 0) == 0;
  }
}
'@

$profiles = [ordered]@{
    A = @("--hwdec=auto-safe", "--vo=gpu-next")
    B = @("--profile=fast", "--hwdec=auto-safe", "--vo=gpu-next", "--scale=bilinear", "--cscale=bilinear", "--dscale=bilinear", "--deband=no")
    C = @("--hwdec=auto-safe", "--vo=gpu-next", "--interpolation=no", "--deband=no")
    D = @("--hwdec=auto-safe", "--vo=gpu-next", "--video-sync=audio", "--deband=no")
    E = @("--hwdec=auto-safe", "--vo=gpu-next", "--video-sync=display-resample", "--deband=no")
    F = @("--hwdec=auto-safe", "--vo=gpu", "--deband=no")
    G = @("--hwdec=d3d11va-copy", "--vo=gpu-next")
    H = @("--hwdec=auto-safe", "--vo=gpu-next", "--deband=no")
    I = @("--hwdec=auto-safe", "--vo=gpu-next", "--scale=bilinear", "--cscale=bilinear", "--dscale=bilinear")
    Q = @("--hwdec=auto-safe", "--vo=gpu-next", "--scale=ewa_lanczossharp", "--cscale=ewa_lanczossoft", "--dscale=mitchell", "--deband=yes")
}

function Get-GpuSample([int]$ProcessId) {
    $engines = Get-CimInstance Win32_PerfFormattedData_GPUPerformanceCounters_GPUEngine -ErrorAction SilentlyContinue |
        Where-Object Name -Match "pid_$ProcessId"
    [pscustomobject]@{
        gpu3d = [double](($engines | Where-Object Name -Match "engtype_3D" | Measure-Object UtilizationPercentage -Sum).Sum)
        gpuDecode = [double](($engines | Where-Object Name -Match "engtype_VideoDecode" | Measure-Object UtilizationPercentage -Sum).Sum)
    }
}

function Invoke-Case([int]$Refresh, [string]$Profile) {
    if ([LumiDisplayMode]::CurrentRefresh() -ne $Refresh) {
        if (![LumiDisplayMode]::SetRefresh($Refresh)) { throw "Unable to switch to ${Refresh}Hz" }
        Start-Sleep -Seconds 4
    }
    $actualRefresh = [LumiDisplayMode]::CurrentRefresh()
    $name = "${actualRefresh}hz-$($Profile.ToLower())"
    $probeResult = Join-Path $outputDir "$name-mpv.json"
    $finalResult = Join-Path $outputDir "$name.json"
    Remove-Item -LiteralPath $probeResult,$finalResult -Force -ErrorAction SilentlyContinue
    $env:LUMI_P13_MPV_RESULT = $probeResult
    $env:LUMI_P13_DURATION = [string]$DurationSeconds

    $args = @(
        "--no-config", "--force-window=yes", "--keep-open=no", "--gpu-context=d3d11",
        "--no-osc", "--no-border", "--input-default-bindings=no", "--geometry=1280x720",
        "--title=Lumi P1.3 Probe", "--script=$probe"
    ) + $profiles[$Profile] + @($VideoPath)

    Write-Host "[$(Get-Date -Format T)] $name for ${DurationSeconds}s"
    $process = Start-Process -FilePath $mpv -ArgumentList $args -PassThru
    $started = Get-Date
    $lastCpu = 0.0
    $lastAt = $started
    $perf = @()
    while (!$process.HasExited -and ((Get-Date) - $started).TotalSeconds -lt ($DurationSeconds + 8)) {
        Start-Sleep -Seconds 5
        $process.Refresh()
        if ($process.HasExited) { break }
        $now = Get-Date
        $cpu = $process.TotalProcessorTime.TotalSeconds
        $elapsed = [Math]::Max(0.1, ($now - $lastAt).TotalSeconds)
        $gpu = Get-GpuSample $process.Id
        $perf += [pscustomobject]@{
            at = [Math]::Round(($now - $started).TotalSeconds, 1)
            cpu = [Math]::Round((($cpu - $lastCpu) / $elapsed) * 100 / [Environment]::ProcessorCount, 2)
            gpu3d = [Math]::Round($gpu.gpu3d, 1)
            gpuDecode = [Math]::Round($gpu.gpuDecode, 1)
            workingSetMb = [Math]::Round($process.WorkingSet64 / 1MB, 1)
        }
        $lastCpu = $cpu
        $lastAt = $now
    }
    if (!$process.HasExited) { Stop-Process -Id $process.Id -Force }
    $process.WaitForExit()

    if (!(Test-Path -LiteralPath $probeResult)) { throw "$name did not produce mpv diagnostics" }
    $mpvData = Get-Content -Raw -LiteralPath $probeResult | ConvertFrom-Json
    $s30 = $mpvData.samples | Where-Object at -eq 30 | Select-Object -First 1
    $s60 = $mpvData.samples | Where-Object at -eq 60 | Select-Object -First 1
    $dropRate = if ($s30 -and $s60) { [Math]::Round(($s60.frameDropCount - $s30.frameDropCount) * 2, 1) } else { $null }
    $result = [ordered]@{
        name = $name
        requestedRefresh = $Refresh
        actualRefresh = $actualRefresh
        profile = $Profile
        args = $profiles[$Profile]
        duration = $DurationSeconds
        exitCode = $process.ExitCode
        droppedFramesPerMinute = $dropRate
        cpuAverage = [Math]::Round(($perf | Measure-Object cpu -Average).Average, 2)
        gpu3dAverage = [Math]::Round(($perf | Measure-Object gpu3d -Average).Average, 1)
        gpuDecodeAverage = [Math]::Round(($perf | Measure-Object gpuDecode -Average).Average, 1)
        workingSetMbAverage = [Math]::Round(($perf | Measure-Object workingSetMb -Average).Average, 1)
        mpv = $mpvData
        performance = $perf
    }
    $result | ConvertTo-Json -Depth 12 | Set-Content -LiteralPath $finalResult -Encoding utf8
    [pscustomobject]@{
        Refresh = $actualRefresh
        Profile = $Profile
        Drop10 = ($mpvData.samples | Where-Object at -eq 10).frameDropCount
        Drop30 = $s30.frameDropCount
        Drop60 = $s60.frameDropCount
        DropPerMinute = $dropRate
        DecoderDrops = $s60.decoderFrameDropCount
        CPU = $result.cpuAverage
        GPU3D = $result.gpu3dAverage
        GPUDecode = $result.gpuDecodeAverage
        MemoryMb = $result.workingSetMbAverage
    }
}

$originalRefresh = [LumiDisplayMode]::CurrentRefresh()
$summary = @()
try {
    if ($Mode -eq "smoke") {
        $DurationSeconds = 10
        $summary += Invoke-Case $originalRefresh "B"
    } else {
        if ($Mode -in @("refresh", "all")) {
            foreach ($refresh in @(60, 120, 240)) {
                foreach ($profile in @("B", "A", "Q", "F")) {
                    $summary += Invoke-Case $refresh $profile
                }
            }
        }
        if ($Mode -in @("profiles", "all")) {
            if ([LumiDisplayMode]::CurrentRefresh() -ne 240) {
                if (![LumiDisplayMode]::SetRefresh(240)) { throw "Unable to switch to 240Hz" }
                Start-Sleep -Seconds 4
            }
            foreach ($profile in @("C", "D", "E", "G", "H", "I")) {
                $summary += Invoke-Case 240 $profile
            }
        }
    }
} finally {
    if ([LumiDisplayMode]::CurrentRefresh() -ne $originalRefresh) {
        [void][LumiDisplayMode]::SetRefresh($originalRefresh)
        Start-Sleep -Seconds 4
    }
    Remove-Item Env:LUMI_P13_MPV_RESULT,Env:LUMI_P13_DURATION -ErrorAction SilentlyContinue
}

$summary | Export-Csv -NoTypeInformation -Encoding utf8 -Path (Join-Path $outputDir "summary.csv")
$summary | Format-Table -AutoSize
