import sys

filepath = r"c:\Users\94232\Documents\视频播放器\src\styles\global.css"
with open(filepath, 'r', encoding='utf-8') as f:
    content = f.read()

# Fix 1: home-sidebar
target_sidebar = ".home-sidebar { position: sticky; top: 0; height: calc(100vh - 36px); border-radius: 26px; box-shadow: inset 0 0 0 .5px rgba(255,255,255,.28), inset 0 1px 0 rgba(255,255,255,.34), inset 0 9px 13px -12px rgba(255,255,255,.58), inset 0 -9px 13px -12px rgba(79,190,239,.24), inset 9px 0 13px -13px rgba(125,229,255,.15), inset -9px 0 13px -13px rgba(255,137,224,.12), 0 8px 24px rgba(5,26,42,.055); }"
replacement_sidebar = ".home-sidebar { position: sticky; top: 0; height: calc(100vh - 36px); border-radius: 26px; box-shadow: 0 8px 24px rgba(5,26,42,.055); }"
if target_sidebar in content:
    content = content.replace(target_sidebar, replacement_sidebar)
else:
    print("Failed to find home-sidebar")

# Fix 2: top-tools
target_top = """.player-screen .title-cluster,
.player-screen .top-tools,
.player-screen .top-tool-satellite,
.player-screen .control-satellite {
  background: rgb(255 255 255 / var(--lumi-glass-base-alpha, .012));
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / .12),
    inset 0 8px 11px -11px rgb(255 255 255 / .52),
    inset 0 -8px 11px -11px rgb(93 200 244 / .20),
    inset 8px 0 11px -12px rgb(125 229 255 / .12),
    inset -8px 0 11px -12px rgb(255 137 224 / .10),
    inset 0 -1px 0 rgb(96 173 218 / .055),
    0 7px 20px rgb(0 0 0 / .075);
}"""
replacement_top = """.player-screen .title-cluster,
.player-screen .top-tools,
.player-screen .top-tool-satellite,
.player-screen .control-satellite {
  background: rgb(255 255 255 / var(--lumi-glass-base-alpha, .012));
  box-shadow: 0 7px 20px rgb(0 0 0 / .075);
}"""
if target_top in content:
    content = content.replace(target_top, replacement_top)
else:
    print("Failed to find top-tools")

# Fix 3: floating-controls
target_float = """.floating-controls {
  min-width: 0;
  height: 68px;
  border-radius: 27px;
  background: rgb(255 255 255 / var(--lumi-glass-base-alpha, .012));
  box-shadow:
    inset 0 1px 0 rgb(255 255 255 / .14),
    inset 0 9px 12px -12px rgb(255 255 255 / .58),
    inset 0 -9px 12px -12px rgb(93 200 244 / .23),
    inset 9px 0 12px -13px rgb(125 229 255 / .14),
    inset -9px 0 12px -13px rgb(255 137 224 / .11),
    inset 0 -1px 0 rgb(96 173 218 / .06),
    0 8px 22px rgb(0 0 0 / .08);
}"""
replacement_float = """.floating-controls {
  min-width: 0;
  height: 68px;
  border-radius: 27px;
  background: rgb(255 255 255 / var(--lumi-glass-base-alpha, .012));
  box-shadow: 0 8px 22px rgb(0 0 0 / .08);
}"""
if target_float in content:
    content = content.replace(target_float, replacement_float)
else:
    print("Failed to find floating-controls")

# Fix 4: Volume range fix (restore previous agent's fix)
target_volume = """.timeline::-webkit-slider-runnable-track, .volume-range::-webkit-slider-runnable-track { height: 3px; background: linear-gradient(90deg,#f1f3f7 0 var(--range-progress),rgba(255,255,255,.22) var(--range-progress)); border-radius: 99px; }
.timeline::-webkit-slider-thumb, .volume-range::-webkit-slider-thumb { width: 12px; height: 12px; margin-top: -4.5px; appearance: none; background: white; border-radius: 50%; box-shadow: 0 1px 6px rgba(0,0,0,.5); }"""
replacement_volume = """.timeline::-webkit-slider-runnable-track { height: 3px; background: linear-gradient(90deg,#f1f3f7 0 var(--range-progress),rgba(255,255,255,.22) var(--range-progress)); border-radius: 99px; }
.timeline::-webkit-slider-thumb { width: 12px; height: 12px; margin-top: -4.5px; appearance: none; background: white; border-radius: 50%; box-shadow: 0 1px 6px rgba(0,0,0,.5); }
.volume-range::-webkit-slider-runnable-track { height: 3px; background: linear-gradient(90deg,#f1f3f7 0 var(--range-progress),rgba(255,255,255,.22) var(--range-progress)); border-radius: 99px; }
.volume-range::-webkit-slider-thumb { width: 12px; height: 12px; margin-top: -4.5px; appearance: none; background: white; border-radius: 50%; box-shadow: 0 1px 6px rgba(0,0,0,.5); }"""
if target_volume in content:
    content = content.replace(target_volume, replacement_volume)
else:
    print("Failed to find volume-range")

timer_css = """
/* ⏱️ Sleep Timer Split Animation ⏱️ */
.cc-tile-timer-split { position: relative; overflow: visible !important; display: flex; align-items: center; justify-content: center; }
.timer-split-trigger { width: 100%; height: 100%; background: transparent; border: 0; padding: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 8px; color: inherit; cursor: pointer; opacity: 1; transform: scale(1); will-change: transform, opacity; transition: opacity 250ms ease, transform 250ms ease; }
.cc-tile-timer-split.is-split .timer-split-trigger { opacity: 0; transform: scale(0.6); pointer-events: none; }
.timer-split-trigger span, .timer-split-trigger svg { opacity: 0; transition: opacity 250ms ease; }
.cc-tile-timer-split:not(.is-split) .timer-split-trigger span, .cc-tile-timer-split:not(.is-split) .timer-split-trigger svg { opacity: 1; transition-delay: 150ms; }
.timer-split-layout { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; pointer-events: none; opacity: 0; will-change: transform, opacity; transition: opacity 150ms ease-out; }
.cc-tile-timer-split.is-split .timer-split-layout { opacity: 1; pointer-events: auto; transition: opacity 320ms ease-out; }
.timer-split-btn { position: absolute; display: flex; align-items: center; justify-content: center; background: rgba(255, 255, 255, 0.07); border: 0.5px solid rgba(255, 255, 255, 0.14); color: var(--text-primary); font-size: 11px; font-weight: 700; border-radius: 50%; cursor: pointer; width: 34px; height: 34px; padding: 0; box-sizing: border-box; transform: translate(var(--split-x, 0), var(--split-y, 0)) scale(0.3); opacity: 0; will-change: transform, opacity; transition: transform 150ms ease-out, opacity 100ms ease-out, background 150ms ease, border-color 150ms ease; }
.timer-split-btn:hover { background: rgba(255, 255, 255, 0.18); border-color: rgba(255, 255, 255, 0.38); }
.timer-split-btn:active { transform: translate(var(--split-x, 0), var(--split-y, 0)) scale(0.9) !important; }
.btn-15m { --split-x: -20px; --split-y: -20px; }
.btn-30m { --split-x: 20px; --split-y: -20px; }
.btn-60m { --split-x: -20px; --split-y: 20px; }
.btn-custom { --split-x: 20px; --split-y: 20px; }
.btn-center { width: 20px; height: 20px; background: rgba(255, 95, 87, 0.22); border: 0.5px solid rgba(255, 95, 87, 0.4); color: #ffc4b8; --split-x: 0; --split-y: 0; }
.cc-tile-timer-split.is-split .timer-split-btn { transform: translate(var(--split-x, 0), var(--split-y, 0)) scale(1); opacity: 1; }
.cc-tile-timer-split.is-split .btn-15m { transition: transform 350ms cubic-bezier(0.34, 1.56, 0.64, 1) 0ms, opacity 250ms ease-out 0ms; }
.cc-tile-timer-split.is-split .btn-30m { transition: transform 350ms cubic-bezier(0.34, 1.56, 0.64, 1) 20ms, opacity 250ms ease-out 20ms; }
.cc-tile-timer-split.is-split .btn-60m { transition: transform 350ms cubic-bezier(0.34, 1.56, 0.64, 1) 40ms, opacity 250ms ease-out 40ms; }
.cc-tile-timer-split.is-split .btn-custom { font-size: 9px; transition: transform 350ms cubic-bezier(0.34, 1.56, 0.64, 1) 60ms, opacity 250ms ease-out 60ms; }
.cc-tile-timer-split.is-split .btn-center { transition: transform 350ms cubic-bezier(0.34, 1.56, 0.64, 1) 80ms, opacity 250ms ease-out 80ms; }
.cc-tile-timer-split.is-split .btn-custom.is-active { background: rgba(255, 255, 255, 0.22); border-color: rgba(255, 255, 255, 0.45); font-size: 11px; font-weight: 700; }
"""
content += timer_css

with open(filepath, 'w', encoding='utf-8') as f:
    f.write(content)
print("Done")
