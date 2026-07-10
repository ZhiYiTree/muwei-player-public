// IPC bridge
function postIpc(msg) {
  if (window.ipc && window.ipc.postMessage) {
    window.ipc.postMessage(JSON.stringify(msg));
  }
}

// Page navigation
function showPage(id) {
  document.querySelectorAll('.page').forEach(function(p) { p.classList.remove('active'); });
  var el = document.getElementById('page-' + id);
  if (el) {
    el.classList.add('active');
    el.style.animation = 'none';
    el.offsetHeight;
    el.style.animation = '';
  }
}

// Config init
var cfg = window.__lumiConfig || {};
var currentInstallDir = cfg.installDir || '';

(function init() {
  var verEl = document.getElementById('verText');
  if (verEl) verEl.textContent = cfg.version || '';
  var pathEl = document.getElementById('installPath');
  if (pathEl) {
    pathEl.textContent = currentInstallDir;
    pathEl.dataset.path = currentInstallDir;
  }
})();

// ── Install flow ──
function quickInstall() {
  // 立即安装 → 直接写入默认目录
  showPage('installing');
  startInstalling(currentInstallDir);
}

function customInstall() {
  // 自定义安装 → 先让用户选目录
  showPage('custom-path');
  // 刷新路径显示
  var pathEl = document.getElementById('installPath');
  if (pathEl) {
    pathEl.textContent = currentInstallDir;
    pathEl.dataset.path = currentInstallDir;
  }
}

function browsePath() {
  postIpc({ cmd: 'browse' });
}

function confirmCustomInstall() {
  var pathEl = document.getElementById('installPath');
  var dir = (pathEl && pathEl.dataset.path) || currentInstallDir;
  currentInstallDir = dir;
  showPage('installing');
  startInstalling(dir);
}

function startInstalling(dir) {
  // 显示安装路径
  var ip = document.getElementById('installingPath');
  if (ip) ip.textContent = dir;

  // 动画进度条（安装完成后跳到 100%）
  var pct = 0;
  var fill = document.getElementById('progressFill');
  var txt = document.getElementById('progressText');
  var iv = setInterval(function() {
    if (pct < 90) {
      var delta = pct < 35 ? (2 + Math.random() * 5) :
                  pct < 70 ? (1 + Math.random() * 2.5) :
                  (0.3 + Math.random() * 1.2);
      pct = Math.min(pct + delta, 90);
      if (fill) fill.style.width = pct + '%';
      if (txt) txt.textContent = Math.round(pct) + '%';
    }
  }, 80);

  // 保存 interval id 以便完成时清理
  window._installInterval = iv;

  // 触发真实安装
  postIpc({ cmd: 'install', dir: dir });
}

// 安装完成后由 Rust 端通过 evaluate_script 调用
function onInstallDone() {
  if (window._installInterval) {
    clearInterval(window._installInterval);
  }
  var fill = document.getElementById('progressFill');
  var txt = document.getElementById('progressText');
  if (fill) fill.style.width = '100%';
  if (txt) txt.textContent = '100%';
  setTimeout(function() { showPage('complete'); }, 500);
}

function onInstallFailed(msg) {
  if (window._installInterval) {
    clearInterval(window._installInterval);
  }
  var em = document.getElementById('errorMsg');
  if (em && msg) em.textContent = msg;
  showPage('error');
}

function launchApp() {
  postIpc({ cmd: 'launch' });
}

// ── Window controls ──
function closeWin() {
  postIpc({ cmd: 'close' });
}
function minimize() {
  postIpc({ cmd: 'minimize' });
}
