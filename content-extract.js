(() => {
  const meta = document.querySelector('meta[name="description"]');
  const metaDesc = meta ? meta.getAttribute('content') || '' : '';

  const h1 = document.querySelector('h1');
  const heading = h1 ? h1.innerText.trim() : '';

  // 提取正文：移除脚本、样式、导航等干扰元素
  const clone = document.body.cloneNode(true);
  clone.querySelectorAll('script, style, nav, header, footer, aside, iframe, noscript').forEach(el => el.remove());
  const bodyText = clone.innerText.replace(/\s+/g, ' ').trim().slice(0, 800);

  return { metaDesc, heading, bodyText };
})();
