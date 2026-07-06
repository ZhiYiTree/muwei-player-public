local mp = require "mp"
local utils = require "mp.utils"

local output = os.getenv("LUMI_P13_MPV_RESULT")
local duration = tonumber(os.getenv("LUMI_P13_DURATION")) or 60
local written = false
local samples = {}

local function value(name)
    return mp.get_property_native(name)
end

local function sample(at)
    samples[#samples + 1] = {
        at = at,
        position = value("time-pos"),
        displayFps = value("display-fps"),
        containerFps = value("container-fps"),
        estimatedVfFps = value("estimated-vf-fps"),
        voConfigured = value("vo-configured"),
        vo = value("current-vo"),
        gpuContext = value("current-gpu-context"),
        hwdecCurrent = value("hwdec-current"),
        videoCodec = value("video-codec"),
        videoParams = value("video-params"),
        frameDropCount = value("frame-drop-count") or 0,
        decoderFrameDropCount = value("decoder-frame-drop-count") or 0,
        mistimedFrameCount = value("mistimed-frame-count") or 0,
        avsync = value("avsync"),
        bitrate = value("video-bitrate"),
        videoSync = value("video-sync"),
        interpolation = value("interpolation"),
    }
end

local function write_result(reason)
    if written or not output then return end
    written = true
    local file = io.open(output, "w")
    if not file then return end
    file:write(utils.format_json({
        reason = reason,
        mpvVersion = value("mpv-version"),
        samples = samples,
    }))
    file:close()
end

mp.register_event("file-loaded", function()
    for _, at in ipairs({ 10, 30, 60 }) do
        if at <= duration then
            mp.add_timeout(at, function() sample(at) end)
        end
    end
    mp.add_timeout(duration + 1, function()
        write_result("completed")
        mp.commandv("quit")
    end)
end)

mp.register_event("shutdown", function()
    write_result("shutdown")
end)
