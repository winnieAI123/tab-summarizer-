# Tab Summarizer 🗂️

一键总结所有打开的浏览器标签页，基于 DeepSeek API 生成中文摘要。

## ✨ 功能特点

- **一键总结** — 点击插件图标，自动提取所有标签页内容并生成简洁摘要
- **域名分组** — 按网站域名自动分组展示，一目了然
- **快速操作** — 支持跳转到指定标签页或直接关闭
- **批量处理** — 自动分批调用 API，支持大量标签页
- **安全存储** — API Key 存储在本地 Chrome Storage，不上传不泄漏

## 📦 安装

1. 下载或 clone 本仓库
2. 打开 Chrome，进入 `chrome://extensions/`
3. 开启右上角**开发者模式**
4. 点击**加载已解压的扩展程序**，选择本项目文件夹

## ⚙️ 使用

1. 点击插件图标打开总结面板
2. 首次使用，点击右上角 ⚙ 设置你的 [DeepSeek API Key](https://platform.deepseek.com/)
3. 插件会自动提取所有标签页内容并生成中文摘要

## 🛠️ 技术栈

- Chrome Extension Manifest V3
- DeepSeek Chat API
- Vanilla JavaScript + CSS

## 📄 License

MIT
