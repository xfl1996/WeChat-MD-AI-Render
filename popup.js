// Popup script for settings
(function () {
  var STORAGE_KEY = 'wechat-md-ai-render-config';

  function getConfig() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; }
    catch (e) { return {}; }
  }

  function saveConfig(cfg) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cfg));
  }

  function showStatus(msg, ok) {
    var el = document.getElementById('status');
    el.textContent = msg;
    el.className = 'status show ' + (ok ? 'ok' : 'err');
    setTimeout(function () { el.className = 'status'; }, 3000);
  }

  // Load saved config
  var cfg = getConfig();
  document.getElementById('url').value = cfg.apiUrl || '';
  document.getElementById('key').value = cfg.apiKey || '';
  document.getElementById('model').value = cfg.model || '';
  document.getElementById('promptUrl').value = cfg.promptUrl || '';

  // Toggle key visibility
  document.getElementById('toggleKey').addEventListener('click', function () {
    var el = document.getElementById('key');
    el.type = el.type === 'password' ? 'text' : 'password';
  });

  // Fetch models
  document.getElementById('fetchModels').addEventListener('click', function () {
    var baseUrl = document.getElementById('url').value.trim().replace(/\/+$/, '');
    var apiKey = document.getElementById('key').value.trim();
    if (!baseUrl) { showStatus('请先填写 API URL', false); return; }

    var btn = document.getElementById('fetchModels');
    btn.textContent = '⏳ 拉取中...';
    btn.disabled = true;

    var headers = {};
    if (apiKey) headers['Authorization'] = 'Bearer ' + apiKey;

    var xhr = new XMLHttpRequest();
    xhr.open('GET', baseUrl + '/models', true);
    Object.keys(headers).forEach(function (k) { xhr.setRequestHeader(k, headers[k]); });
    xhr.timeout = 15000;
    xhr.onload = function () {
      btn.textContent = '🔄 拉取';
      btn.disabled = false;
      if (xhr.status >= 200 && xhr.status < 300) {
        var data = JSON.parse(xhr.responseText);
        var models = (data.data || []).map(function (m) { return m.id; }).sort();
        var select = document.getElementById('modelSelect');
        select.innerHTML = '<option value="">-- 选择模型 --</option>' +
          models.map(function (m) {
            var sel = m === document.getElementById('model').value ? ' selected' : '';
            return '<option value="' + m + '"' + sel + '>' + m + '</option>';
          }).join('');
        select.style.display = 'block';
        showStatus('拉取到 ' + models.length + ' 个模型', true);
      } else {
        showStatus('拉取失败: HTTP ' + xhr.status, false);
      }
    };
    xhr.onerror = function () {
      btn.textContent = '🔄 拉取';
      btn.disabled = false;
      showStatus('网络请求失败', false);
    };
    xhr.ontimeout = function () {
      btn.textContent = '🔄 拉取';
      btn.disabled = false;
      showStatus('请求超时', false);
    };
    xhr.send();
  });

  // Model select
  document.getElementById('modelSelect').addEventListener('change', function () {
    var val = this.value;
    if (val) document.getElementById('model').value = val;
  });

  // Save
  document.getElementById('save').addEventListener('click', function () {
    var cfg = {
      apiUrl: document.getElementById('url').value.trim(),
      apiKey: document.getElementById('key').value.trim(),
      model: document.getElementById('model').value.trim(),
      promptUrl: document.getElementById('promptUrl').value.trim()
    };
    saveConfig(cfg);
    showStatus('✅ 设置已保存', true);
  });
})();
