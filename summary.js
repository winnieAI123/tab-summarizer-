const DEFAULT_API_KEY = '';
const API_URL = 'https://api.deepseek.com/chat/completions';
const MODEL = 'deepseek-chat';

const $ = (sel) => document.querySelector(sel);
const statusText = $('#statusText');
const statusBar = $('#statusBar');
const contentEl = $('#content');
const statsEl = $('#stats');

// ---- API Key 管理 ----
$('#toggleSettings').addEventListener('click', () => {
  $('#settingsPanel').classList.toggle('hidden');
});

$('#saveKey').addEventListener('click', async () => {
  const key = $('#apiKeyInput').value.trim();
  if (key) {
    await chrome.storage.local.set({ apiKey: key });
    $('#settingsPanel').classList.add('hidden');
  }
});

async function getApiKey() {
  const data = await chrome.storage.local.get('apiKey');
  return data.apiKey || DEFAULT_API_KEY;
}

// ---- 初始化加载 API Key ----
(async () => {
  const key = await getApiKey();
  $('#apiKeyInput').value = key;
})();

// ---- 工具函数 ----
function getDomain(url) {
  try {
    return new URL(url).hostname.replace(/^www\./, '');
  } catch {
    return 'other';
  }
}

function isSpecialTab(tab) {
  const url = tab.url || '';
  return (
    url.startsWith('chrome://') ||
    url.startsWith('chrome-extension://') ||
    url.startsWith('edge://') ||
    url.startsWith('about:') ||
    url.startsWith('devtools://') ||
    url === '' ||
    !url
  );
}

// ---- 提取页面内容 ----
async function extractContent(tabId) {
  try {
    const results = await chrome.scripting.executeScript({
      target: { tabId },
      files: ['content-extract.js'],
    });
    return results[0]?.result || null;
  } catch {
    return null;
  }
}

// ---- 调用 DeepSeek API ----
async function summarizeTabs(tabsData) {
  const apiKey = await getApiKey();

  const tabList = tabsData.map((t) => ({
    id: t.id,
    title: t.title,
    url: t.url,
    content: t.extracted
      ? [t.extracted.heading, t.extracted.metaDesc, t.extracted.bodyText]
          .filter(Boolean)
          .join(' | ')
          .slice(0, 600)
      : '无法提取内容',
  }));

  const userMessage = `请为以下每个浏览器标签页生成简洁的中文摘要（每个1-2句话），帮助用户快速了解每个页面的核心内容。

返回严格的 JSON 数组格式，每个元素包含 "id"(数字) 和 "summary"(字符串)。不要输出任何其他内容。

标签页数据：
${JSON.stringify(tabList, null, 2)}`;

  const response = await fetch(API_URL, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: MODEL,
      messages: [
        {
          role: 'system',
          content:
            '你是一个标签页摘要助手。用户会给你一组浏览器标签页的信息，请为每个页面生成简洁的中文摘要。只返回 JSON 数组，不要有其他文字。',
        },
        { role: 'user', content: userMessage },
      ],
      temperature: 0.3,
    }),
  });

  if (!response.ok) {
    throw new Error(`API 请求失败: ${response.status}`);
  }

  const data = await response.json();
  const text = data.choices[0].message.content.trim();

  // 提取 JSON（兼容 markdown code block 包裹）
  const jsonMatch = text.match(/\[[\s\S]*\]/);
  if (!jsonMatch) throw new Error('API 返回格式异常');

  return JSON.parse(jsonMatch[0]);
}

// ---- 渲染 ----
function renderGroups(groups, summaryMap) {
  contentEl.innerHTML = '';

  const sortedDomains = Object.keys(groups).sort((a, b) => {
    return groups[b].length - groups[a].length;
  });

  for (const domain of sortedDomains) {
    const tabs = groups[domain];
    const groupEl = document.createElement('div');
    groupEl.className = 'domain-group';

    groupEl.innerHTML = `
      <div class="domain-header">
        ${domain}
        <span class="domain-count">${tabs.length} 个标签页</span>
      </div>
    `;

    for (const tab of tabs) {
      const card = document.createElement('div');
      card.className = 'tab-card';
      card.dataset.tabId = tab.id;

      const special = isSpecialTab(tab);
      const summary = summaryMap.get(tab.id);
      let summaryHtml;

      if (special) {
        summaryHtml = `<div class="tab-summary special">系统页面</div>`;
      } else if (summary) {
        summaryHtml = `<div class="tab-summary">${summary}</div>`;
      } else {
        summaryHtml = `<div class="tab-summary loading">正在生成摘要...</div>`;
      }

      card.innerHTML = `
        <div class="tab-actions">
          <button class="btn-action jump" title="跳转到此标签页">↗</button>
          <button class="btn-action close" title="关闭此标签页">×</button>
        </div>
        <div class="tab-title">${escapeHtml(tab.title || '无标题')}</div>
        <div class="tab-url">${escapeHtml(tab.url || '')}</div>
        ${summaryHtml}
      `;

      // 跳转
      card.querySelector('.jump').addEventListener('click', () => {
        chrome.tabs.update(tab.id, { active: true });
        chrome.windows.update(tab.windowId, { focused: true });
      });

      // 标题也可点击跳转
      card.querySelector('.tab-title').addEventListener('click', () => {
        chrome.tabs.update(tab.id, { active: true });
        chrome.windows.update(tab.windowId, { focused: true });
      });

      // 关闭
      card.querySelector('.close').addEventListener('click', async () => {
        await chrome.tabs.remove(tab.id);
        card.style.transition = 'opacity 0.3s, max-height 0.3s';
        card.style.opacity = '0';
        card.style.maxHeight = '0';
        card.style.overflow = 'hidden';
        card.style.marginBottom = '0';
        card.style.paddingTop = '0';
        card.style.paddingBottom = '0';
        setTimeout(() => card.remove(), 300);

        // 更新计数
        const remaining = groupEl.querySelectorAll('.tab-card');
        if (remaining.length === 0) {
          groupEl.remove();
        } else {
          groupEl.querySelector('.domain-count').textContent = `${remaining.length} 个标签页`;
        }
        updateStats();
      });

      groupEl.appendChild(card);
    }

    contentEl.appendChild(groupEl);
  }
}

function updateStats() {
  const cards = document.querySelectorAll('.tab-card');
  const groups = document.querySelectorAll('.domain-group');
  statsEl.textContent = `${cards.length} 个标签页 · ${groups.length} 个网站`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

function setStatus(text) {
  statusText.textContent = text;
}

function hideStatus() {
  statusBar.classList.add('done');
}

function updateSummaries(summaryMap) {
  document.querySelectorAll('.tab-card').forEach((card) => {
    const tabId = parseInt(card.dataset.tabId);
    const summary = summaryMap.get(tabId);
    if (summary) {
      const el = card.querySelector('.tab-summary.loading');
      if (el) {
        el.textContent = summary;
        el.classList.remove('loading');
      }
    }
  });
}

// ---- 主流程 ----
async function main() {
  // 1. 获取所有标签页
  const allTabs = await chrome.tabs.query({});
  // 排除当前 summary 页面自身
  const currentTab = await chrome.tabs.getCurrent();
  const tabs = allTabs.filter((t) => t.id !== currentTab.id);

  // 2. 按域名分组
  const groups = {};
  for (const tab of tabs) {
    const domain = getDomain(tab.url);
    if (!groups[domain]) groups[domain] = [];
    groups[domain].push(tab);
  }

  // 3. 先渲染骨架（无摘要）
  const summaryMap = new Map();
  renderGroups(groups, summaryMap);
  updateStats();

  // 4. 检查 API Key
  const apiKey = await getApiKey();
  if (!apiKey) {
    setStatus('请先在右上角 ⚙ 中设置 DeepSeek API Key');
    $('#settingsPanel').classList.remove('hidden');
    return;
  }

  // 5. 提取内容
  setStatus('正在提取各页面内容...');
  const normalTabs = tabs.filter((t) => !isSpecialTab(t));

  const extractResults = await Promise.allSettled(
    normalTabs.map(async (tab) => {
      const extracted = await extractContent(tab.id);
      return { id: tab.id, extracted };
    })
  );

  const tabsWithContent = extractResults
    .filter((r) => r.status === 'fulfilled')
    .map((r) => r.value);

  if (tabsWithContent.length === 0) {
    setStatus('没有可提取内容的标签页');
    setTimeout(hideStatus, 2000);
    return;
  }

  // 5. 分批调用 API（每批最多 15 个）
  setStatus(`正在生成摘要 (0/${tabsWithContent.length})...`);
  const BATCH_SIZE = 15;

  for (let i = 0; i < tabsWithContent.length; i += BATCH_SIZE) {
    const batch = tabsWithContent.slice(i, i + BATCH_SIZE);

    try {
      const results = await summarizeTabs(batch);
      for (const item of results) {
        summaryMap.set(item.id, item.summary);
      }
      updateSummaries(summaryMap);
    } catch (err) {
      console.error('API 调用失败:', err);
      for (const t of batch) {
        summaryMap.set(t.id, `摘要生成失败: ${err.message}`);
      }
      updateSummaries(summaryMap);
    }

    const done = Math.min(i + BATCH_SIZE, tabsWithContent.length);
    setStatus(`正在生成摘要 (${done}/${tabsWithContent.length})...`);
  }

  setStatus('全部完成');
  setTimeout(hideStatus, 1500);
}

main();
