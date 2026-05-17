// WeChat Markdown AI 渲染助手 - Content Script v10

(function () {
  'use strict';

  var STORAGE_KEY = 'wechat-md-ai-render-config';
  var DEFAULT_PROMPT = '你是一位专业的Markdown格式化专家。你的任务是将用户提供的原始文本转换为规范、美观的Markdown格式。\n\n要求：\n1. 保持原文内容和语义不变\n2. 添加或修正Markdown语法格式（标题、列表、代码块、引用、表格等）\n3. 确保语法正确且符合Markdown最佳实践\n4. 适当添加段落分隔，提高可读性\n5. 如果原文已经是规范的Markdown格式，保持不变\n6. 不要添加任何解释或注释，只输出渲染后的Markdown内容\n7. 不要使用HTML标签，只使用纯Markdown语法';

  // ---------- 撤销/还原 状态 ----------
  var undoState = {
    originalText: null,   // AI 渲染前的原文
    renderedText: null,   // AI 渲染后的结果
    undoBtn: null,        // ↩️ 撤销按钮
    redoBtn: null         // ↪️ 还原按钮
  };

  function saveBeforeRender(text) {
    undoState.originalText = text;
    undoState.renderedText = null;
    updateUndoRedoButtons();
  }

  function saveAfterRender(text) {
    undoState.renderedText = text;
    updateUndoRedoButtons();
  }

  function updateUndoRedoButtons() {
    if (undoState.undoBtn) {
      undoState.undoBtn.disabled = !undoState.originalText;
      undoState.undoBtn.style.opacity = undoState.originalText ? '1' : '0.4';
      undoState.undoBtn.style.cursor = undoState.originalText ? 'pointer' : 'not-allowed';
    }
    if (undoState.redoBtn) {
      undoState.redoBtn.disabled = !undoState.renderedText || !undoState.originalText;
      undoState.redoBtn.style.opacity = (undoState.renderedText && undoState.originalText) ? '1' : '0.4';
      undoState.redoBtn.style.cursor = (undoState.renderedText && undoState.originalText) ? 'pointer' : 'not-allowed';
    }
  }

  function handleUndo() {
    if (!undoState.originalText) return;
    cmGetValue().then(function (current) {
      // 如果当前内容是渲染后的，就撤销回原文
      if (undoState.renderedText && current === undoState.renderedText) {
        return cmSetValue(undoState.originalText);
      }
      // 否则也强制写入原文
      return cmSetValue(undoState.originalText);
    }).then(function () {
      showToast('↩️ 已撤销，恢复到原始内容', 'success');
    }).catch(function (e) {
      showToast('撤销失败: ' + e.message, 'error');
    });
  }

  function handleRedo() {
    if (!undoState.renderedText || !undoState.originalText) return;
    cmGetValue().then(function (current) {
      // 如果当前内容是原文，就还原回渲染结果
      if (current === undoState.originalText) {
        return cmSetValue(undoState.renderedText);
      }
      // 否则也强制写入渲染结果
      return cmSetValue(undoState.renderedText);
    }).then(function () {
      showToast('↪️ 已还原 AI 渲染结果', 'success');
    }).catch(function (e) {
      showToast('还原失败: ' + e.message, 'error');
    });
  }

  // ---------- CodeMirror 操作 ----------
  function cmGetValue() {
    return new Promise(function (resolve, reject) {
      chrome.runtime.sendMessage({ type: 'AI_RENDER_CM_OP', action: 'getValue' }, function (resp) {
        if (chrome.runtime.lastError) { reject(new Error(chrome.runtime.lastError.message)); return; }
        if (!resp) { reject(new Error('未响应')); return; }
        if (resp.ok) resolve(resp.value);
        else reject(new Error(resp.error));
      });
    });
  }

  function cmSetValue(text) {
    return new Promise(function (resolve, reject) {
      chrome.runtime.sendMessage({ type: 'AI_RENDER_CM_OP', action: 'setValue', text: text }, function (resp) {
        if (chrome.runtime.lastError) { reject(new Error(chrome.runtime.lastError.message)); return; }
        if (!resp) { reject(new Error('未响应')); return; }
        if (resp.ok) resolve(true);
        else reject(new Error(resp.error));
      });
    });
  }

  // ---------- 工具 ----------
  function getConfig() {
    try { return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {}; }
    catch (e) { return {}; }
  }
  function saveConfig(c) { localStorage.setItem(STORAGE_KEY, JSON.stringify(c)); }
  function getPrompt() { return getConfig().prompt || DEFAULT_PROMPT; }

  function showToast(msg, type, duration) {
    if (!document.body) return;
    var el = document.createElement('div');
    el.textContent = msg;
    var bg = type === 'success' ? '#12b76a' : type === 'error' ? '#d92d20' : '#344054';
    el.style.cssText = 'position:fixed;top:20px;right:20px;z-index:10001;padding:10px 18px;border-radius:8px;font-size:13px;font-family:sans-serif;color:#fff;box-shadow:0 4px 16px rgba(0,0,0,.15);background:' + bg + ';cursor:pointer;';
    el.title = '点击关闭';
    el.onclick = function () { try { el.remove(); } catch (e) {} };
    document.body.appendChild(el);
    setTimeout(function () { try { el.remove(); } catch (e) {} }, duration || 3000);
  }

  // ---------- 浮窗 ----------
  var floatEl = null;
  var floatTitleEl = null;
  var floatStatusEl = null;
  var floatContentEl = null;
  var floatMinBtn = null;
  var floatCollapsed = false;

  function createFloat() {
    removeFloat();
    floatCollapsed = false;

    floatEl = document.createElement('div');
    floatEl.id = 'ai-render-float';
    floatEl.style.cssText = 'position:fixed;bottom:20px;right:20px;z-index:10001;width:420px;background:#1a1a2e;color:#e0e0e0;border-radius:12px;box-shadow:0 8px 32px rgba(0,0,0,.4);font-family:monospace;font-size:12px;transition:all 0.2s;';

    var header = document.createElement('div');
    header.style.cssText = 'display:flex;justify-content:space-between;align-items:center;padding:8px 14px;background:#16213e;border-radius:12px 12px 0 0;cursor:pointer;';

    var titleArea = document.createElement('div');
    titleArea.style.cssText = 'display:flex;align-items:center;gap:8px;';

    floatTitleEl = document.createElement('span');
    floatTitleEl.textContent = '✨ AI 渲染中...';
    floatTitleEl.style.cssText = 'color:#7c5cfc;font-weight:bold;';
    titleArea.appendChild(floatTitleEl);

    var charCount = document.createElement('span');
    charCount.id = 'ai-render-float-count';
    charCount.style.cssText = 'color:#888;font-size:11px;';
    titleArea.appendChild(charCount);

    header.appendChild(titleArea);

    var btnArea = document.createElement('div');
    btnArea.style.cssText = 'display:flex;gap:8px;align-items:center;';

    floatMinBtn = document.createElement('span');
    floatMinBtn.textContent = '─';
    floatMinBtn.style.cssText = 'cursor:pointer;color:#999;font-size:14px;padding:2px 4px;border-radius:4px;';
    floatMinBtn.title = '最小化';
    floatMinBtn.onclick = function (e) { e.stopPropagation(); toggleMinimize(); };
    btnArea.appendChild(floatMinBtn);

    var closeBtn = document.createElement('span');
    closeBtn.textContent = '✕';
    closeBtn.style.cssText = 'cursor:pointer;color:#999;font-size:14px;padding:2px 4px;border-radius:4px;';
    closeBtn.title = '关闭';
    closeBtn.onclick = function (e) { e.stopPropagation(); removeFloat(); };
    btnArea.appendChild(closeBtn);

    header.appendChild(btnArea);
    floatEl.appendChild(header);

    floatStatusEl = document.createElement('div');
    floatStatusEl.className = 'ai-float-body';
    floatStatusEl.style.cssText = 'padding:6px 14px;font-size:11px;color:#aaa;border-top:1px solid #222;';
    floatStatusEl.textContent = '正在连接 AI...';
    floatEl.appendChild(floatStatusEl);

    var progressWrap = document.createElement('div');
    progressWrap.className = 'ai-float-body';
    progressWrap.style.cssText = 'height:3px;background:#222;';
    var progressBar = document.createElement('div');
    progressBar.id = 'ai-render-float-progress';
    progressBar.style.cssText = 'height:100%;width:0%;background:linear-gradient(90deg,#7c5cfc,#b07cff);transition:width 0.3s;border-radius:2px;';
    progressWrap.appendChild(progressBar);
    floatEl.appendChild(progressWrap);

    floatContentEl = document.createElement('div');
    floatContentEl.className = 'ai-float-body';
    floatContentEl.style.cssText = 'padding:10px 14px;max-height:200px;overflow-y:auto;font-size:11px;color:#aaa;line-height:1.5;white-space:pre-wrap;word-break:break-all;border-top:1px solid #222;';
    floatContentEl.textContent = '';
    floatEl.appendChild(floatContentEl);

    document.body.appendChild(floatEl);
  }

  function toggleMinimize() {
    floatCollapsed = !floatCollapsed;
    if (!floatEl) return;
    var bodyParts = floatEl.querySelectorAll('.ai-float-body');
    if (floatCollapsed) {
      bodyParts.forEach(function (el) { el.style.display = 'none'; });
      floatEl.style.width = '280px';
      floatMinBtn.textContent = '□';
      floatMinBtn.title = '展开';
    } else {
      bodyParts.forEach(function (el) { el.style.display = ''; });
      floatEl.style.width = '420px';
      floatMinBtn.textContent = '─';
      floatMinBtn.title = '最小化';
    }
  }

  var pendingUpdate = null;
  var updateTimer = null;

  function scheduleUpdate(text, charCount) {
    pendingUpdate = { text: text, count: charCount };
    if (!updateTimer) {
      updateTimer = requestAnimationFrame(function () {
        updateTimer = null;
        if (!pendingUpdate || !floatContentEl) return;
        var t = pendingUpdate.text;
        var preview = t.length > 500 ? '...（已省略前 ' + (t.length - 500) + ' 字）\n\n' + t.slice(-500) : t;
        floatContentEl.textContent = preview;
        floatContentEl.scrollTop = floatContentEl.scrollHeight;
        var countEl = document.getElementById('ai-render-float-count');
        if (countEl) countEl.textContent = pendingUpdate.count + ' 字';
        var pct = Math.min(100, Math.round(pendingUpdate.count / 40));
        var bar = document.getElementById('ai-render-float-progress');
        if (bar) bar.style.width = pct + '%';
        pendingUpdate = null;
      });
    }
  }

  function updateFloatStatus(text) {
    if (floatStatusEl) floatStatusEl.textContent = text;
  }

  function updateFloatTitle(text) {
    if (floatTitleEl) floatTitleEl.textContent = text;
  }

  function removeFloat() {
    if (updateTimer) { cancelAnimationFrame(updateTimer); updateTimer = null; }
    pendingUpdate = null;
    if (floatEl && floatEl.parentNode) floatEl.parentNode.removeChild(floatEl);
    floatEl = null;
    floatTitleEl = null;
    floatStatusEl = null;
    floatContentEl = null;
    floatMinBtn = null;
    floatCollapsed = false;
  }

  // ---------- 流式渲染 ----------
  function renderWithAIStreaming(text) {
    var cfg = getConfig();
    var base = (cfg.apiUrl || '').replace(/\/+$/, '');
    var key = cfg.apiKey || '';
    var model = cfg.model || '';
    if (!base) throw new Error('请先配置 AI API URL');
    if (!model) throw new Error('请先选择模型');

    var url = base + '/chat/completions';
    var headers = { 'Content-Type': 'application/json' };
    if (key) headers['Authorization'] = 'Bearer ' + key;

    var body = JSON.stringify({
      model: model,
      messages: [
        { role: 'system', content: getPrompt() },
        { role: 'user', content: text }
      ],
      temperature: 0.3,
      stream: true
    });

    return new Promise(function (resolve, reject) {
      var xhr = new XMLHttpRequest();
      xhr.open('POST', url, true);
      Object.keys(headers).forEach(function (k) { xhr.setRequestHeader(k, headers[k]); });
      xhr.timeout = 180000;
      var fullText = '';
      var processedLines = 0;
      var startTime = Date.now();

      xhr.onprogress = function () {
        var lines = xhr.responseText.split('\n');
        for (var i = processedLines; i < lines.length - 1; i++) {
          processedLines++;
          var line = lines[i].trim();
          if (!line.startsWith('data: ')) continue;
          var data = line.slice(6);
          if (data === '[DONE]') continue;
          try {
            var obj = JSON.parse(data);
            var delta = obj.choices && obj.choices[0] && obj.choices[0].delta;
            if (delta && delta.content) fullText += delta.content;
          } catch (e) {}
        }
        var elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
        scheduleUpdate(fullText, fullText.length);
        updateFloatStatus('接收中 · ' + elapsed + 's');
      };

      xhr.onload = function () {
        var allLines = xhr.responseText.split('\n');
        for (var j = processedLines; j < allLines.length; j++) {
          var l = allLines[j].trim();
          if (!l.startsWith('data: ')) continue;
          var d = l.slice(6);
          if (d === '[DONE]') continue;
          try {
            var o = JSON.parse(d);
            var dc = o.choices && o.choices[0] && o.choices[0].delta;
            if (dc && dc.content) fullText += dc.content;
          } catch (e) {}
        }

        if (xhr.status >= 200 && xhr.status < 300) {
          if (fullText) {
            resolve(fullText);
          } else {
            try {
              var result = JSON.parse(xhr.responseText);
              if (result.choices && result.choices[0] && result.choices[0].message) {
                resolve(result.choices[0].message.content.trim());
              } else {
                reject(new Error('返回格式异常'));
              }
            } catch (e) {
              reject(new Error('解析响应失败'));
            }
          }
        } else {
          var errMsg = 'HTTP ' + xhr.status;
          try {
            var errData = JSON.parse(xhr.responseText);
            if (errData.error && errData.error.message) errMsg += ': ' + errData.error.message;
          } catch (e) {}
          reject(new Error(errMsg));
        }
      };

      xhr.onerror = function () { reject(new Error('网络请求失败')); };
      xhr.ontimeout = function () { reject(new Error('请求超时')); };
      xhr.send(body);
    });
  }

  // ---------- 注入工具栏 ----------
  var btnStyle = 'padding:4px 12px;border:1px solid #d0d5dd;border-radius:6px;background:#fff;color:#344054;font-size:13px;cursor:pointer;';
  var btnStylePrimary = 'padding:4px 12px;border:1px solid #7c5cfc;border-radius:6px;background:#7c5cfc;color:#fff;font-size:13px;cursor:pointer;';

  function injectToolbar() {
    if (document.getElementById('ai-render-toolbar')) return true;
    var target = null;
    var header = document.querySelector('header');
    if (header) target = header;
    if (!target) {
      var menubar = document.querySelector('[role="menubar"]');
      if (menubar) target = menubar;
    }
    if (!target) {
      var btns = document.querySelectorAll('button');
      for (var i = 0; i < btns.length; i++) {
        if (btns[i].textContent.trim() === '复制') { target = btns[i].parentElement; break; }
      }
    }
    if (!target) return false;

    var bar = document.createElement('div');
    bar.id = 'ai-render-toolbar';
    bar.style.cssText = 'display:inline-flex;align-items:center;gap:6px;margin-left:8px;font-family:sans-serif;';

    // ✨ AI 渲染
    var btnRender = document.createElement('button');
    btnRender.id = 'ai-render-btn';
    btnRender.textContent = '✨ AI 渲染';
    btnRender.style.cssText = btnStylePrimary;
    btnRender.onclick = handleRender;
    bar.appendChild(btnRender);

    // ↩️ 撤销
    var btnUndo = document.createElement('button');
    btnUndo.id = 'ai-undo-btn';
    btnUndo.textContent = '↩️ 撤销';
    btnUndo.title = '撤销 AI 渲染，恢复到原始内容';
    btnUndo.style.cssText = btnStyle + 'opacity:0.4;cursor:not-allowed;';
    btnUndo.disabled = true;
    btnUndo.onclick = handleUndo;
    bar.appendChild(btnUndo);
    undoState.undoBtn = btnUndo;

    // ↪️ 还原
    var btnRedo = document.createElement('button');
    btnRedo.id = 'ai-redo-btn';
    btnRedo.textContent = '↪️ 还原';
    btnRedo.title = '还原 AI 渲染结果';
    btnRedo.style.cssText = btnStyle + 'opacity:0.4;cursor:not-allowed;';
    btnRedo.disabled = true;
    btnRedo.onclick = handleRedo;
    bar.appendChild(btnRedo);
    undoState.redoBtn = btnRedo;

    // ⚙️ 设置
    var btnSettings = document.createElement('button');
    btnSettings.textContent = '⚙️ 设置';
    btnSettings.style.cssText = btnStyle;
    btnSettings.onclick = togglePanel;
    bar.appendChild(btnSettings);

    target.appendChild(bar);
    updateUndoRedoButtons();
    console.log('[AI渲染] ✅ 工具栏注入成功');
    return true;
  }

  // ---------- 渲染流程 ----------
  function handleRender() {
    var btn = document.getElementById('ai-render-btn');
    if (!btn || btn.disabled) return;
    btn.disabled = true;
    btn.textContent = '⏳ 渲染中...';

    createFloat();
    updateFloatStatus('正在读取编辑器内容...');

    cmGetValue().then(function (text) {
      if (!text || !text.trim()) throw new Error('编辑器内容为空');
      // 保存原文用于撤销
      saveBeforeRender(text);
      updateFloatStatus('已读取 ' + text.length + ' 字符，开始渲染...');
      updateFloatTitle('✨ AI 渲染中...');
      return renderWithAIStreaming(text);
    }).then(function (rendered) {
      // 保存渲染结果用于还原
      saveAfterRender(rendered);
      updateFloatStatus('渲染完成！写入编辑器...');
      updateFloatTitle('✅ 渲染完成');
      var bar = document.getElementById('ai-render-float-progress');
      if (bar) bar.style.width = '100%';
      return cmSetValue(rendered);
    }).then(function () {
      updateFloatStatus('✅ 已写入！点击 ↩️ 可撤销 · 3 秒后关闭');
      showToast('✅ AI 渲染完成！不满意可点 ↩️ 撤销', 'success');
      setTimeout(removeFloat, 3000);
    }).catch(function (e) {
      updateFloatTitle('❌ 失败');
      updateFloatStatus('错误: ' + e.message);
      showToast('❌ 失败: ' + e.message, 'error', 10000);
      console.error('[AI渲染]', e);
    }).then(function () {
      btn.disabled = false;
      btn.textContent = '✨ AI 渲染';
    });
  }

  // ---------- 设置面板 ----------
  var panelState = { models: [] };

  function togglePanel() {
    var ov = document.getElementById('ai-render-overlay');
    var pn = document.getElementById('ai-render-panel');
    if (pn && pn.style.display !== 'none') {
      if (ov) ov.style.display = 'none';
      pn.style.display = 'none';
    } else {
      buildPanel();
      ov = document.getElementById('ai-render-overlay');
      pn = document.getElementById('ai-render-panel');
      if (ov) ov.style.display = 'block';
      if (pn) pn.style.display = 'block';
    }
  }

  function buildPanel() {
    var cfg = getConfig();
    var ov = document.getElementById('ai-render-overlay');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'ai-render-overlay';
      ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,.3);z-index:9999;';
      ov.onclick = togglePanel;
      document.body.appendChild(ov);
    }
    var pn = document.getElementById('ai-render-panel');
    if (!pn) {
      pn = document.createElement('div');
      pn.id = 'ai-render-panel';
      pn.style.cssText = 'position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);z-index:10000;background:#fff;border-radius:12px;box-shadow:0 20px 60px rgba(0,0,0,.25);width:560px;max-height:85vh;overflow-y:auto;padding:24px;font-family:sans-serif;display:none;';
      document.body.appendChild(pn);
    }
    pn.innerHTML = '';

    var h3 = document.createElement('h3');
    h3.textContent = '🤖 AI 渲染设置';
    h3.style.cssText = 'margin:0 0 16px;font-size:16px;font-weight:600;color:#1d2939;';
    pn.appendChild(h3);

    pn.appendChild(makeField('AI API URL', function (wrap) {
      var inp = makeInput('url', cfg.apiUrl || '', 'https://api.openai.com/v1');
      inp.id = 'ai-cfg-url';
      wrap.appendChild(inp);
      wrap.appendChild(makeHint('OpenAI 兼容格式，结尾不需要加 /chat/completions'));
    }));

    pn.appendChild(makeField('API Key', function (wrap) {
      var row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:8px;';
      var inp = makeInput('password', cfg.apiKey || '', 'sk-...');
      inp.id = 'ai-cfg-key';
      inp.style.flex = '1';
      row.appendChild(inp);
      var toggle = document.createElement('button');
      toggle.textContent = '👁';
      toggle.style.cssText = 'padding:4px 8px;border:1px solid #d0d5dd;border-radius:8px;background:#fff;cursor:pointer;';
      toggle.onclick = function () { inp.type = inp.type === 'password' ? 'text' : 'password'; };
      row.appendChild(toggle);
      wrap.appendChild(row);
    }));

    pn.appendChild(makeField('模型', function (wrap) {
      var row = document.createElement('div');
      row.style.cssText = 'display:flex;gap:8px;';
      var inp = makeInput('text', cfg.model || '', '手动输入或点击右侧按钮拉取');
      inp.id = 'ai-cfg-model';
      inp.style.flex = '1';
      row.appendChild(inp);
      var btn = document.createElement('button');
      btn.id = 'ai-fetch-models-btn';
      btn.textContent = '🔄 拉取模型';
      btn.style.cssText = 'padding:4px 12px;border:1px solid #d0d5dd;border-radius:8px;background:#fff;cursor:pointer;white-space:nowrap;';
      btn.onclick = handleFetchModels;
      row.appendChild(btn);
      wrap.appendChild(row);
      if (panelState.models.length > 0) {
        var sel = document.createElement('select');
        sel.id = 'ai-cfg-model-select';
        sel.style.cssText = 'width:100%;padding:8px 12px;border:1px solid #d0d5dd;border-radius:8px;font-size:13px;box-sizing:border-box;margin-top:4px;';
        var opt0 = document.createElement('option');
        opt0.value = ''; opt0.textContent = '-- 选择模型 --';
        sel.appendChild(opt0);
        panelState.models.forEach(function (m) {
          var o = document.createElement('option');
          o.value = m; o.textContent = m;
          if (m === cfg.model) o.selected = true;
          sel.appendChild(o);
        });
        sel.onchange = function () { if (sel.value) inp.value = sel.value; };
        wrap.appendChild(sel);
      }
    }));

    pn.appendChild(makeField('渲染提示词（直接编辑，保存后生效）', function (wrap) {
      var ta = document.createElement('textarea');
      ta.id = 'ai-cfg-prompt';
      ta.style.cssText = 'width:100%;padding:8px 12px;border:1px solid #d0d5dd;border-radius:8px;font-size:12px;font-family:monospace;background:#f9fafb;min-height:160px;resize:vertical;box-sizing:border-box;line-height:1.5;';
      ta.value = cfg.prompt || DEFAULT_PROMPT;
      wrap.appendChild(ta);
      wrap.appendChild(makeHint('这段文字会作为 system prompt 发送给 AI'));
    }));

    var actions = document.createElement('div');
    actions.style.cssText = 'display:flex;justify-content:flex-end;gap:8px;margin-top:16px;padding-top:12px;border-top:1px solid #eaecf0;';
    actions.appendChild(makeBtn('取消', '#fff', '#344054', '#d0d5dd', togglePanel));
    actions.appendChild(makeBtn('恢复默认', '#fff', '#667085', '#d0d5dd', function () {
      var ta = document.getElementById('ai-cfg-prompt');
      if (ta) { ta.value = DEFAULT_PROMPT; showToast('已恢复默认', 'info'); }
    }));
    actions.appendChild(makeBtn('保存设置', '#7c5cfc', '#fff', '#7c5cfc', savePanelConfig));
    pn.appendChild(actions);
  }

  function makeField(l, b) {
    var w = document.createElement('div');
    w.style.cssText = 'margin-bottom:12px;';
    var lb = document.createElement('label');
    lb.textContent = l;
    lb.style.cssText = 'display:block;font-size:13px;font-weight:500;color:#344054;margin-bottom:4px;';
    w.appendChild(lb);
    b(w);
    return w;
  }
  function makeInput(t, v, p) {
    var i = document.createElement('input');
    i.type = t; i.value = v || ''; i.placeholder = p || '';
    i.style.cssText = 'width:100%;padding:8px 12px;border:1px solid #d0d5dd;border-radius:8px;font-size:13px;box-sizing:border-box;';
    return i;
  }
  function makeHint(t) {
    var e = document.createElement('div');
    e.textContent = t;
    e.style.cssText = 'font-size:11px;color:#667085;margin-top:2px;';
    return e;
  }
  function makeBtn(t, bg, c, bd, fn) {
    var b = document.createElement('button');
    b.textContent = t;
    b.style.cssText = 'padding:6px 16px;border-radius:8px;font-size:13px;cursor:pointer;border:1px solid ' + bd + ';background:' + bg + ';color:' + c + ';';
    b.onclick = fn;
    return b;
  }

  function handleFetchModels() {
    var cfg = getConfig();
    var u = document.getElementById('ai-cfg-url');
    var k = document.getElementById('ai-cfg-key');
    if (u) cfg.apiUrl = u.value.trim();
    if (k) cfg.apiKey = k.value.trim();
    saveConfig(cfg);
    var btn = document.getElementById('ai-fetch-models-btn');
    if (btn) { btn.disabled = true; btn.textContent = '⏳ 拉取中...'; }
    fetchModels().then(function (m) {
      panelState.models = m;
      buildPanel();
      var ov = document.getElementById('ai-render-overlay');
      var pn = document.getElementById('ai-render-panel');
      if (ov) ov.style.display = 'block';
      if (pn) pn.style.display = 'block';
    }).catch(function () {}).then(function () {
      if (btn) { btn.disabled = false; btn.textContent = '🔄 拉取模型'; }
    });
  }

  function fetchModels() {
    var cfg = getConfig();
    var base = (cfg.apiUrl || '').replace(/\/+$/, '');
    var key = cfg.apiKey || '';
    if (!base) { showToast('请先配置 API URL', 'error'); return Promise.reject(); }
    var h = {}; if (key) h['Authorization'] = 'Bearer ' + key;
    showToast('拉取模型列表...', 'info');
    return new Promise(function (ok, fail) {
      var x = new XMLHttpRequest();
      x.open('GET', base + '/models', true);
      Object.keys(h).forEach(function (k) { x.setRequestHeader(k, h[k]); });
      x.timeout = 15000;
      x.onload = function () {
        if (x.status >= 200 && x.status < 300) {
          var models = (JSON.parse(x.responseText).data || []).map(function (m) { return m.id; }).sort();
          showToast('拉取到 ' + models.length + ' 个模型', 'success');
          ok(models);
        } else fail(new Error('HTTP ' + x.status));
      };
      x.onerror = function () { fail(new Error('网络错误')); };
      x.ontimeout = function () { fail(new Error('超时')); };
      x.send();
    });
  }

  function savePanelConfig() {
    var cfg = getConfig();
    var u = document.getElementById('ai-cfg-url');
    var k = document.getElementById('ai-cfg-key');
    var m = document.getElementById('ai-cfg-model');
    var p = document.getElementById('ai-cfg-prompt');
    if (u) cfg.apiUrl = u.value.trim();
    if (k) cfg.apiKey = k.value.trim();
    if (m) cfg.model = m.value.trim();
    if (p) cfg.prompt = p.value;
    saveConfig(cfg);
    showToast('✅ 已保存', 'success');
    togglePanel();
  }

  // ==================== 初始化 ====================
  var initDone = false;
  function tryInit() {
    if (initDone) return true;
    if (injectToolbar()) { initDone = true; console.log('[AI渲染] ✨ v10'); return true; }
    return false;
  }
  if (tryInit()) return;
  document.addEventListener('DOMContentLoaded', function () {
    if (initDone) return;
    setTimeout(function () {
      if (tryInit()) return;
      var obs = new MutationObserver(function () { if (tryInit()) obs.disconnect(); });
      obs.observe(document.body || document.documentElement, { childList: true, subtree: true });
      var n = 0;
      var t = setInterval(function () { n++; if (tryInit() || n > 60) { clearInterval(t); } }, 500);
    }, 500);
  });
  window.addEventListener('load', function () { if (!initDone) setTimeout(tryInit, 300); });
  console.log('[AI渲染] v10 启动');
})();
