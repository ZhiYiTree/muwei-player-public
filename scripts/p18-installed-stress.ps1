param(
  [string]$FixtureRoot = "$env:TEMP\lumi-p18-stress",
  [int]$Port = 9333,
  [int]$DwellSeconds = 10
)

$ErrorActionPreference = "Stop"
$workspace = Split-Path $PSScriptRoot -Parent
$cdp = Join-Path $PSScriptRoot "tauri-cdp.mjs"
$mediaRoot = "$env:TEMP\lumi-native-qa\media"
$previousClipboard = Get-Clipboard -Raw -ErrorAction SilentlyContinue
$shell = New-Object -ComObject WScript.Shell
$env:LUMI_CDP_PORT = [string]$Port

function Invoke-Cdp([string]$Expression) {
  $raw = & node $cdp $Expression
  if ($LASTEXITCODE -ne 0) { throw "CDP command failed" }
  return $raw | ConvertFrom-Json
}

function Open-LumiFile([string]$Path) {
  Invoke-Cdp "window.dispatchEvent(new KeyboardEvent('keydown',{key:'o',ctrlKey:true,bubbles:true})); true" | Out-Null
  Start-Sleep -Milliseconds 600
  Set-Clipboard -Value $Path
  if (-not $shell.AppActivate("打开视频")) {
    Start-Sleep -Milliseconds 400
    if (-not $shell.AppActivate("打开视频")) { throw "Open dialog not found" }
  }
  $shell.SendKeys("%n")
  Start-Sleep -Milliseconds 120
  $shell.SendKeys("^v")
  Start-Sleep -Milliseconds 120
  $shell.SendKeys("{ENTER}")
}

function New-Fixtures {
  if (Test-Path -LiteralPath $FixtureRoot) {
    $resolved = (Resolve-Path -LiteralPath $FixtureRoot).Path
    if (-not $resolved.StartsWith($env:TEMP, [System.StringComparison]::OrdinalIgnoreCase)) {
      throw "Fixture root must stay under TEMP"
    }
    Remove-Item -LiteralPath $resolved -Recurse -Force
  }
  New-Item -ItemType Directory -Path $FixtureRoot | Out-Null
  $sources = @(
    "sample_640x360.mp4", "sample_640x360.webm", "sample_640x360.mov",
    "sample_640x360.avi", "sample_640x360.mkv", "sample_hevc_h265.mkv",
    "sample_hevc_h265.mp4"
  )
  $fixtures = @()
  for ($index = 0; $index -lt 20; $index += 1) {
    $sourceName = $sources[$index % $sources.Count]
    $extension = [IO.Path]::GetExtension($sourceName)
    $directory = Join-Path $FixtureRoot ("case-{0:D2}" -f ($index + 1))
    New-Item -ItemType Directory -Path $directory | Out-Null
    $target = Join-Path $directory ("clip-{0:D2}{1}" -f ($index + 1), $extension)
    Copy-Item -LiteralPath (Join-Path $mediaRoot $sourceName) -Destination $target
    $subtitle = switch ($index % 4) {
      1 { "srt" }
      2 { "ass" }
      default { "none" }
    }
    if ($subtitle -eq "srt") {
      Copy-Item -LiteralPath (Join-Path $mediaRoot "movie.srt") -Destination ([IO.Path]::ChangeExtension($target, ".srt"))
    } elseif ($subtitle -eq "ass") {
      Copy-Item -LiteralPath (Join-Path $mediaRoot "movie.ass") -Destination ([IO.Path]::ChangeExtension($target, ".ass"))
    }
    $fixtures += [pscustomobject]@{ Index = $index + 1; Path = $target; Subtitle = $subtitle }
  }
  return $fixtures
}

try {
  $fixtures = New-Fixtures
  $results = foreach ($fixture in $fixtures) {
    Open-LumiFile $fixture.Path
    Start-Sleep -Seconds $DwellSeconds
    $diag = Invoke-Cdp "window.__lumiDiagnostics()"
    $lumi = Get-Process lumi-player -ErrorAction Stop | Select-Object -First 1
    $mpv = @(Get-Process mpv -ErrorAction SilentlyContinue)
    [pscustomobject]@{
      Index = $fixture.Index
      File = [IO.Path]::GetFileName($fixture.Path)
      ExpectedSubtitle = $fixture.Subtitle
      Engine = $diag.engine
      State = $diag.mpvProcessState
      VideoHost = $diag.videoHostState
      SubtitleType = $diag.subtitleType
      SubtitleTracks = $diag.subtitleTrackCount
      AudioTracks = $diag.audioTrackCount
      MpvCount = $mpv.Count
      LumiWorkingSetMiB = [math]::Round($lumi.WorkingSet64 / 1MB, 2)
      LumiHandles = $lumi.HandleCount
      MpvWorkingSetMiB = [math]::Round((($mpv | Measure-Object WorkingSet64 -Sum).Sum) / 1MB, 2)
      MpvHandles = ($mpv | Measure-Object HandleCount -Sum).Sum
      FrameDrops = $diag.frameDropCount
      DecoderDrops = $diag.decoderFrameDropCount
      DropsPerMinute = $diag.droppedFramesPerMinute
      ErrorVisible = [bool]((Invoke-Cdp "document.body.innerText.includes('无法播放此文件')"))
    }
  }
  $output = Join-Path $workspace "artifacts\p18-switch-stress.csv"
  $results | Export-Csv -LiteralPath $output -NoTypeInformation -Encoding utf8
  $results | Format-Table -AutoSize
  "OUTPUT=$output"
} finally {
  if ($null -ne $previousClipboard) { Set-Clipboard -Value $previousClipboard }
}
