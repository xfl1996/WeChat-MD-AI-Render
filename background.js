// background.js - Service Worker v5

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.type !== 'AI_RENDER_CM_OP') return;

  if (!sender || !sender.tab || !sender.tab.id) {
    sendResponse({ ok: false, error: '无法获取当前标签页' });
    return true;
  }

  const tabId = sender.tab.id;

  if (message.action === 'getValue') {
    chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: function() {
        var el = document.querySelector('.codeMirror-wrapper .CodeMirror');
        var cm = (el && el.CodeMirror) ? el.CodeMirror : null;
        if (!cm) {
          var all = document.querySelectorAll('.CodeMirror');
          for (var i = 0; i < all.length; i++) { if (all[i].CodeMirror) { cm = all[i].CodeMirror; break; } }
        }
        if (!cm) return { ok: false, error: '找不到编辑器' };
        return { ok: true, value: cm.getValue() };
      }
    }).then(r => {
      sendResponse(r && r[0] && r[0].result ? r[0].result : { ok: false, error: '无结果' });
    }).catch(e => sendResponse({ ok: false, error: e.message }));
  } else if (message.action === 'setValue') {
    const text = message.text;
    // args 必须是数组
    chrome.scripting.executeScript({
      target: { tabId },
      world: 'MAIN',
      func: function(txt) {
        var el = document.querySelector('.codeMirror-wrapper .CodeMirror');
        var cm = (el && el.CodeMirror) ? el.CodeMirror : null;
        if (!cm) {
          var all = document.querySelectorAll('.CodeMirror');
          for (var i = 0; i < all.length; i++) { if (all[i].CodeMirror) { cm = all[i].CodeMirror; break; } }
        }
        if (!cm) return { ok: false, error: '找不到编辑器' };
        cm.setValue(txt);
        return { ok: true };
      },
      args: [text]  // 必须是数组
    }).then(r => {
      sendResponse(r && r[0] && r[0].result ? r[0].result : { ok: false, error: '写入无结果' });
    }).catch(e => sendResponse({ ok: false, error: e.message }));
  } else {
    sendResponse({ ok: false, error: '未知操作' });
  }

  return true;
});
