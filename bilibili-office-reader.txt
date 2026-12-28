// ==UserScript==
// @name              Bilibili Office Reader
// @name:zh-CN        Bilibili 办公室阅读器
// @namespace         https://github.com/Hedwynnn/bilibili-office-reader
// @version           1.3.1
// @description       Read Bilibili posts, articles and comments in a quiet text feed with local search and custom groups.
// @description:zh-CN 把 B 站动态整理成安静的文字列表，支持分组筛选、本地搜索、展开文章、侧栏评论和空闲检查。
// @author            Hedwynnn
// @license           MIT
// @homepageURL       https://github.com/Hedwynnn/bilibili-office-reader
// @supportURL        https://github.com/Hedwynnn/bilibili-office-reader/issues
// @match             https://t.bilibili.com/*
// @grant             GM_getValue
// @grant             GM_setValue
// @grant             GM_registerMenuCommand
// @grant             GM_notification
// @grant             GM_xmlhttpRequest
// @connect           api.bilibili.com
// @connect           www.bilibili.com
// @run-at            document-idle
// @noframes
// ==/UserScript==

(() => {
  'use strict';

  const READER_CSS = `
  :host {
    --ink: #202c2a;
    --muted: #596b68;
    --accent: #116858;
    --soft: #e1efea;
    --surface: #f5f7f6;
    --line: #e1e7e5;
    --paper: clamp(848px, 100vw - 598px, 918px);
    --rail: 208px;
    --gap: 28px;
    --wrap: calc(var(--paper) + var(--rail) + var(--gap));
    --gutter: 28px;
  }
  *, *::before, *::after { box-sizing: border-box; }
  [hidden], :empty:is(.prose, #toast, [role="alert"]) { display: none !important; }
  #app, #modal, #toast {
    color: var(--ink);
    font: 14px/1.55 "Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif;
    color-scheme: light;
    text-align: left;
    -webkit-font-smoothing: antialiased;
    -webkit-tap-highlight-color: transparent;
    overflow-wrap: anywhere;
    font-variant-numeric: tabular-nums;
  }
  #app {
    display: flex;
    flex-direction: column;
    height: 100%;
    padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
    background: var(--surface);
  }
  h1, h2, h3, p { margin: 0; }
  h1, h2, h3 { text-wrap: pretty; }
  h2 { font-size: 17px; }
  strong, h1, h2, h3 { font-weight: 600; }
  button, a, input, select { margin: 0; font: inherit; color: inherit; }
  button, a {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    padding: 0;
    border: 0;
    min-height: 32px;
    background: transparent;
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
    touch-action: manipulation;
  }
  button, select { user-select: none; }
  svg { flex: none; }
  button:disabled, input:disabled, select:disabled { cursor: default; opacity: .6; }
  button:not(:disabled):hover, a:hover { color: var(--accent); }
  :focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
  .icon { width: 34px; height: 34px; flex: none; border-radius: 7px; color: var(--muted); }
  .icon:not(:disabled):hover, .tool:hover { background: var(--surface); }
  .primary, .secondary, .check {
    padding: 0 14px;
    min-height: 36px;
    border-radius: 7px;
    font-weight: 500;
    border: 1px solid transparent;
  }
  .primary, .check { color: white; background: var(--accent); }
  .primary:not(:disabled):hover, .check:not(:disabled):hover { color: white; background: #095145; }
  .secondary { border-color: #ccd7d3; color: #364b47; background: #fff; }
  .secondary:not(:disabled):hover { background: var(--surface); border-color: #9bb7af; }
  .link { color: var(--accent); }
  .link:hover, .actions :is(a,button):hover { text-decoration: underline; text-underline-offset: 4px; }
  .skip { position: absolute; top: -100px; left: 12px; z-index: 3; padding-inline: 12px; background: white; }
  .skip:focus { top: 12px; }
  .mast { background: #fff; border-bottom: 1px solid var(--line); }
  .mast-inner, .workspace {
    width: min(calc(100% - 2 * var(--gutter)), var(--wrap));
    display: grid;
    align-items: center;
    margin: 0 auto;
  }
  .mast-inner {
    min-height: 72px;
    grid-template-columns: var(--rail) minmax(0,1fr) auto;
    gap: 10px;
  }
  h1 { display: flex; align-items: center; gap: 10px; font-size: 21px; letter-spacing: .03em; }
  h1 svg { width: 26px; height: 26px; color: var(--accent); stroke-width: 2; }
  .search {
    display: flex;
    align-items: center;
    max-width: 370px;
    height: 38px;
    gap: 8px;
    padding: 0 4px 0 12px;
    margin-left: calc(var(--gap) - 10px);
    background: var(--surface);
    color: var(--muted);
    border-radius: 8px;
    border: 1px solid var(--line);
  }
  .search:focus-within { background: white; border-color: var(--accent); box-shadow: 0 0 0 2px var(--soft); }
  .search input { width: 100%; min-width: 0; outline: none; background: transparent; color: var(--ink); border: 0; padding: 0; }
  .search input::-webkit-search-cancel-button { display: none; }
  ::placeholder { color: #61716e; }
  .tools { display: flex; justify-content: flex-end; gap: 10px; }
  .tool { padding: 0 9px; border-radius: 6px; color: #435651; min-height: 36px; }
  .workspace {
    grid-template-columns: var(--rail) minmax(0, 1fr);
    gap: var(--gap);
    align-items: stretch;
    padding: 24px 0;
    min-height: 0;
    flex: 1;
  }
  nav, main, #comments, #scroll, .comment-list, .dialog { min-height: 0; min-width: 0; }
  #scroll, .comment-list, nav, .fields { overscroll-behavior: contain; overflow: auto; scrollbar-width: thin; scrollbar-color: #bdcdc8 transparent; }
  nav { padding: 0 4px 4px; margin: 0 -4px; }
  .nav-head { display: flex; align-items: center; height: 44px; margin-bottom: 7px; padding-left: 13px; }
  .nav-head h2 { font-size: 13px; font-weight: 500; color: var(--muted); letter-spacing: .05em; }
  .group-list { display: grid; gap: 4px; }
  .group-list button, .manage {
    width: 100%;
    min-width: 0;
    justify-content: flex-start;
    gap: 11px;
    color: #3f534e;
    padding: 0 13px;
    height: 42px;
    border-radius: 8px;
  }
  .group-list button:hover, .manage:hover { background: #eaf0ed; }
  .group-list button[aria-pressed="true"] { background: #dcece6; color: #0e5b4c; font-weight: 600; }
  .group-name { text-overflow: ellipsis; overflow: hidden; }
  .count { margin-left: auto; font-size: 13px; }
  .alert-icon { display: flex; align-items: center; color: var(--accent); margin-left: -4px; }
  .alert-icon svg { width: 14px; height: 14px; }
  .manage { margin-top: 10px; }
  .stats { margin: 16px 10px 0; padding: 16px 2px 0; color: var(--muted); font-size: 12px; line-height: 2; white-space: pre-line; border-top: 1px solid #dce4e1; }
  main, #comments {
    position: relative;
    display: flex;
    flex-direction: column;
    border: 1px solid #dfe6e3;
    border-radius: 12px;
    box-shadow: 0 2px 6px #1a332c04;
    background: #fff;
  }
  .toolbar, .updates, .filters, .byline, .actions, .panel-title, .comment header, .comment-tools { display: flex; align-items: center; }
  .toolbar { min-height: 60px; padding: 0 30px; gap: 14px; border-bottom: 1px solid var(--line); }
  #group-select, .compact-manage { display: none; }
  .filters { gap: 24px; align-self: stretch; }
  .filters button {
    height: 100%;
    position: relative;
    color: var(--muted);
    font-size: 15px;
  }
  .filters button[aria-pressed="true"] { color: var(--accent); font-weight: 600; }
  .filters button[aria-pressed="true"]::after { content: ""; position: absolute; bottom: -1px; width: 100%; height: 3px; background: var(--accent); border-radius: 3px; }
  .updates { gap: 14px; margin-left: auto; }
  #refresh-status { font-size: 12px; color: var(--muted); }
  #refresh-status.problem, .post-status, [role="alert"] { color: #9a461e; }
  .check { min-height: 34px; padding: 0 12px; font-size: 13px; }
  .check svg { width: 16px; height: 16px; }
  .pending button { color: var(--accent); background: var(--soft); border-radius: 8px; padding: 0 10px; font-size: 13px; font-weight: 600; }
  .pending button:hover { background: #d5e9e1; }
  .updates:has(.pending:not([hidden])) #refresh-status:not(.problem) { display: none; }
  #scroll { scroll-padding-block: 12px 60px; flex: 1; border-radius: 0 0 12px 12px; }
  #scroll:focus-visible, .comment-list:focus-visible { outline-offset: -2px; }
  #feed { padding-inline: 30px; }
  .post {
    padding: 21px 0 15px;
    border-bottom: 1px solid var(--line);
    content-visibility: auto;
    contain-intrinsic-size: auto 172px;
    scroll-margin-top: 8px;
  }
  .byline { gap: 6px 10px; flex-wrap: wrap; line-height: 1.5; }
  .byline strong { font-size: 16px; }
  .byline.sticky {
    position: sticky;
    top: 0;
    z-index: 1;
    background: white;
    padding-block: 9px;
    margin-block: -9px;
    border-bottom: 1px solid var(--line);
    box-shadow: 0 6px 6px -6px #20382e18;
  }
  .quick-fold { margin-left: auto; color: var(--accent); font-size: 13px; }
  .quick-fold + .assign { margin-left: 8px; }
  .tag { min-height: 23px; background: #e9f2ef; color: var(--accent); border-radius: 4px; font-size: 12px; padding: 1px 7px; white-space: normal; }
  .tag:not(:disabled):hover { background: #d6e9e2; }
  .meta, .assign, .actions { color: var(--muted); font-size: 13px; }
  .assign { margin-left: auto; min-height: 28px; gap: 4px; }
  .assign svg, .actions svg { width: 16px; height: 16px; }
  .post-body, .comment .prose { margin-top: 10px; font-size: var(--reading); line-height: var(--leading); }
  .prose { white-space: pre-wrap; overflow-wrap: anywhere; }
  .paragraphs { white-space: normal; }
  .paragraphs p { white-space: pre-wrap; }
  .paragraphs p + p { margin-top: .72em; }
  .post-body h3 { font-size: 1.14em; line-height: 1.55; margin: 0 0 8px; }
  .video-title { margin-top: 8px; padding: 3px 12px; border-left: 2px solid #b1c8c0; color: #485e57; }
  .post-status { margin-top: 10px; font-size: 13px; }
  .actions { flex-wrap: wrap; gap: 4px 22px; margin-top: 9px; }
  .actions > * { gap: 5px; }
  .actions [data-cmd="expand"], .actions [aria-expanded="true"] { color: var(--accent); font-weight: 500; }
  .actions a svg, .actions [data-cmd="open"] svg { width: 14px; height: 14px; }
  .post.selected { border-bottom-color: #aacac0; }
  .empty { margin: 64px 20px 20px; text-align: center; }
  .empty p { margin: 8px 0 16px; color: var(--muted); }
  .feed-footer { padding: 24px; text-align: center; }
  .top { position: absolute; bottom: 16px; right: 16px; width: 38px; height: 38px; color: var(--accent); border-radius: 50%; background: #fff; border: 1px solid var(--line); box-shadow: 0 2px 6px #1625220c; }
  .panel-title { padding: 12px 18px 12px 22px; gap: 4px; border-bottom: 1px solid var(--line); }
  .panel-title h2 { flex: 1; min-width: 0; }
  .comment-context { padding: 13px 22px; background: var(--surface); font-size: 13px; color: var(--muted); }
  .comment-list { flex: 1; padding: 0 22px; }
  .comment { padding: 16px 0; }
  .comment + .comment { border-top: 1px solid var(--line); }
  .comment.nested { padding: 4px 0 12px 16px; border-top: 0; color: #3b4e48; }
  .comment header { gap: 6px 10px; flex-wrap: wrap; }
  .comment header span, .comment-status { color: var(--muted); font-size: 12px; }
  .comment .prose { margin-top: 5px; font-size: max(14px, var(--reading) - 1px); }
  .likes { margin-left: auto; }
  #comments footer { border-top: 1px solid var(--line); padding: 14px 22px; }
  .comment-tools { justify-content: space-between; margin-top: 6px; gap: 8px; }
  #modal { display: grid; place-items: center; position: absolute; inset: 0; padding: 16px; background: #14292352; z-index: 5; }
  .dialog {
    width: min(448px, 100%);
    max-height: 100%;
    background: white;
    border-radius: 14px;
    box-shadow: 0 12px 60px #12251f24;
    display: flex;
    flex-direction: column;
  }
  form { display: flex; flex-direction: column; min-height: 0; }
  .fields { padding: 20px 24px; display: flex; flex-direction: column; gap: 16px; }
  .fields > * { flex: none; }
  .dialog p { font-size: 13px; color: var(--muted); }
  .dialog section { border-top: 1px solid var(--line); padding-top: 16px; }
  .dialog section p { margin-top: 6px; }
  .field { display: grid; gap: 6px; }
  .field-pair, .choices { display: grid; gap: 10px 16px; grid-template-columns: repeat(2,minmax(0,1fr)); }
  .dialog input[type="text"], select { min-width: 0; border: 1px solid #cbd6d2; background: #fff; color: var(--ink); padding: 5px 9px; min-height: 36px; border-radius: 7px; }
  input[type="checkbox"] { accent-color: var(--accent); width: 16px; height: 16px; flex: none; }
  .between, .backup, .group-row, .choice, .dialog footer { display: flex; gap: 12px; align-items: center; }
  .between { justify-content: space-between; }
  .choice { cursor: pointer; gap: 7px; min-height: 32px; }
  .choice:has(input:disabled) { color: var(--muted); }
  .rows { display: grid; gap: 10px; }
  .group-row input[type="text"] { flex: 1; }
  .group-row.removed input[type="text"] { text-decoration: line-through; }
  .group-row [data-remove] { color: #a13e2b; }
  .sample { padding: 12px 16px; background: var(--surface); border-radius: 7px; }
  .backup { flex-wrap: wrap; }
  .backup strong { margin-right: auto; }
  #import-choice { margin-top: 10px; }
  #import-choice p { margin-bottom: 8px; }
  [role="alert"] { padding: 8px 24px; }
  .dialog footer { justify-content: flex-end; border-top: 1px solid var(--line); padding: 14px 24px; }
  #toast {
    position: absolute;
    bottom: max(24px,env(safe-area-inset-bottom));
    left: 50%;
    transform: translateX(-50%);
    background: #223b35;
    color: #fff;
    pointer-events: none;
    padding: 10px 18px;
    border-radius: 9px;
    width: max-content;
    max-width: 90%;
    box-shadow: 0 3px 18px #092b2026;
    z-index: 6;
  }
  @media (min-width: 1120px) {
    #app { --gap: 24px; --dock: clamp(320px, (100vw - var(--paper) - 96px) / 2, 410px); }
    .workspace, .mast-inner {
      width: min(calc(100% - 40px), calc(var(--paper) + 2 * (var(--dock) + var(--gap))));
      grid-template-columns: minmax(0, 1fr) var(--paper) var(--dock);
      gap: var(--gap);
    }
    nav, h1 { justify-self: end; width: min(100%, var(--rail)); }
    nav { width: min(100%, calc(var(--rail) + 8px)); }
    .search { max-width: 410px; margin-left: 0; }
  }
  @media (min-width: 1440px) {
    .mast-inner { min-height: 76px; }
    .workspace { padding-block: 28px; }
    .post { padding: 24px 0 18px; }
    #feed, .toolbar { padding-inline: 36px; }
    .actions { margin-top: 12px; }
    .check, .actions, .assign { font-size: 14px; }
    .meta, .stats, #refresh-status { font-size: 13px; }
    .group-list button, .manage { height: 45px; font-size: 15px; }
  }
  @media (min-width: 1120px) and (max-width: 1439px) {
    #app { --paper: min(848px, calc(100vw - 548px)); --rail: 180px; --gap: 18px; --dock: 304px; }
    .toolbar, #feed { padding-inline: 24px; }
    .filters { gap: 18px; }
    .updates { gap: 9px; }
    .updates:has(.pending:not([hidden])) #refresh-status { display: none; }
    .group-list button { gap: 8px; }
    .comment-list, .comment-context, #comments footer { padding-inline: 16px; }
  }
  @media (max-width: 1119px) {
    :host { --rail: 172px; --gap: 20px; --gutter: 20px; }
    #comments {
      position: absolute;
      inset: 0 0 0 auto;
      width: min(406px, 100%);
      border: 0;
      border-radius: 0;
      z-index: 2;
      box-shadow: 0 0 0 120vw #13241e44, -8px 0 24px #182a2312;
      padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) 0;
    }
    .with-comments .workspace::before { content: ""; position: absolute; inset: 0; z-index: 1; }
    .toolbar { padding-inline: 20px; }
    #feed { padding-inline: 20px; }
  }
  @media (max-width: 910px) {
    :host { --rail: 136px; --gutter: 16px; }
    .workspace { grid-template-columns: minmax(0, 1fr); padding: 14px 0; }
    .mast-inner { min-height: 60px; }
    .search { margin-left: 0; }
    nav { display: none; }
    #group-select { display: block; max-width: 138px; }
    .compact-manage { display: inline-flex; margin-left: -10px; }
    .toolbar, .updates { gap: 12px; }
    .filters { gap: 16px; }
  }
  @media (max-width: 740px) {
    :host { --gutter: 0px; --rail: 116px; }
    .mast-inner { padding-inline: 14px; gap: 4px; }
    .tools { gap: 4px; }
    h1 { font-size: 18px; gap: 6px; }
    h1 svg { width: 22px; height: 22px; }
    .search { margin-right: 6px; }
    .tool { width: 34px; }
    .tool span { display: none; }
    .workspace { padding: 0; }
    main { border: 0; border-radius: 0; }
    .toolbar {
      display: grid;
      grid-template-columns: minmax(100px, 154px) 32px 1fr;
      grid-template-rows: 38px 42px;
      gap: 3px 8px;
      padding: 9px 16px 0;
    }
    #group-select { max-width: none; width: 100%; }
    .compact-manage { margin-left: 0; }
    .updates { min-width: 0; justify-content: flex-end; gap: 8px; }
    #refresh-status { line-height: 1.32; text-align: right; }
    .filters { grid-column: 1 / -1; grid-row: 2; gap: 24px; }
    .updates:has(.pending:not([hidden])) #refresh-status { display: none; }
    #feed { padding-inline: 16px; }
    .post { padding: 16px 0 12px; }
    .meta { font-size: 12px; }
    .byline { gap: 5px 8px; }
    .assign { min-width: 30px; }
    .assign span { display: none; }
    .quick-fold + .assign { display: none; }
    .actions { gap: 2px 16px; }
    .search input, .dialog input[type="text"] { font-size: 16px; }
    .search input::placeholder { font-size: 13px; }
  }
  @media (max-width: 520px) {
    .mast-inner { grid-template-columns: auto minmax(0, 1fr) auto; min-height: 56px; padding-inline: 12px; }
    .search { height: 34px; margin: 0 0 0 8px; padding-left: 8px; gap: 4px; }
    .search button { width: 25px; }
    .toolbar { grid-template-columns: minmax(95px, 126px) 32px minmax(0, 1fr); gap: 3px 4px; }
    .check { width: 36px; min-height: 34px; padding: 0; flex: none; }
    .check span { display: none; }
    .panel-title { padding: 9px 12px 9px 16px; }
    .fields { padding: 16px; }
    .dialog footer { padding: 12px 16px; }
    .group-row { gap: 8px; }
    .actions { gap: 2px 12px; }
    #modal { padding: 10px; }
  }
  @media (max-width: 389px) {
    h1 svg { display: none; }
    .toolbar { grid-template-columns: 104px 32px minmax(0, 1fr); }
    .toolbar, #feed { padding-inline: 12px; }
    .actions { font-size: 12px; gap: 2px 10px; }
    .actions > * { gap: 2px; }
    .search > svg { display: none; }
  }
  @media (max-height: 520px) {
    .workspace { padding-block: 0; }
    .mast-inner { min-height: 46px; }
    .comment-context { display: none; }
    #comments footer { padding-block: 8px; }
  }
  @media (prefers-reduced-motion: no-preference) {
    .busy svg { animation: turn 1.4s linear infinite; }
    @keyframes turn { to { transform: rotate(360deg); } }
  }
  `;

  // ── common ──
  const clean = value => String(value ?? '').replace(/\u200b/g, '').replace(/[ \t]+/g, ' ')
    .replace(/\r\n?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();

  const esc = value => String(value ?? '').replaceAll('&', '&amp;').replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#039;');

  const unique = values => [...new Set(values)];
  const isRecord = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const normalizeText = value => clean(value).normalize('NFKC').toLowerCase();
  const isId = value => typeof value === 'string' && /^[1-9]\d*$/.test(value);

  function formatClock(timestamp) {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    const options = { hour: '2-digit', minute: '2-digit', hour12: false };
    if (date.toDateString() !== new Date().toDateString()) Object.assign(options, { month: 'numeric', day: 'numeric' });
    return date.toLocaleString('zh-CN', options);
  }

  function setText(element, value) {
    if (element.textContent !== value) element.textContent = value;
  }

  function trapTab(event, container) {
    if (event.key !== 'Tab') return;
    const fields = [...container.querySelectorAll('button, input, select, a[href], textarea, [tabindex="0"]')]
      .filter(field => !field.disabled && !field.closest('[hidden], [inert]') && field.type !== 'hidden');
    const active = container.getRootNode().activeElement;
    if (active === (event.shiftKey ? fields[0] : fields.at(-1))) {
      event.preventDefault();
      (event.shiftKey ? fields.at(-1) : fields[0])?.focus();
    }
  }

  // ── settings ──
  const APP_NAME = 'Bilibili Office Reader';
  const storageKey = suffix => 'bilibili-office-reader-' + suffix;
  const settingKeys = {
    groups: 'groups', authorGroups: 'author-groups', alertGroups: 'alert-groups',
    filter: 'content-filter', groupFilter: 'group-filter', autoRefresh: 'auto-refresh',
    refreshMinutes: 'refresh-minutes', preferences: 'display'
  };
  const intervals = [1, 3, 5, 10, 30];
  const fontSizes = [14, 15, 16, 18];
  const lineHeights = [1.65, 1.8, 2];
  const filterLabels = new Map([['all', '全部动态'], ['no-video', '排除视频'], ['text-only', '纯文字']]);
  const reservedNames = ['all', 'ungrouped'];
  const noGroups = Object.freeze([]);
  const invalidKey = key => ['__proto__', 'constructor', 'prototype'].includes(key);

  function readSettings() {
    const raw = {};
    for (const [field, suffix] of Object.entries(settingKeys)) {
      let value = GM_getValue(storageKey(suffix), null);
      if (['groups', 'authorGroups', 'alertGroups', 'preferences'].includes(field) && typeof value === 'string') {
        try { value = JSON.parse(value); } catch { value = null; }
      }
      raw[field] = value;
    }
    const groups = Array.isArray(raw.groups)
      ? unique(raw.groups.filter(name => typeof name === 'string').map(clean).filter(Boolean)) : [];
    const knownNames = names => Array.isArray(names) ? unique(names.filter(name => groups.includes(name))) : [];
    const authorGroups = {};
    if (isRecord(raw.authorGroups)) {
      for (const [key, names] of Object.entries(raw.authorGroups)) {
        if (!invalidKey(key) && Array.isArray(names)) authorGroups[key] = knownNames(names);
      }
    }
    const p = raw.preferences || {};
    return {
      app: APP_NAME, schema: 1, groups, authorGroups, alertGroups: knownNames(raw.alertGroups),
      filter: raw.filter === 'text' ? 'text-only' : filterLabels.has(raw.filter) ? raw.filter : 'all',
      groupFilter: [...reservedNames, ...groups].includes(raw.groupFilter) ? raw.groupFilter : 'all',
      autoRefresh: raw.autoRefresh === true,
      refreshMinutes: intervals.includes(Number(raw.refreshMinutes)) ? Number(raw.refreshMinutes) : 5,
      preferences: {
        fontSize: fontSizes.includes(p.fontSize) ? p.fontSize : 16,
        lineHeight: lineHeights.includes(p.lineHeight) ? p.lineHeight : 1.8,
        notifications: p.notifications === true, preview: p.preview === true
      }
    };
  }

  function validateBackup(value) {
    if (value?.app !== APP_NAME || value.schema !== 1) throw Error('请选择阅读器导出的 JSON 备份');
    const { groups, authorGroups, alertGroups, preferences: p } = value;
    if (!Array.isArray(groups) || groups.some(name => typeof name !== 'string' || !name || name !== clean(name))
      || unique(groups).length !== groups.length) throw Error('分组名称为空、重复或格式不正确');
    const members = new Set(groups);
    const validNames = names => Array.isArray(names) && names.every(name => members.has(name));
    if (!isRecord(authorGroups) || Object.entries(authorGroups).some(([key, names]) => invalidKey(key) || !validNames(names))) {
      throw Error('UP 主分组包含无效数据');
    }
    if (!validNames(alertGroups)) throw Error('提醒分组格式不正确');
    if (!filterLabels.has(value.filter) || ![...reservedNames, ...groups].includes(value.groupFilter)
      || typeof value.autoRefresh !== 'boolean' || !intervals.includes(value.refreshMinutes)) throw Error('筛选或刷新设置格式不正确');
    if (!isRecord(p) || !fontSizes.includes(p.fontSize) || !lineHeights.includes(p.lineHeight)
      || typeof p.notifications !== 'boolean' || typeof p.preview !== 'boolean') throw Error('显示设置格式不正确');
    return value;
  }

  function groupsFor(settings, item) {
    const map = settings.authorGroups;
    const uid = item.authorId && map['uid:' + item.authorId];
    return uid || map['name:' + item.author] || (Object.hasOwn(map, item.author) ? map[item.author] : noGroups);
  }

  function assignGroups(settings, item, selected, created) {
    const groups = unique([...settings.groups, ...created]);
    const authorGroups = { ...settings.authorGroups };
    const key = item.authorId ? 'uid:' + item.authorId : 'name:' + item.author;
    if (item.authorId) delete authorGroups['name:' + item.author];
    if (!/^(uid|name):/.test(item.author)) delete authorGroups[item.author];
    const names = unique([...selected, ...created]);
    if (names.length) authorGroups[key] = names;
    else delete authorGroups[key];
    return { groups, authorGroups };
  }

  function renameGroups(settings, rename, created, alertGroups) {
    const groups = [...rename.values(), ...created];
    if (unique(groups).length !== groups.length) throw Error('分组名重复，请为每组使用不同的名称');
    const authorGroups = {};
    for (const [key, names] of Object.entries(settings.authorGroups)) {
      const next = names.map(name => rename.get(name)).filter(Boolean);
      if (next.length) authorGroups[key] = next;
    }
    const current = settings.groupFilter;
    const groupFilter = reservedNames.includes(current) ? current : rename.get(current) || 'all';
    return { groups, groupFilter, authorGroups, alertGroups };
  }

  function mergeGroups(settings, incoming) {
    const authorGroups = { ...settings.authorGroups };
    for (const [key, names] of Object.entries(incoming.authorGroups)) {
      const old = Object.hasOwn(authorGroups, key) ? authorGroups[key] : [];
      authorGroups[key] = unique([...old, ...names]);
    }
    return {
      groups: unique([...settings.groups, ...incoming.groups]), authorGroups,
      alertGroups: unique([...settings.alertGroups, ...incoming.alertGroups])
    };
  }

  function createSettings() {
    let current = readSettings();
    const undoKey = storageKey('before-import');
    // Only write changed fields. Keep older script-manager keys and schema-1 backups usable.
    function save(patch) {
      const next = validateBackup({ ...current, ...patch });
      const changed = Object.keys(settingKeys).filter(field => current[field] !== next[field]);
      const written = [];
      try {
        for (const field of changed) {
          GM_setValue(storageKey(settingKeys[field]), next[field]);
          written.push(field);
        }
      } catch {
        let restored = true;
        for (const field of written.reverse()) {
          try { GM_setValue(storageKey(settingKeys[field]), current[field]); }
          catch { restored = false; }
        }
        if (!restored) throw Error('部分设置未能恢复，请先导出当前配置并检查脚本存储空间');
        throw Error('保存失败，请检查脚本管理器的存储空间并重试');
      }
      current = next;
    }

    function restore(value, merge) {
      validateBackup(value);
      const previous = GM_getValue(undoKey, '');
      GM_setValue(undoKey, JSON.stringify(current));
      try {
        save(merge ? mergeGroups(current, value) : value);
      } catch (error) {
        GM_setValue(undoKey, previous);
        throw error;
      }
    }

    function undo() {
      const prior = GM_getValue(undoKey, '');
      if (!prior) throw Error('没有可撤销的导入');
      save(validateBackup(JSON.parse(prior)));
      GM_setValue(undoKey, '');
    }
    return { get value() { return current; }, save, restore, undo };
  }

  // ── source ──
  const SOURCE_SELECTOR = '.bili-dyn-item, .bili-dyn-list__item';
  const REFERENCE = '.bili-dyn-item__orig, .bili-dyn-content__orig__reference, .bili-dyn-content__forw__orig';
  const COMMENTS = 'bili-comments, .bili-comments, .bili-comment-container, .reply-list, [class*="comment-container"]';
  const RICH = '.bili-rich-text, .bili-rich-text__content';
  const TIMESTAMP = '.bili-dyn-time, .bili-dyn-title__pub-time, [data-module="time"]';
  const SOURCE_ATTRS = ['data-did', 'data-dynamic-id', 'data-dynamic-id-str', 'data-opus-id'];
  const HIDDEN = '[hidden], [aria-hidden="true"], [style*="display: none"], [style*="display:none"]';

  function owned(root, selector, exclude = '') {
    return [...root.querySelectorAll(selector)].filter(el =>
      el.closest(SOURCE_SELECTOR) === root && !el.closest(REFERENCE) && (!exclude || !el.closest(exclude)));
  }

  function firstOwned(root, selectors, exclude = COMMENTS) {
    for (const selector of selectors) {
      const first = owned(root, selector, exclude)[0];
      if (first) return first;
    }
    return null;
  }

  function readText(element, exclude = '', control = null) {
    if (!element) return '';
    if (!element.firstElementChild) return clean(element.textContent);
    // Walk text nodes without cloning images or forcing layout on the page behind the reader.
    const ignored = HIDDEN + ', script, style, svg, .bili-rich-text__action' + (exclude ? ', ' + exclude : '');
    const parts = [];
    function visit(parent) {
      for (const child of parent.childNodes) {
        if (child === control) continue;
        if (child.nodeType === 3) parts.push(child.data);
        else if (child.nodeType === 1 && !child.matches(ignored)) {
          if (child.tagName === 'BR') parts.push('\n');
          else if (child.tagName === 'IMG') parts.push(child.alt);
          else {
            const block = /^(?:P|DIV|LI|H[1-6])$/.test(child.tagName);
            if (block && parts.length && !parts.at(-1).endsWith('\n')) parts.push('\n');
            visit(child);
            if (block) parts.push('\n');
          }
        }
      }
    }
    visit(element);
    return clean(parts.join(''));
  }

  function dynamicIdFromLink(value) {
    if (!value) return '';
    try {
      const url = new URL(value, location.href);
      if (!/^https?:$/.test(url.protocol)) return '';
      if (url.hostname === 't.bilibili.com') return url.pathname.match(/^\/(\d+)\/?$/)?.[1] || '';
      if (['www.bilibili.com', 'm.bilibili.com'].includes(url.hostname)) {
        return url.pathname.match(/^\/(?:opus|dynamic)\/(\d+)\/?$/)?.[1] || '';
      }
    } catch { /* A native link may still be incomplete during hydration. */ }
    return '';
  }

  function dynamicIdOf(root) {
    const wrapper = root.closest('.bili-dyn-list__item');
    const meta = owned(root, '[data-did], [data-dynamic-id], [data-dynamic-id-str], [data-url], ' + TIMESTAMP,
      COMMENTS + ', ' + RICH + ', .bili-dyn-content');
    for (const el of [root, wrapper, ...meta]) {
      if (!el) continue;
      for (const attr of SOURCE_ATTRS) {
        const id = el.getAttribute(attr);
        if (isId(id)) return id;
      }
      const id = dynamicIdFromLink(el.getAttribute('data-url')) ||
        (el.matches(TIMESTAMP) && dynamicIdFromLink(el.closest('a[href]')?.href || el.querySelector('a[href]')?.href));
      if (id) return id;
    }
    return '';
  }

  function originalLink(item) {
    if (item.articleLink) return item.articleLink;
    if (item.dynamicId) return `https://www.bilibili.com/opus/${item.dynamicId}`;
    if (item.params?.type === '17') return `https://www.bilibili.com/opus/${item.params.oid}`;
    if (item.article && item.params?.type === '12') return 'https://www.bilibili.com/read/cv' + item.params.oid;
    return item.videoLink || '';
  }

  function articleAddress(value) {
    if (!value) return '';
    try {
      const url = new URL(value, location.href);
      if (url.hostname !== 'www.bilibili.com' || !/^https?:$/.test(url.protocol) ||
        !/^\/(?:opus\/\d+|read\/cv\d+)\/?$/.test(url.pathname)) return '';
      return 'https://www.bilibili.com' + url.pathname.replace(/\/$/, '');
    } catch { return ''; }
  }

  function articleLinkOf(node, control) {
    const cards = owned(node, 'a[class*="card-article"], a[class*="card-opus"], [class*="card-article"] a[href], ' +
      '[class*="card-opus"] a[href], [data-opus-id], [class*="card-article"][data-url], [class*="card-opus"][data-url], ' +
      '.bili-dyn-content > a[href*="/read/cv"], .bili-dyn-content > a[href*="/opus/"], ' +
      '.bili-dyn-time a[href*="/read/cv"], a.bili-dyn-time[href*="/read/cv"]', COMMENTS + ', ' + RICH);
    for (const el of [control, control?.closest('a[href], [data-url]'), ...cards]) {
      if (!el) continue;
      const address = articleAddress(el.getAttribute('href') || el.getAttribute('data-url'));
      if (address) return address;
      if (isId(el.dataset.opusId)) return 'https://www.bilibili.com/opus/' + el.dataset.opusId;
    }
    return '';
  }

  function findExpandControl(root, probe = false) {
    const labels = /^(?:展开(?:全文)?|收起(?:全文)?|(?:查看|阅读)?全文)$/;
    const exclude = COMMENTS + ', ' + HIDDEN;
    const action = owned(root, '.bili-rich-text__action, [class*="show-more"], [class*="read-more"], ' +
      '[class*="rich-text"] :is([class*="action"], [class*="expand"], [class*="fold"], [class*="toggle"], [aria-expanded])', exclude)
      .find(el => labels.test(clean(el.textContent)));
    const control = action || owned(root, 'button, a, .bili-rich-text > span, [role="button"]', exclude).find(el =>
      labels.test(clean(el.textContent)) && !el.matches('.bili-rich-text__content'));
    if (control || !probe) return control;
    // Only probe styles on demand. A pointer inherited from the entire card is not a control.
    return owned(root, '[class*="rich-text"] :is(span, div):last-child', exclude).find(el =>
      /^展开(?:全文)?$/.test(clean(el.textContent)) && (typeof el.onclick === 'function' ||
        (getComputedStyle(el).cursor === 'pointer' && getComputedStyle(el.parentElement).cursor !== 'pointer')));
  }

  function findCommentControl(root) {
    const actions = owned(root, '.bili-dyn-action, [class*="action-comment"], [class*="dyn-action"]', COMMENTS + ', ' + RICH);
    return actions.find(el => el.matches('.comment, [class*="action-comment"], [class*="dyn-action"][class*="comment"]')) ||
      actions.find(el => /评论/.test(el.getAttribute('aria-label') || el.title || clean(el.textContent)));
  }

  function commentParams(root, dynamicId = dynamicIdOf(root)) {
    const element = firstOwned(root, ['bili-comments[data-params]'], RICH);
    const [type, oid] = (element?.getAttribute('data-params') || '').split(',').map(clean);
    if (type === '17' && dynamicId && dynamicId !== oid) return null;
    return isId(type) && isId(oid) ? { type, oid } : null;
  }

  function isLocked(root) {
    const ignored = RICH + ', ' + COMMENTS + ', ' + HIDDEN;
    const candidates = owned(root, '[class*="charging"], [class*="paywall"], [class*="locked"], [class*="onlyfans"]', ignored);
    const gate = candidates.some(el => {
      const label = readText(el, ignored + ', ' + REFERENCE);
      return /解锁观看|充电后(?:可见|查看|观看)|充电可见|加入当前UP主|开通后查看|立即解锁/.test(label);
    });
    return gate || owned(root, 'button, [role="button"], a', ignored).some(el =>
      /^(?:充电后(?:可见|查看|观看)|充电可见|充电解锁(?:观看)?)$/.test(clean(el.textContent)));
  }

  function extractSource(node, previous) {
    const time = readText(firstOwned(node, [TIMESTAMP, '[class*="pub-time"], [class*="dyn-time"]']));
    let dynamicId = dynamicIdOf(node);
    if (firstOwned(node, ['.bili-dyn-card-live, [class*="dyn-card-live"], [class*="live-card"]']) ||
      /^(直播了|正在直播|直播中)$/.test(time)) return { skip: 'live', dynamicId };
    if (isLocked(node)) return { skip: 'charging', dynamicId };

    const authorNode = firstOwned(node, ['.bili-dyn-title__text', '.bili-dyn-title', '[class*="dyn-title"], [class*="author"]'], COMMENTS + ', ' + RICH);
    const author = readText(authorNode) || '未知用户';
    const authorLink = authorNode?.closest('a[href]') || firstOwned(node, [
      '.bili-dyn-title a[href*="space.bilibili.com/"]', 'a[href*="space.bilibili.com/"]'
    ], COMMENTS + ', ' + RICH + ', .bili-dyn-content');
    const authorId = authorLink?.href?.match(/^https?:\/\/space\.bilibili\.com\/(\d+)(?:[/?#]|$)/)?.[1] || '';
    const expand = findExpandControl(node);
    const action = clean(expand?.textContent);
    const articleLink = articleLinkOf(node, expand);
    dynamicId ||= dynamicIdFromLink(articleLink);
    const video = firstOwned(node, ['.bili-dyn-card-video__title', '[class*="dyn-card-video"] [class*="title"]', '.bili-dyn-card-video__desc']);
    const title = readText(video);
    const href = firstOwned(node, ['a.bili-dyn-card-video[href]', '.bili-dyn-card-video a[href]'])?.href || '';
    const videoLink = /^https:\/\/www\.bilibili\.com\/video\/(?:BV\w+|av\d+)/i.test(href) ? href : '';
    const hasVideo = Boolean(video || videoLink || firstOwned(node, ['[class*="dyn-card-video"]']));
    const images = owned(node, '.bili-album img, [class*="gallery"] img, [class*="album"] img', COMMENTS + ', ' + RICH).length;
    const rich = firstOwned(node, ['.bili-rich-text__content', '.bili-rich-text', '.bili-dyn-content__orig__desc', '[class*="rich-text"]']);
    const articleTitle = readText(firstOwned(node, ['.bili-dyn-card-article__title, .bili-dyn-card-opus__title']));
    let content = readText(rich, '', expand) || title;
    if (articleTitle && !content.startsWith(articleTitle)) content = clean(articleTitle + '\n' + content);
    if (!content && !hasVideo) {
      const fallback = firstOwned(node, ['.bili-dyn-content']);
      content = readText(fallback, REFERENCE + ', ' + COMMENTS + ', ' + SOURCE_SELECTOR + ', button, .bili-album', expand);
    }
    // A trailing image placeholder can otherwise hide the final control.
    content = clean(content.replace(/^\s*\[图片\]\s*(?=$|(?:展开|收起)(?:全文)?$)/gm, '\n\n'));
    const article = !!(articleTitle || articleLink) || /投稿了(?:文章|专栏)|发布了文章/.test(time) ||
      /^(查看|阅读)?全文$/.test(action) || /(?:…|\.{3})\s*(?:查看|阅读)?全文$/.test(content);
    // A toggle can be plain text in the last line, including on unlocked supporter posts.
    // Require a boundary so a sentence like “故事从这里展开” stays intact.
    const tail = content.match(/(?:\n|(?<=…|\.{3}))[^\S\n]*((?:展开|收起)(?:全文)?)$/) ||
      (article && content.match(/(?<=[。！？!?\]】])[^\S\n]*(展开|收起)$/));
    if (tail) content = content.slice(0, tail.index).trimEnd();
    const toggle = action || tail?.[1] || '';
    const expanded = /^收起/.test(toggle);
    const truncated = /(?:\s|…|\.{3})(?:查看|阅读)?全文$|(?:…|\.{3})$/.test(content);
    if (article) {
      content = content.replace(/(?:\s|(?<=…|\.{3}))(?:展开全文|收起全文|查看全文|阅读全文|全文)$/, '').trimEnd();
    }
    if (!content) return { skip: 'empty', dynamicId };
    const params = commentParams(node, dynamicId);
    const commentCount = readText(findCommentControl(node)).match(/\d+(?:[,.]\d+)*(?:万|亿|[kKwW])?\+?/)?.[0] || '';
    const samePost = previous && !previous.skip && previous.author === author && previous.authorId === authorId &&
      (!previous.params || !params || (previous.params.oid === params.oid && previous.params.type === params.type)) &&
      (previous.content === content || (previous.expandable && (previous.expanded !== expanded ||
        content.startsWith(previous.content.replace(/(?:…|\.{3})$/, '')))));
    // Never coerce a Bilibili ID to Number. Keep a node's fallback key through expansion and time changes.
    const key = dynamicId ? 'dynamic:' + dynamicId
      : samePost && !previous.dynamicId ? previous.key
      : params?.type === '17' ? 'dynamic:' + params.oid
      : JSON.stringify([authorId || author, time, content, title]);
    return {
      key, author, authorId, time, dynamicId, params, content, videoLink, article, articleLink,
      title: title !== content ? title : '', commentCount, expanded, images,
      expandable: !!toggle || (article && (truncated || !!articleLink || !!articleTitle)),
      kind: hasVideo ? 'video' : images ? 'image' : 'text'
    };
  }

  function findRefreshControl() {
    const controls = [...document.querySelectorAll(
      '.bili-dyn-list__notification, [class*="new-dynamic"], [class*="refresh"], .bili-dyn-list-tabs__item'
    )].filter(el => !el.closest(SOURCE_SELECTOR + ', [hidden], [aria-hidden="true"]') && !el.disabled);
    return controls.find(el => /新动态|点击刷新|刷新动态/.test(clean(el.textContent))) ||
      controls.find(el => el.matches('.bili-dyn-list-tabs__item.active, .bili-dyn-list-tabs__item[class*="active"]'));
  }

  function createSource(onChange) {
    const cache = new WeakMap();
    const dirty = new WeakSet();
    const sourceByKey = new Map();
    let timer = 0;

    function invalidate(node) {
      if (!node) return;
      dirty.add(node);
      if (node.matches('.bili-dyn-list__item')) node.querySelectorAll('.bili-dyn-item').forEach(el => dirty.add(el));
    }

    function changed(records) {
      let relevant = false;
      for (const record of records) {
        const target = record.target.nodeType === 1 ? record.target : record.target.parentElement;
        const node = target?.closest(SOURCE_SELECTOR);
        if (node) {
          invalidate(node);
          relevant = true;
          continue;
        }
        for (const el of [...record.addedNodes, ...record.removedNodes]) {
          if (el.nodeType !== 1) continue;
          if (el.matches(SOURCE_SELECTOR)) { invalidate(el); relevant = true; }
          else if (el.querySelector(SOURCE_SELECTOR)) {
            el.querySelectorAll(SOURCE_SELECTOR).forEach(invalidate);
            relevant = true;
          }
        }
      }
      if (relevant && !timer) timer = setTimeout(() => { timer = 0; onChange(); }, 100);
    }

    const observer = new MutationObserver(changed);
    observer.observe(document.body, {
      subtree: true, characterData: true, childList: true, attributes: true,
      attributeFilter: [...SOURCE_ATTRS, 'href', 'data-url', 'data-params', 'hidden', 'aria-hidden']
    });

    function scan() {
      const items = [], skipped = { live: 0, charging: 0, empty: 0 };
      const blocked = new Set();
      sourceByKey.clear();
      let first = null;
      for (const node of document.querySelectorAll(SOURCE_SELECTOR)) {
        if (node.parentElement?.closest('.bili-dyn-item') || node.closest(REFERENCE)) continue;
        if (node.matches('.bili-dyn-list__item') && node.querySelector('.bili-dyn-item')) continue;
        first ||= node;
        let item = cache.get(node);
        if (!item || dirty.has(node)) {
          const previous = item;
          item = extractSource(node, previous);
          if (item.skip === 'charging' && !item.dynamicId) item.blockedKey = previous?.key || previous?.blockedKey;
          if (previous && previous.key === item.key && !item.skip && Object.keys(item).every(key =>
            key === 'params' ? item.params?.oid === previous.params?.oid && item.params?.type === previous.params?.type :
            previous[key] === item[key])) item = previous;
          cache.set(node, item);
          dirty.delete(node);
        }
        if (item.skip) {
          skipped[item.skip]++;
          if (item.skip === 'charging' && (item.dynamicId || item.blockedKey)) {
            blocked.add(item.dynamicId ? 'dynamic:' + item.dynamicId : item.blockedKey);
          }
        } else if (!sourceByKey.has(item.key)) {
          sourceByKey.set(item.key, node);
          items.push(item);
        }
      }
      return { items, first, skipped, blocked };
    }

    function getNode(item) {
      const node = sourceByKey.get(item.key);
      if (!node?.isConnected) return null;
      if (dirty.has(node) || dynamicIdOf(node) !== item.dynamicId) {
        if (extractSource(node, cache.get(node)).key !== item.key) return null;
      }
      return node;
    }

    function dispose() {
      observer.disconnect();
      clearTimeout(timer);
      sourceByKey.clear();
    }
    return { scan, getNode, dispose };
  }

  // ── timeline ──
  function freshPosts(items, previous) {
    if (!previous.length) return [];
    const known = new Set(previous.map(item => item.key));
    const overlap = items.findIndex(item => known.has(item.key));
    if (overlap === 0) return [];
    const latest = previous.reduce((max, item) =>
      item.dynamicId && BigInt(item.dynamicId) > max ? BigInt(item.dynamicId) : max, 0n);
    let priorContent;
    const signature = item => JSON.stringify([item.author, item.content, item.title]);
    return (overlap < 0 ? items : items.slice(0, overlap)).filter(item => {
      if (item.dynamicId && latest) return BigInt(item.dynamicId) > latest;
      if (overlap < 0) return false;
      priorContent ||= new Set(previous.map(signature));
      return !priorContent.has(signature(item));
    });
  }

  function refreshDue(now, interval, lastAttempt, lastActivity, resuming) {
    return now >= Math.max(lastAttempt, resuming ? 0 : lastActivity) + interval;
  }

  function createTimeline({ settings, reading, update, notice, toast }) {
    const source = createSource(sync);
    const checkedKey = storageKey('last-successful-check');
    const state = {
      display: source.scan(), pending: null, busy: '', message: '',
      checked: Number(GM_getValue(checkedKey, 0)) || 0, loading: false
    };
    let latest = state.display;
    let initialTimer = 0, deadline = 0, wakeTimer = 0;
    let lastActivity = Date.now(), lastAttempt = lastActivity;
    let operation = null;
    const events = new AbortController();

    function plan() {
      clearTimeout(wakeTimer);
      if (!settings.value.autoRefresh || operation || document.hidden || events.signal.aborted) return;
      const due = Math.max(lastActivity, lastAttempt) + settings.value.refreshMinutes * 60000;
      wakeTimer = setTimeout(() => checkIdle(false), Math.max(0, due - Date.now()));
    }

    function activity() {
      lastActivity = Date.now();
      // A scheduled wake-up rechecks the deadline. Scrolling does not allocate a timer for every event.
    }

    function checkIdle(resuming) {
      if (!settings.value.autoRefresh || document.hidden || operation || events.signal.aborted) return;
      if (refreshDue(Date.now(), settings.value.refreshMinutes * 60000, lastAttempt, lastActivity, resuming)) {
        check(false);
      } else plan();
    }

    function settle(message = '') {
      clearTimeout(deadline);
      operation = null;
      state.busy = '';
      state.message = message;
      plan();
    }

    function merge(snapshot, added) {
      const current = state.display;
      const live = new Map(snapshot.items.map(item => [item.key, item]));
      const missing = current.items.some(item => !live.has(item.key) && !snapshot.blocked.has(item.key));
      // Keep the reading copy while the site replaces or truncates its list. Never store post text on disk.
      if (state.pending || ((added.length || missing) && reading())) {
        const kept = current.items.filter(item => !snapshot.blocked.has(item.key)).map(item => {
          const next = live.get(item.key);
          if (!next || (item.expanded && !next.expanded)) return item;
          return next;
        });
        // Paging must still work while a batch of new posts is waiting at the top.
        const existing = new Set(kept.map(item => item.key));
        const lastKnown = snapshot.items.findLastIndex(item => existing.has(item.key));
        if (lastKnown >= 0) kept.push(...snapshot.items.slice(lastKnown + 1));
        const waiting = missing || snapshot.items.length !== kept.length;
        state.display = waiting ? { ...snapshot, items: kept } : snapshot;
        state.pending = waiting ? snapshot : null;
      } else {
        state.display = snapshot;
      }
      latest = snapshot;
    }

    function sync(expired = false) {
      const snapshot = source.scan();
      // A pending refresh or page load must not keep newly locked posts open.
      if (operation && snapshot.blocked.size) {
        const allowed = item => !snapshot.blocked.has(item.key);
        let changed = false;
        for (const field of ['display', 'pending']) {
          const view = state[field];
          if (view && !view.items.every(allowed)) {
            state[field] = { ...view, items: view.items.filter(allowed) };
            changed = true;
          }
        }
        if (changed) update();
      }
      if (snapshot.first) {
        clearTimeout(initialTimer);
        initialTimer = 0;
        state.loading = false;
        if (!latest.first && !operation) state.message = '';
      }
      if (!snapshot.first && latest.first && !expired) {
        // The site clears its list before inserting the new page.
        if (!operation && !initialTimer) initialTimer = setTimeout(() => sync(true), 6500);
        return;
      }
      if (!snapshot.first && expired) {
        initialTimer = 0;
        state.loading = false;
        if (operation) settle('暂时未读到列表，请重试');
        else {
          state.message = '暂时未读到列表，请检查登录状态';
          latest = state.display = snapshot;
          state.pending = null;
        }
        update();
        return;
      }

      const baseline = operation?.before || latest;
      const added = freshPosts(snapshot.items, baseline.items);
      let quiet = false;
      if (operation?.kind === 'check') {
        if (snapshot.items.length && (snapshot.first !== baseline.first || added.length)) {
          const manual = operation.manual;
          state.checked = Date.now();
          settle();
          try { GM_setValue(checkedKey, state.checked); } catch { toast('检查完成，未能保存检查时间'); }
          if (!added.length && manual) toast('检查完成，暂时没有新动态');
        } else if (!expired) {
          return;
        } else {
          settle('未确认更新，可再次检查');
        }
      } else if (operation?.kind === 'more') {
        const before = new Set(baseline.items.map(item => item.key));
        const extra = snapshot.items.filter(item => !before.has(item.key) && !added.includes(item));
        if (extra.length) settle();
        else if (expired) settle('暂未加载到更早动态');
        else return;
        quiet = true;
      }
      if (added.length && !quiet) {
        const known = new Set(latest.items.map(item => item.key));
        const fresh = added.filter(item => !known.has(item.key));
        if (fresh.length) notice(fresh);
      }
      merge(snapshot, added);
      update();
    }

    function start(kind, manual) {
      clearTimeout(wakeTimer);
      clearTimeout(initialTimer);
      initialTimer = 0;
      operation = { kind, manual, before: latest };
      state.message = '';
      state.busy = kind;
      deadline = setTimeout(() => sync(true), kind === 'check' ? 6500 : 8500);
      update();
    }

    function check(manual = true) {
      if (operation || document.hidden) return;
      lastAttempt = Date.now();
      const control = findRefreshControl();
      if (!control) {
        settle('未找到刷新入口，请稍后重试');
        update();
        return;
      }
      start('check', manual);
      control.click();
    }

    function more() {
      if (operation) return;
      start('more', true);
      const target = document.scrollingElement || document.documentElement;
      window.scrollTo({ top: target.scrollHeight, behavior: 'instant' });
    }

    function reveal() {
      if (!state.pending) return;
      state.display = state.pending;
      state.pending = null;
    }

    function pendingPosts() {
      return state.pending ? freshPosts(state.pending.items, state.display.items) : [];
    }

    function dispose() {
      events.abort();
      source.dispose();
      clearTimeout(initialTimer);
      clearTimeout(deadline);
      clearTimeout(wakeTimer);
    }

    if (!latest.first) {
      state.loading = true;
      initialTimer = setTimeout(() => sync(true), 6500);
    }
    const resume = () => checkIdle(true);
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) clearTimeout(wakeTimer);
      else resume();
    }, { signal: events.signal });
    window.addEventListener('focus', resume, { signal: events.signal });
    window.addEventListener('pageshow', resume, { signal: events.signal });
    plan();
    return { state, activity, plan, check, more, reveal, pendingPosts, getNode: source.getNode, dispose };
  }

  // ── content ──
  const API = 'https://api.bilibili.com';
  const abortError = () => new DOMException('已取消', 'AbortError');

  function request(url, signal) {
    if (!url.startsWith(API + '/x/') && !articleAddress(url)) throw Error('无法识别原文地址');
    return new Promise((resolve, reject) => {
      if (signal.aborted) return reject(abortError());
      let handle;
      const timeout = setTimeout(() => cancel(Error('连接超时，请重试')), 12000);
      function done(error, response) {
        clearTimeout(timeout);
        signal.removeEventListener('abort', abort);
        if (error) reject(error);
        else resolve(response);
      }
      function cancel(error) {
        done(error);
        handle?.abort?.();
      }
      const abort = () => cancel(abortError());
      signal.addEventListener('abort', abort, { once: true });
      try {
        handle = GM_xmlhttpRequest({
          method: 'GET', url, timeout: 12000, anonymous: false,
          headers: { Accept: url.startsWith(API + '/') ? 'application/json' : 'text/html' },
          onload(response) {
            if (response.status !== 200) return done(Error(`B 站返回 ${response.status || '网络错误'}，请稍后重试`));
            done(null, response);
          },
          onerror: () => done(Error('连接失败，请检查网络和脚本权限')),
          ontimeout: () => done(Error('连接超时，请重试')),
          onabort: () => done(abortError())
        });
      } catch {
        done(Error('请求未能发出，请检查脚本权限'));
      }
    });
  }

  async function requestData(path, signal) {
    const { responseText } = await request(API + path, signal);
    let payload;
    try { payload = JSON.parse(responseText); } catch { throw Error('B 站未返回有效数据，请稍后重试'); }
    if (payload?.code === -101) throw Error('登录已失效，请在原页面重新登录');
    if ([-352, -403, -412].includes(payload?.code)) throw Error('B 站暂时限制了访问，请稍后重试');
    if ([12002, 12052].includes(payload?.code)) throw Error('这条动态的评论区已关闭');
    if (payload?.code !== 0 || !payload.data) throw Error(clean(payload?.message).slice(0, 80) || '未能读取数据，请稍后重试');
    return payload.data;
  }

  // Observe only the card being read. A label change need not mean the text is ready.
  function waitForCard(node, read, signal, milliseconds, message) {
    return new Promise((resolve, reject) => {
      if (signal.aborted) return reject(abortError());
      const observer = new MutationObserver(check);
      const timeout = setTimeout(() => done(Error(message)), milliseconds);
      const abort = () => done(abortError());
      function done(error, value) {
        clearTimeout(timeout);
        observer.disconnect();
        signal.removeEventListener('abort', abort);
        if (error) reject(error);
        else resolve(value);
      }
      function check() {
        try {
          const value = read();
          if (value) done(null, value);
        } catch (error) { done(error); }
      }
      signal.addEventListener('abort', abort, { once: true });
      observer.observe(node, { subtree: true, childList: true, characterData: true, attributes: true,
        attributeFilter: ['data-params', 'data-did', 'href', 'data-url', 'data-opus-id'] });
      check();
    });
  }

  function showNativeComments(node) {
    if (firstOwned(node, ['bili-comments, .root-reply-container, .reply-item'], RICH)) return;
    const control = findCommentControl(node);
    if (control && control.getAttribute('aria-expanded') !== 'true') control.click();
  }

  const proseKey = text => normalizeText(text).replace(/[\s\p{P}\p{S}]/gu, '');
  const articleKey = text => text.normalize('NFKC').replace(/\s+/gu, '');

  // A card can contain the entire article, with its title omitted or repeated.
  // Preserve signs, decimals and punctuation when deciding that two texts are equal.
  function matchesArticle(preview, title, body, emoji) {
    const head = articleKey(title);
    const brief = articleKey(preview).replace(/\.{3,}$/, '');
    const same = value => brief === value || brief === head + value || brief === head + head + value;
    let text = articleKey(body);
    if (same(text)) return true;
    for (const label of emoji) text = text.replaceAll(articleKey(label), '');
    return !!text && same(text);
  }

  function isLonger(full, preview) {
    const lines = preview.split(/\n+/).map(proseKey).filter(Boolean);
    if (lines.length > 1 && lines[0] === lines[1]) lines.shift();
    const next = proseKey(full);
    const previous = lines.join('');
    if (next.length <= previous.length) return false;
    // The feed often repeats the headline, or includes an inline emoji that differs on the article page.
    return !previous || next.includes(previous.slice(0, 16)) ||
      lines.slice(0, 3).some(line => line.length >= 8 && next.includes(line.slice(0, 16)));
  }

  function articleText(html, address, preview) {
    // Template contents stay inert. Never mount remote nodes, execute page scripts or load their images.
    const template = document.createElement('template');
    template.innerHTML = html;
    const root = template.content;
    const canonical = articleAddress(root.querySelector('link[rel="canonical"]')?.getAttribute('href'));
    if (canonical && canonical !== address && !address.includes('/read/cv')) throw Error('返回的文章与当前动态不一致');
    const body = root.querySelector('.opus-module-content, #article-content, .article-holder');
    if (!body || body.closest(HIDDEN)) throw Error('原文页没有可读正文，请打开原文确认登录和阅读权限');
    const scope = body.closest('.opus-detail, .article-container') || body;
    const gates = scope.querySelectorAll('[class*="paywall"], [class*="charging"], [class*="locked"], [class*="onlyfans"]');
    if ([...gates].some(gate => !gate.closest(HIDDEN) && /解锁|充电后|充电可见|开通后/.test(readText(gate)))) {
      throw Error('正文需要阅读权限，请打开原文确认');
    }
    const title = clean(root.querySelector('.opus-module-title__text, .article-title, h1.title')?.textContent);
    body.querySelectorAll(HIDDEN + ', script, style, template, noscript, iframe, svg, video, audio, button, .opus-para-pic, .img-box')
      .forEach(el => el.remove());
    const emoji = new Set();
    body.querySelectorAll('img').forEach(el => {
      const label = el.closest('[class*="emoji"]') ? clean(el.alt) : '';
      if (label) emoji.add(label);
      el.replaceWith(label);
    });
    body.querySelectorAll('br').forEach(el => el.replaceWith('\n'));
    body.querySelectorAll('p, li, blockquote, pre, h1, h2, h3, h4, h5, h6, div, tr').forEach(el => el.append('\n\n'));
    const paragraphs = clean(body.textContent).split(/\n\s*\n/).map(clean).filter(line => line && line !== '[图片]');
    if (!paragraphs.length) throw Error('这篇文章没有可读的文字正文，请打开原文查看');
    const bodyText = paragraphs.join('\n\n');
    const text = title && articleKey(title) !== articleKey(paragraphs[0]) ? title + '\n\n' + bodyText : bodyText;
    const complete = matchesArticle(preview, title, bodyText, emoji);
    if (/(?:…|\.{3})\s*(?:查看|阅读)?全文$/.test(text) || (!complete && !isLonger(text, preview))) {
      throw Error('原文页只返回了摘要或内容不匹配，请打开原文确认');
    }
    return { text, complete };
  }

  function createContent(getNode, update) {
    const cache = new Map();

    function view(item) {
      let entry = cache.get(item.key);
      if (entry?.complete && entry.brief !== item.content) {
        cache.delete(item.key);
        entry = null;
      }
      return {
        text: (entry?.expanded || entry?.complete ? entry.full : entry?.brief) || item.content,
        expanded: entry?.expanded ?? item.expanded,
        complete: !!entry?.complete,
        expandable: !entry?.complete && (!!entry || item.expandable),
        error: entry?.error || '', loading: !!entry?.controller
      };
    }

    async function fromArticle(item, signal) {
      let address = articleAddress(originalLink(item));
      const node = getNode(item);
      if (!address && node) {
        // Some cards only expose a public ID after their own comment component mounts.
        showNativeComments(node);
        address = await waitForCard(node, () => {
          if (getNode(item) !== node) throw Error('原列表已更新，请从新列表打开文章');
          return articleAddress(originalLink(extractSource(node, item)));
        }, signal, 4500, '没有找到文章链接，请打开原动态查看');
      }
      if (!address) throw Error('没有找到文章链接，请打开原动态查看');
      const response = await request(address, signal);
      const final = response.finalUrl ? articleAddress(response.finalUrl) : address;
      if (!final || (final !== address && !(address.includes('/read/cv') && final.includes('/opus/')))) {
        throw Error('文章链接已跳转，请打开原文确认');
      }
      return articleText(response.responseText, final, item.content);
    }

    async function load(item, signal) {
      const node = getNode(item);
      const action = node && findExpandControl(node, !item.article);
      const label = clean(action?.textContent);
      // “全文” on article previews usually navigates away. Only click known inline expanders.
      if (action && !action.closest('a[href]') && /^展开(?:全文)?$/.test(label) && !(item.article && originalLink(item))) {
        action.click();
        try {
          return await waitForCard(node, () => {
            const current = extractSource(node, item);
            if (current.key !== item.key) throw Error('原动态已变化，请更新列表后重试');
            if (isLonger(current.content, item.content) || (current.expanded &&
              proseKey(current.content).length > proseKey(item.content).length)) return { text: current.content };
          }, signal, 6500, '原页面没有展开正文，请重试或打开原动态');
        } catch (error) {
          if (signal.aborted || getNode(item) !== node || (!item.article && !articleAddress(originalLink(item)))) throw error;
        }
      }
      return fromArticle(item, signal);
    }

    async function toggle(item) {
      let entry = cache.get(item.key);
      if (!entry) {
        // The user may have expanded this post before enabling the reader.
        const brief = item.expanded ? item.content.slice(0, Math.min(140, Math.ceil(item.content.length / 2))).trimEnd() + '…' : item.content;
        entry = { brief, full: item.expanded ? item.content : '', expanded: item.expanded };
        cache.set(item.key, entry);
      }
      if (entry.controller) {
        entry.controller.abort();
        entry.controller = null;
        update();
        return;
      }
      if (entry.full) {
        entry.expanded = !entry.expanded;
        update();
        return;
      }
      const controller = new AbortController();
      entry.error = '';
      entry.controller = controller;
      update();
      try {
        const { text, complete = false } = await load(item, controller.signal);
        if (controller.signal.aborted) return;
        // Keep the feed's line spacing when the detail page only changes paragraph markup.
        entry.full = complete && !item.article && articleKey(text) === articleKey(item.content) ? item.content : text;
        entry.complete = complete;
        entry.expanded = !complete;
      } catch (error) {
        if (!controller.signal.aborted) entry.error = error.message;
      } finally {
        if (entry.controller === controller) {
          entry.controller = null;
          update();
        }
      }
    }

    function retain(keys) {
      for (const [key, entry] of cache) {
        if (!keys.has(key)) {
          cache.delete(key);
          entry.controller?.abort();
          entry.controller = null;
        }
      }
    }
    return { view, toggle, retain };
  }

  // ── comments ──
  function deepAll(root, selector) {
    const matches = [...root.querySelectorAll(selector)];
    if (root.shadowRoot) matches.push(...deepAll(root.shadowRoot, selector));
    for (const el of root.querySelectorAll('*')) {
      if (el.shadowRoot) matches.push(...deepAll(el.shadowRoot, selector));
    }
    return matches;
  }

  function visibleComments(node) {
    const area = node && firstOwned(node, [COMMENTS], RICH);
    if (!area) return [];
    if (firstOwned(node, ['bili-comments[data-params]'], RICH) && !commentParams(node)) return [];
    const rows = deepAll(area, '.root-reply-container, .sub-reply-item, bili-comment-renderer, .reply-item, .comment-item');
    if (!rows.length) rows.push(...deepAll(area, 'bili-comment-thread-renderer'));
    const seen = new Set();
    const results = [];
    for (const row of rows) {
      const read = selector => readText(deepAll(row, selector)[0]);
      const author = read('.user-name, .sub-user-name, #user-name, [class*="user-name"], [class*="username"]') || '匿名用户';
      const content = read('.reply-content, .sub-reply-content, #contents, #content, [class*="reply-content"]');
      const id = JSON.stringify([author, content]);
      if (!content || seen.has(id)) continue;
      seen.add(id);
      results.push({ id, author, content, time: read('.reply-time, #pubdate'), isReply: row.matches('.sub-reply-item') });
    }
    return results;
  }

  async function resolveComments(item, getNode, signal) {
    const node = getNode(item);
    const params = (node && commentParams(node)) || item.params;
    if (params) return params;
    if (item.dynamicId) {
      try {
        const data = await requestData('/x/polymer/web-dynamic/v1/detail?id=' + item.dynamicId, signal);
        const basic = data.item?.basic;
        const type = String(basic?.comment_type);
        if ((!data.item?.id_str || data.item.id_str === item.dynamicId) && isId(type) && isId(basic?.comment_id_str)) {
          return { type, oid: basic.comment_id_str };
        }
        throw Error('未能确认这条动态的评论区');
      } catch (error) {
        if (signal.aborted || !node || !findCommentControl(node)) throw error;
      }
    }
    if (!node) throw Error('原列表已更新，请从新列表打开评论');
    if (!findCommentControl(node) && !firstOwned(node, [COMMENTS], RICH)) throw Error('未找到这条动态的评论入口');
    showNativeComments(node);
    return waitForCard(node, () => {
      if (getNode(item) !== node) throw Error('原列表已更新，请从新列表打开评论');
      return commentParams(node);
    }, signal, 4500, '评论区尚未就绪，请重试或打开原动态');
  }

  function commentPage(data, state) {
    const { cursor, replies } = data;
    const next = String(cursor?.next ?? '');
    if (typeof cursor?.is_end !== 'boolean' || (replies != null && !Array.isArray(replies)) ||
      (!cursor.is_end && (!/^\d+$/.test(next) ||
        (typeof cursor.next === 'number' && !Number.isSafeInteger(cursor.next))))) {
      throw Error('评论响应不完整，请重试');
    }
    const rows = [], seen = new Set(state.ids);
    function add(reply, isReply) {
      const content = clean(reply?.content?.message);
      if (!content) return;
      const author = clean(reply?.member?.uname) || '匿名用户';
      const id = String(reply.rpid_str || reply.rpid || JSON.stringify([author, reply.ctime, content]));
      if (seen.has(id)) return;
      seen.add(id);
      const time = clean(reply.reply_control?.time_desc) || (reply.ctime ? formatClock(reply.ctime * 1000) : '');
      rows.push({ id, author, content, time, like: Number(reply.like) || 0, isReply });
    }
    for (const reply of replies || []) {
      add(reply, false);
      if (Array.isArray(reply?.replies)) for (const child of reply.replies) add(child, true);
    }
    if (!cursor.is_end && (state.cursors.has(next) || !rows.length)) throw Error('没有取得下一批评论，请稍后重试');
    return { rows, next, end: cursor.is_end, total: Number(cursor.all_count) || 0 };
  }

  function commentMarkup(row) {
    return `<article class="comment${row.isReply ? ' nested' : ''}">
      <header><strong>${esc(row.author)}</strong><span>${esc(row.time)}</span>
        ${row.like ? `<span class="likes">${esc(row.like)} 赞</span>` : ''}</header>
      <div class="prose">${esc(row.content)}</div></article>`;
  }

  function createComments({ panel, getNode, update, openOriginal }) {
    const sessions = new Map();
    let active = null;
    panel.innerHTML = `<header class="panel-title">
        <h2 id="comment-title">评论</h2><button class="icon" data-action="reload" aria-label="刷新评论" title="刷新评论">${icon('refresh')}</button>
        <button class="icon" data-action="close" aria-label="关闭评论" title="关闭评论 (Esc)">${icon('close')}</button></header>
      <div class="comment-context"></div><div class="comment-list" tabindex="0" aria-label="评论列表"></div>
      <footer><div class="comment-status" role="status"></div><div class="comment-tools">
        <button data-action="page" class="secondary"></button>
        <button data-action="original" class="link">打开原动态 ${icon('outside')}</button></div></footer>`;
    const find = selector => panel.querySelector(selector);
    const list = find('.comment-list');
    const pageButton = find('[data-action="page"]');
    const closeButton = find('[data-action="close"]');

    function render(reset = false) {
      const state = active;
      if (!state) return;
      const { item, rows, fallback, loading, error, total, end } = state;
      const comments = fallback || rows;
      setText(find('h2'), '评论' + (total ? ' · ' + total : ''));
      setText(find('.comment-context'), `${item.author} · ${item.content.slice(0, 72)}`);
      if (reset) list.replaceChildren();
      const append = comments.slice(list.childElementCount);
      if (append.length) list.insertAdjacentHTML('beforeend', append.map(commentMarkup).join(''));
      list.setAttribute('aria-busy', String(loading));
      find('[data-action="reload"]').disabled = loading;
      pageButton.disabled = loading;
      pageButton.hidden = !error && (end || (loading && !comments.length));
      setText(pageButton, loading ? '加载中…' : error ? '重试' : '继续加载');
      const message = loading ? '正在读取评论…' : error || (end
        ? (rows.length ? '已读到最后一条评论' : '还没有文字评论') : `已加载 ${rows.length} 条评论`);
      setText(find('.comment-status'), message);
    }

    async function load(reset = false) {
      const state = active;
      if (!state || state.loading || (!reset && state.end && !state.error)) return;
      const controller = new AbortController();
      const { signal } = controller;
      state.controller = controller;
      state.loading = true;
      state.error = '';
      state.retryReset = reset;
      render();
      try {
        const target = state.target || await resolveComments(state.item, getNode, signal);
        if (signal.aborted) return;
        state.target = target;
        const cursor = reset ? '0' : state.next;
        const query = new URLSearchParams({ type: target.type, oid: target.oid, next: cursor, mode: '3' });
        const data = await requestData('/x/v2/reply/main?' + query, signal);
        if (signal.aborted) return;
        const base = reset ? { ids: new Set(), cursors: new Set(['0']) } : state;
        const page = commentPage(data, base);
        if (reset) Object.assign(state, { ...base, rows: [] });
        for (const row of page.rows) {
          state.rows.push(row);
          state.ids.add(row.id);
        }
        state.cursors.add(page.next);
        state.next = page.next;
        state.end = page.end;
        state.total = page.total;
        state.loaded = true;
        if (reset || state.fallback) {
          list.replaceChildren();
          list.scrollTop = 0;
        }
        state.fallback = null;
      } catch (error) {
        if (signal.aborted) return;
        state.error = error.message;
        if (!state.rows.length) {
          const existing = visibleComments(getNode(state.item));
          if (existing.length) {
            state.fallback = existing;
            list.replaceChildren();
            state.error = '暂时只能显示原页面已加载的评论';
          }
        }
      } finally {
        if (state.controller === controller) {
          state.controller = null;
          state.loading = false;
          if (state === active) render();
        }
      }
    }

    function close(restoreFocus = true) {
      if (!active) return;
      const state = active;
      state.top = list.scrollTop;
      state.controller?.abort();
      state.controller = null;
      state.loading = false;
      active = null;
      panel.hidden = true;
      setText(find('.comment-context'), '');
      list.replaceChildren();
      if (restoreFocus) {
        const trigger = panel.getRootNode().querySelector('.post.selected [data-cmd="comment"]');
        update();
        trigger?.focus({ preventScroll: true });
      }
    }

    function toggle(item) {
      if (active?.item.key === item.key) return close();
      close(false);
      active = sessions.get(item.key) || {
        rows: [], ids: new Set(), cursors: new Set(['0']), top: 0, next: '0', total: 0
      };
      active.item = item;
      sessions.delete(item.key);
      sessions.set(item.key, active);
      if (sessions.size > 12) sessions.delete(sessions.keys().next().value);
      panel.hidden = false;
      update();
      render(true);
      list.scrollTop = active.top;
      closeButton.focus({ preventScroll: true });
      if (!active.loaded && !active.error) load();
    }

    function retain(keys) {
      if (active && !keys.has(active.item.key)) close(false);
      for (const key of sessions.keys()) if (!keys.has(key)) sessions.delete(key);
    }

    closeButton.onclick = () => close();
    find('[data-action="reload"]').onclick = () => load(true);
    pageButton.onclick = () => load(active?.error && active.retryReset);
    find('[data-action="original"]').onclick = () => openOriginal(active.item, active.target);
    return { get key() { return active?.item.key; }, toggle, close, retain };
  }

  // ── dialogs ──
  const checked = enabled => enabled ? 'checked' : '';

  function newGroups(input) {
    const result = unique(input.value.split(/[,，\n]/).map(clean).filter(Boolean));
    if (result.some(name => reservedNames.includes(name))) throw Error('all 和 ungrouped 是筛选保留字，请换个名称');
    return result;
  }

  function downloadBackup(value) {
    const json = JSON.stringify(value, null, 2);
    const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
    const a = document.createElement('a');
    a.href = url;
    a.download = 'bilibili-office-reader-' + new Date().toISOString().slice(0, 10) + '.json';
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function createDialogs({ root, settings, changed, toast }) {
    const app = root.querySelector('#app');
    const layer = root.querySelector('#modal');
    const find = selector => layer.querySelector(selector);
    let previous;

    function close() {
      if (layer.hidden) return;
      layer.hidden = true;
      layer.replaceChildren();
      app.inert = false;
      previous?.focus({ preventScroll: true });
      previous = null;
    }

    function showError(reason) {
      const error = find('[role="alert"]');
      if (error) {
        setText(error, reason.message || '未能保存，请重试');
        error.focus({ preventScroll: true });
      }
    }

    function finish(message) {
      close();
      changed();
      toast(message);
    }

    function open(title, body, save) {
      if (layer.hidden) previous = root.activeElement;
      layer.innerHTML = `<section class="dialog" role="dialog" aria-modal="true" aria-labelledby="dialog-title">
        <header class="panel-title"><h2 id="dialog-title">${esc(title)}</h2>
          <button class="icon" aria-label="关闭" data-close>${icon('close')}</button></header>
        <form autocomplete="off">
          <div class="fields">${body}</div>
          <div role="alert" tabindex="-1"></div>
          <footer><button type="button" data-close class="secondary">取消</button><button type="submit" class="primary">保存</button></footer>
        </form></section>`;
      layer.hidden = false;
      app.inert = true;
      for (const control of layer.querySelectorAll('input, select')) {
        control.name = control.id || (control.type === 'checkbox' ? 'group' : 'group-name');
      }
      find('form').onsubmit = event => {
        event.preventDefault();
        try {
          save();
          finish('已保存');
        } catch (error) { showError(error); }
      };
      find('[data-focus], input:not([type="file"]), select')?.focus();
    }

    layer.onclick = event => {
      if (event.target === layer || event.target.closest('[data-close]')) close();
    };
    layer.onkeydown = event => trapTab(event, layer);

    function assign(item) {
      const value = settings.value;
      const selected = groupsFor(value, item);
      const choices = value.groups.map(name =>
        `<label class="choice"><input type="checkbox" value="${esc(name)}" ${checked(selected.includes(name))}>${esc(name)}</label>`
      ).join('');
      open('设置分组 · ' + item.author, `
        ${choices ? `<div class="choices">${choices}</div>` : '<p>新建一个分组，就能单独看这位 UP 主的动态。</p>'}
        <label class="field">新建并加入<input id="new-groups" type="text" placeholder="多个名称用逗号分隔"></label>`, () => {
        const names = [...layer.querySelectorAll(':checked')].map(input => input.value);
        settings.save(assignGroups(value, item, names, newGroups(find('#new-groups'))));
      });
    }

    function manage() {
      const value = settings.value;
      const rows = value.groups.map(name => `<div class="group-row" data-group="${esc(name)}">
          <input type="text" aria-label="分组名称" value="${esc(name)}">
          <label class="choice"><input type="checkbox" ${checked(value.alertGroups.includes(name))}>提醒</label>
          <button type="button" class="link" data-remove>删除</button></div>`).join('');
      open('管理分组', `<p>选中「提醒」后，这个分组有新动态时会在页内提示。</p>
        ${rows ? `<div class="rows">${rows}</div>` : ''}
        <label class="field">新建分组<input type="text" id="new-groups" placeholder="例如 财经，游戏"></label>`, () => {
        const map = new Map(), alerts = [];
        for (const row of layer.querySelectorAll('.group-row:not(.removed)')) {
          const old = row.dataset.group;
          const name = clean(row.querySelector('input').value);
          if (!name) throw Error('分组名不能为空，不需要的分组可点击删除');
          if (name !== old && reservedNames.includes(name)) throw Error('请换一个分组名');
          map.set(old, name);
          if (row.querySelector('input:checked')) alerts.push(name);
        }
        settings.save(renameGroups(value, map, newGroups(find('#new-groups')), alerts));
      });
      for (const button of layer.querySelectorAll('[data-remove]')) {
        button.onclick = () => {
          const row = button.closest('.group-row');
          const removing = row.classList.toggle('removed');
          for (const field of row.querySelectorAll('input')) field.disabled = removing;
          setText(button, removing ? '撤销' : '删除');
        };
      }
    }

    function preferences() {
      const value = settings.value, p = value.preferences;
      const options = (values, current, suffix) => values.map(n =>
        `<option value="${n}" ${n === current ? 'selected' : ''}>${n}${suffix}</option>`).join('');
      open('阅读设置', `<div class="field-pair">
        <label class="field">正文字号<select id="font">${options(fontSizes, p.fontSize, ' px')}</select></label>
        <label class="field">行距<select id="height">${options(lineHeights, p.lineHeight, ' 倍')}</select></label></div>
        <div class="sample">把今天想看的动态，留在手边。<br>文字读着舒服就好。</div>
        <section><div class="between">
            <label class="choice"><input id="auto" type="checkbox" ${checked(value.autoRefresh)}>空闲时自动检查</label>
            <select id="minutes" aria-label="检查间隔">${options(intervals, value.refreshMinutes, ' 分钟')}</select>
          </div><p>离开页面时暂停，切回来时检查是否已到时间。</p></section>
        <section>
          <label class="choice"><input id="notifications" type="checkbox" ${checked(p.notifications)}>接收分组系统通知</label>
          <label class="choice"><input id="preview" type="checkbox" ${checked(p.preview)}>在通知中显示作者和正文摘要</label>
          <p>提醒分组可在「管理分组」中选择。</p>
        </section>
        <section><div class="backup"><strong>配置备份</strong>
          <button class="link" type="button" id="export">导出</button><button class="link" type="button" id="import">导入</button>
          <input type="file" hidden id="file" accept=".json,application/json">
          ${GM_getValue(storageKey('before-import'), '') ? '<button type="button" class="link" id="undo">撤销导入</button>' : ''}
        </div><p>包含分组、作者归属和已保存的偏好。</p><div id="import-choice" hidden></div></section>`, () => {
        settings.save({
          autoRefresh: find('#auto').checked, refreshMinutes: Number(find('#minutes').value),
          preferences: {
            fontSize: Number(find('#font').value), lineHeight: Number(find('#height').value),
            notifications: find('#notifications').checked, preview: find('#preview').checked
          }
        });
      });
      const preview = () => {
        find('.sample').style.fontSize = find('#font').value + 'px';
        find('.sample').style.lineHeight = find('#height').value;
        find('#minutes').disabled = !find('#auto').checked;
        find('#preview').disabled = !find('#notifications').checked;
      };
      find('form').onchange = preview;
      preview();
      find('#export').onclick = () => downloadBackup(value);
      find('#import').onclick = () => find('#file').click();
      find('#undo')?.addEventListener('click', () => {
        try { settings.undo(); finish('已恢复到上一次导入前'); } catch (error) { showError(error); }
      });
      const file = find('#file'), choice = find('#import-choice');
      file.onchange = async () => {
        const selected = file.files[0];
        if (!selected) return;
        file.value = '';
        choice.hidden = true;
        try {
          const input = validateBackup(JSON.parse(await selected.text()));
          if (!choice.isConnected) return;
          setText(find('[role="alert"]'), '');
          choice.innerHTML = `<p>读到 ${input.groups.length} 个分组、${Object.keys(input.authorGroups).length} 位作者。替换会覆盖现有分组和设置。</p>
            <button class="secondary" type="button" data-merge>合并分组</button>
            <button class="secondary" type="button" data-replace>全部替换</button>`;
          choice.hidden = false;
          choice.onclick = event => {
            const button = event.target.closest('button');
            if (!button) return;
            try { settings.restore(input, button.hasAttribute('data-merge')); finish('导入成功，可在阅读设置里撤销'); }
            catch (error) { showError(error); }
          };
          choice.querySelector('button').focus();
        } catch (error) {
          if (choice.isConnected) showError(error instanceof SyntaxError ? Error('无法解析文件，请选择 JSON 备份') : error);
        }
      };
    }

    return { assign, manage, preferences, close, get opened() { return !layer.hidden; } };
  }

  // ── view ──
  const symbols = {
    mark: 'M3 5.5 12 2l9 3.5-9 3.6zM3 11.8l9 3.6 9-3.6M3 18l9 3.6 9-3.6',
    search: 'M17 10.5a6.5 6.5 0 1 1-13 0 6.5 6.5 0 1 1 13 0ZM16 16l5 5',
    close: 'M6 6l12 12M6 18 18 6',
    refresh: 'M20 11A8 8 0 0 0 6.2 6L4 8m0-5v5h5M4 13a8 8 0 0 0 13.8 5L20 16m0 5v-5h-5',
    settings: 'M3 7h3m5 0h10M3 17h10m5 0h3M11 7a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Zm7 10a2.5 2.5 0 1 1-5 0 2.5 2.5 0 1 1 5 0Z',
    original: 'M13 4H4v16h9M9 12h12m-4-4 4 4-4 4',
    outside: 'M6 18 18 6M7 6h11v11',
    group: 'M3 6a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
    all: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
    ungrouped: 'M4 6h16M4 12h16M4 18h9',
    bell: 'M6 9a6 6 0 0 1 12 0c0 5 2 6 2 8H4c0-2 2-3 2-8ZM10 20q2 2 4 0',
    tag: 'M3 4v8l9.5 9.5 9-9L12 3H4zM8 8h.1',
    comment: 'M4 6a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2h-8l-6 3zM8 9h8M8 13h5',
    down: 'M6 9l6 6 6-6',
    up: 'M6 15l6-6 6 6',
    top: 'M12 20V5M5 12l7-7 7 7',
    manage: 'M4 15 15 4a2.83 2.83 0 0 1 4 4L8 19l-5 1zM13 6l4 4M13 20h7'
  };

  function icon(name) {
    return `<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none"
      stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.7"><path d="${symbols[name]}"/></svg>`;
  }

  function layout() {
    return `<style>${READER_CSS}</style>
      <div id="app">
        <button class="skip" data-cmd="skip">跳到动态列表</button>
        <header class="mast">
          <div class="mast-inner">
            <h1>${icon('mark')}信息动态</h1>
            <div class="search">
              ${icon('search')}<input type="search" id="search" name="search" aria-label="搜索已加载的动态或 UP 主"
                placeholder="搜索动态或作者…" autocomplete="off" spellcheck="false">
              <button data-cmd="clear-search" class="icon" aria-label="清空搜索" hidden>${icon('close')}</button>
            </div>
            <div class="tools">
              <button class="tool" data-cmd="settings" title="阅读设置" aria-label="阅读设置">${icon('settings')}<span>设置</span></button>
              <button class="tool" data-cmd="original" title="返回 B 站原版 (Alt+B)" aria-label="返回 B 站原版">${icon('original')}<span>原版</span></button>
            </div>
          </div>
        </header>
        <div class="workspace">
          <nav id="groups" aria-label="UP 主分组">
            <div class="nav-head"><h2>我的分组</h2></div>
            <div class="group-list"></div>
            <button class="manage" data-cmd="manage">${icon('manage')}管理分组</button>
            <div class="stats"></div>
          </nav>
          <main>
            <div class="toolbar">
              <select id="group-select" name="group" aria-label="按 UP 主分组筛选"></select>
              <button data-cmd="manage" class="icon compact-manage" title="管理分组" aria-label="管理分组">${icon('manage')}</button>
              <div class="filters" role="group" aria-label="内容类型">
                ${[...filterLabels].map(([key, label]) => `<button data-filter="${key}">${label}</button>`).join('')}
              </div>
              <div class="updates">
                <span id="refresh-status" role="status" aria-live="polite"></span>
                <div class="pending" aria-live="polite" hidden><button data-cmd="reveal"></button></div>
                <button class="check" data-cmd="check" title="检查更新" aria-label="检查更新">${icon('refresh')}<span>检查更新</span></button>
              </div>
            </div>
            <div id="scroll" tabindex="0" role="region" aria-label="动态列表">
              <div id="feed"></div>
              <div class="empty" hidden><h2></h2><p></p>
                <button data-cmd="reset" class="secondary">清除筛选</button></div>
              <footer class="feed-footer"><button data-cmd="more" class="secondary">加载更早动态</button></footer>
            </div>
            <button data-cmd="top" class="icon top" aria-label="回到顶部" title="回到顶部" hidden>${icon('top')}</button>
          </main>
          <aside id="comments" aria-labelledby="comment-title" hidden></aside>
        </div>
      </div>
      <div id="modal" hidden></div><div id="toast" role="status" aria-live="polite"></div>`;
  }

  function renderGroups(root, value, counts) {
    const buttons = root.querySelector('.group-list'), select = root.querySelector('#group-select');
    const entries = [
      ['all', '全部 UP 主', 'all'],
      ...value.groups.map(name => [name, name, 'group']),
      ['ungrouped', '未分组', 'ungrouped']
    ];
    const html = entries.map(([name, label, glyph]) => {
      const alert = value.alertGroups.includes(name) ? `<span class="alert-icon" title="已开启提醒">${icon('bell')}</span>` : '';
      return `<button data-group="${esc(name)}" title="${esc(label)}" aria-pressed="${value.groupFilter === name}">
        ${icon(glyph)}<span class="group-name">${esc(label)}</span>${alert}<span class="count">${counts.get(name) || 0}</span></button>`;
    }).join('');
    if (buttons.signature !== html) {
      const focus = root.activeElement;
      const group = buttons.contains(focus) ? focus.dataset.group : null;
      buttons.innerHTML = html;
      buttons.signature = html;
      if (group) [...buttons.children].find(button => button.dataset.group === group)?.focus({ preventScroll: true });
    }
    if (select.groups !== value.groups) {
      select.innerHTML = entries.map(([name, label]) => `<option value="${esc(name)}">${esc(label)}</option>`).join('');
      select.groups = value.groups;
    }
    select.value = value.groupFilter;
  }

  function itemMarkup(item, groups, body) {
    const { author, time, title, article, images, kind } = item;
    const tags = groups.map(name => `<button class="tag" data-group="${esc(name)}">${esc(name)}</button>`).join('');
    const type = article ? '文章' : kind === 'video' ? '视频' : images ? '图片 ' + images : '';
    const stamp = time.replace(/\s*[·•]?\s*(?:投稿了(?:文章|专栏|视频)|发布了文章)$/, '').trim();
    const url = originalLink(item);
    const linkText = article ? '打开原文' : url && url === item.videoLink ? '打开视频' : '打开原动态';
    let content = body.text, heading = '';
    if (article && content.includes('\n')) {
      const first = clean(content.split('\n', 1)[0]);
      if (first && first.length <= 72) {
        heading = first;
        content = content.slice(content.indexOf('\n') + 1).trim();
        if (articleKey(content.split('\n', 1)[0]) === articleKey(first)) content = content.slice(content.split('\n', 1)[0].length).trim();
      }
    }
    const expandText = body.loading ? '取消加载' : body.error ? '重试展开' : body.expanded ? '收起全文' : '展开全文';
    const paragraphs = content.split(/\n\s*\n/).map(line => `<p>${esc(line)}</p>`).join('\n\n');
    return `<header class="byline${body.expanded ? ' sticky' : ''}">
        <strong>${esc(author)}</strong>${tags}
        <span class="meta">${esc([stamp, type].filter(Boolean).join(' · '))}</span>
        ${body.expanded ? `<button class="quick-fold" data-cmd="fold" aria-expanded="true">收起全文${icon('up')}</button>` : ''}
        <button data-cmd="assign" class="assign" title="设置分组" aria-label="给${esc(author)}设置分组">${icon('tag')}<span>分组</span></button>
      </header>
      <div class="post-body">
        ${heading ? `<h3>${esc(heading)}</h3>` : ''}<div class="prose paragraphs">${paragraphs}</div>
        ${title ? `<div class="video-title">${esc(title)}</div>` : ''}
      </div>
      ${body.loading || body.error ? `<p class="post-status" role="status">${esc(body.error || '正在读取全文…')}</p>` : ''}
      <footer class="actions">
        ${body.complete ? '<span role="status">已是全文</span>' : ''}
        ${body.expandable ? `<button data-cmd="expand" aria-expanded="${body.expanded}">${expandText}${icon(body.expanded ? 'up' : 'down')}</button>` : ''}
        <button data-cmd="comment" aria-controls="comments" aria-expanded="false">${icon('comment')}<span></span></button>
        ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${linkText}${icon('outside')}</a>`
          : `<button data-cmd="open">${linkText}${icon('outside')}</button>`}
      </footer>`;
  }

  // Keep existing nodes and selections intact when only counts, other cards or the drawer change.
  function createFeed(root, container) {
    const rows = new Map();
    const owners = new WeakMap();

    function draw(items, activeKey) {
      const keep = new Set(items.map(({ item }) => item.key));
      for (const [key, row] of rows) {
        if (keep.has(key)) continue;
        row.node.remove();
        rows.delete(key);
      }
      let cursor = container.firstElementChild;
      for (const { item, groups, body } of items) {
        const key = item.key;
        let row = rows.get(key);
        if (!row) {
          const node = document.createElement('article');
          node.className = 'post';
          row = { node };
          rows.set(key, row);
          owners.set(node, row);
        }
        const { node } = row;
        if (row.item !== item || row.groups !== groups || row.text !== body.text ||
          row.loading !== body.loading || row.error !== body.error || row.expanded !== body.expanded || row.complete !== body.complete) {
          const focus = root.activeElement;
          const command = node.contains(focus) && focus.dataset.cmd;
          node.innerHTML = itemMarkup(item, groups, body);
          Object.assign(row, { item, groups, text: body.text, loading: body.loading, error: body.error, expanded: body.expanded, complete: body.complete });
          row.button = node.querySelector('[data-cmd="comment"]');
          row.active = null;
          if (command) {
            const control = node.querySelector(`[data-cmd="${command === 'fold' ? 'expand' : command}"]`);
            (control || row.button).focus({ preventScroll: true });
          }
        }
        if (row.active !== (key === activeKey)) {
          row.active = key === activeKey;
          row.button.setAttribute('aria-expanded', String(row.active));
          setText(row.button.querySelector('span'), row.active ? '收起评论' : '查看评论' + (item.commentCount ? ' ' + item.commentCount : ''));
          node.classList.toggle('selected', row.active);
        }
        if (node !== cursor) container.insertBefore(node, cursor);
        cursor = node.nextElementSibling;
      }
    }
    return { draw, itemFor: target => owners.get(target.closest('.post'))?.item };
  }

  // ── reader ──
  function selectPosts(items, value, query, content) {
    const counts = new Map();
    const visible = [];
    const increment = name => counts.set(name, (counts.get(name) || 0) + 1);
    for (const item of items) {
      if (value.filter === 'no-video' && item.kind === 'video') continue;
      if (value.filter === 'text-only' && item.kind !== 'text') continue;
      const body = content.view(item);
      if (query && !normalizeText([item.author, item.title, body.text].join('\n')).includes(query)) continue;
      const groups = groupsFor(value, item);
      increment('all');
      for (const name of groups) increment(name);
      if (!groups.length) increment('ungrouped');
      if (value.groupFilter === 'all' || groups.includes(value.groupFilter) ||
        (value.groupFilter === 'ungrouped' && !groups.length)) visible.push({ item, groups, body });
    }
    return { visible, counts };
  }

  function createReader(host, exit) {
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = layout();
    const find = selector => root.querySelector(selector);
    const app = find('#app'), scroll = find('#scroll'), search = find('#search');
    const panel = find('#comments');
    const feed = createFeed(root, find('#feed'));
    const settings = createSettings();
    const events = new AbortController();
    const { signal } = events;
    const timeline = createTimeline({ settings, reading, update, notice, toast });
    const comments = createComments({ panel, getNode: timeline.getNode, update, openOriginal });
    const content = createContent(timeline.getNode, update);
    const dialogs = createDialogs({ root, settings, changed, toast });
    const narrow = window.matchMedia?.('(max-width: 1119px)');
    let toastTimer, titleTimer, previousTitle, alertTitle;
    let query = '';

    function reading() {
      return scroll.scrollTop > 4 || comments.key || dialogs.opened || query ||
        !!find('.post [data-cmd="expand"][aria-expanded="true"]') || !window.getSelection()?.isCollapsed;
    }

    function toast(message) {
      const output = find('#toast');
      clearTimeout(toastTimer);
      setText(output, message);
      toastTimer = setTimeout(() => setText(output, ''), 4200);
    }

    function resetTitle() {
      clearTimeout(titleTimer);
      if (alertTitle && document.title === alertTitle) document.title = previousTitle;
      alertTitle = '';
    }

    function notice(items) {
      const value = settings.value;
      const counts = new Map();
      const matches = items.filter(item => {
        const hit = groupsFor(value, item).filter(name => value.alertGroups.includes(name));
        for (const name of hit) counts.set(name, (counts.get(name) || 0) + 1);
        return hit.length;
      });
      if (!matches.length) {
        if (!reading()) toast(`有 ${items.length} 条新动态`);
        return;
      }
      const summary = [...counts].map(([name, count]) => `${name} ${count} 条`).join('、');
      toast(`分组更新 · ${summary}`);
      resetTitle();
      previousTitle = document.title;
      document.title = alertTitle = `（${matches.length} 条新动态）${previousTitle}`;
      titleTimer = setTimeout(resetTitle, 30000);
      if (!value.preferences.notifications) return;
      const preview = matches.slice(0, 2).map(item => item.author + ' · ' + item.content.slice(0, 42)).join('\n');
      try {
        GM_notification({
          title: '分组更新 · ' + summary,
          text: value.preferences.preview ? preview : `有 ${matches.length} 条新动态`,
          timeout: 10000,
          onclick: () => {
            if (signal.aborted) return;
            window.focus();
            const first = counts.keys().next().value;
            if (!settings.value.groups.includes(first)) return;
            dialogs.close();
            timeline.reveal();
            filter({ groupFilter: first }, true);
          }
        });
      } catch { /* The page alert remains available if system notifications are disabled. */ }
    }

    function openOriginal(item, target) {
      const href = originalLink({ ...item, params: target || item.params });
      if (href) {
        window.open(href, '_blank', 'noopener,noreferrer');
        return;
      }
      const node = timeline.getNode(item);
      const time = node && firstOwned(node, [TIMESTAMP], COMMENTS + ', ' + RICH + ', .bili-dyn-content');
      if (time) {
        time.click();
        toast('已点击原页面的时间链接。若未打开，可按 Alt+B 切回原版');
      } else toast('未找到原动态入口，请按 Alt+B 切回原版');
    }

    function updateStatus(total, shown) {
      const { busy, message, checked, pending, loading, display } = timeline.state;
      const { autoRefresh, refreshMinutes } = settings.value;
      const check = find('[data-cmd="check"]'), more = find('[data-cmd="more"]');
      check.disabled = more.disabled = !!busy || loading;
      check.classList.toggle('busy', busy === 'check');
      setText(check.querySelector('span'), busy === 'check' ? '检查中…' : '检查更新');
      const status = find('#refresh-status');
      status.classList.toggle('problem', !!message);
      const lastCheck = busy === 'check' ? `上次 ${formatClock(checked)}` : `${formatClock(checked)} 已检查`;
      setText(status, message || (loading ? '正在读取动态…' : checked ? lastCheck : `显示 ${shown} 条`));
      more.hidden = loading || (!total && !display.first);
      setText(more, busy === 'more' ? '正在加载…' : '加载更早动态');
      const stats = find('.stats');
      const { live, charging, empty } = display.skipped;
      const skipped = live + charging + empty;
      const mode = autoRefresh ? `空闲 ${refreshMinutes} 分钟后检查` : '手动检查更新';
      setText(stats, `已加载 ${total} 条${skipped ? ' · 已过滤 ' + skipped + ' 条' : ''}\n${mode}`);
      stats.title = `隐藏了 ${live} 条直播、${charging} 条需解锁内容和 ${empty} 条空动态`;
      find('.pending').hidden = !pending;
      if (pending) {
        const posts = timeline.pendingPosts();
        const { visible } = selectPosts(posts, settings.value, query, content);
        const reveal = find('[data-cmd="reveal"]');
        setText(reveal, visible.length ? `↑ ${visible.length} 条更新` : '↑ 列表更新');
        reveal.title = posts.length && !visible.length ? '其他分组或筛选范围外有新动态，回到顶部查看最新列表' : '回到顶部查看最新列表';
      }
    }

    function update() {
      if (signal.aborted) return;
      const value = settings.value;
      const { display, loading } = timeline.state;
      const keys = new Set(display.items.map(item => item.key));
      content.retain(keys);
      comments.retain(keys);
      const { visible, counts } = selectPosts(display.items, value, query, content);
      const filtered = !!query || value.filter !== 'all' || value.groupFilter !== 'all';
      app.classList.toggle('with-comments', !!comments.key);
      const overlay = !!comments.key && !!narrow?.matches;
      find('.mast').inert = find('main').inert = find('#groups').inert = overlay;
      panel.setAttribute('role', overlay ? 'dialog' : 'complementary');
      if (overlay) panel.setAttribute('aria-modal', 'true');
      else panel.removeAttribute('aria-modal');
      find('[data-cmd="clear-search"]').hidden = !search.value;
      for (const button of root.querySelectorAll('[data-filter]')) {
        button.setAttribute('aria-pressed', String(button.dataset.filter === value.filter));
      }
      renderGroups(root, value, counts);
      updateStatus(display.items.length, visible.length);
      const empty = find('.empty');
      empty.hidden = !!visible.length;
      if (!visible.length) {
        setText(find('.empty h2'), loading ? '正在读取动态…' : filtered ? '没有符合条件的动态' : '暂时没有可读动态');
        setText(find('.empty p'), loading ? '' : filtered ? '可以更换关键词、切换分组或加载更早的内容。'
          : '请检查 B 站登录状态，或按 Alt+B 切回原版查看。');
        find('[data-cmd="reset"]').hidden = loading || !filtered;
      }
      feed.draw(visible, comments.key);
    }

    function changed() {
      const { fontSize, lineHeight } = settings.value.preferences;
      app.style.setProperty('--reading', fontSize + 'px');
      app.style.setProperty('--leading', String(lineHeight));
      timeline.plan();
      update();
    }

    function filter(patch, resetSearch = false) {
      try {
        if (patch) settings.save(patch);
      } catch (error) {
        toast(error.message);
        update();
        return;
      }
      comments.close(false);
      if (resetSearch) search.value = '';
      query = normalizeText(search.value);
      scroll.scrollTop = 0;
      update();
    }

    function handle(event) {
      if (comments.key && narrow?.matches && !panel.contains(event.target)) {
        comments.close();
        return;
      }
      const button = event.target.closest('button');
      if (!button || button.disabled) return;
      const { group, cmd, filter: mode } = button.dataset;
      if (group) return filter({ groupFilter: group });
      if (mode) return filter({ filter: mode });
      const item = feed.itemFor(button);
      switch (cmd) {
        case 'skip': scroll.focus(); break;
        case 'settings': dialogs.preferences(); break;
        case 'original': exit(); break;
        case 'manage': dialogs.manage(); break;
        case 'assign': dialogs.assign(item); break;
        case 'comment': comments.toggle(item); break;
        case 'fold':
        case 'expand': {
          const row = button.closest('.post');
          const collapse = button.getAttribute('aria-expanded') === 'true';
          const above = row.getBoundingClientRect().top < scroll.getBoundingClientRect().top;
          content.toggle(item);
          if (collapse && above) row.scrollIntoView?.({ block: 'start', behavior: 'instant' });
          break;
        }
        case 'open': openOriginal(item); break;
        case 'check': timeline.check(); break;
        case 'more': timeline.more(); break;
        case 'reveal':
          timeline.reveal();
          comments.close(false);
          update();
          scroll.scrollTop = 0;
          scroll.focus({ preventScroll: true });
          break;
        case 'top': scroll.scrollTop = 0; break;
        case 'reset': filter({ groupFilter: 'all', filter: 'all' }, true); break;
        case 'clear-search': filter(null, true); search.focus(); break;
      }
    }

    app.addEventListener('click', handle, { signal });
    find('#group-select').onchange = event => filter({ groupFilter: event.target.value });
    search.oninput = event => { if (!event.isComposing) filter(null); };
    search.oncompositionend = () => filter(null);
    const topButton = find('[data-cmd="top"]');
    scroll.onscroll = () => { topButton.hidden = scroll.scrollTop < 420; };
    for (const type of ['pointerdown', 'keydown', 'wheel', 'scroll', 'input']) {
      root.addEventListener(type, timeline.activity, { capture: true, passive: true, signal });
    }
    narrow?.addEventListener('change', update, { signal });
    document.addEventListener('keydown', event => {
      if (event.isComposing || event.defaultPrevented) return;
      if (event.key === 'Escape') {
        if (dialogs.opened) dialogs.close();
        else if (comments.key) comments.close();
        else if (root.activeElement === search && search.value) filter(null, true);
        else return;
        event.preventDefault();
        event.stopPropagation();
      } else if (event.key === 'Tab' && !dialogs.opened) {
        if (comments.key && narrow?.matches) trapTab(event, panel);
        else if (!root.activeElement) {
          event.preventDefault();
          find('.skip').focus();
        } else trapTab(event, app);
      }
    }, { capture: true, signal });

    function dispose() {
      events.abort();
      timeline.dispose();
      comments.retain(new Set());
      content.retain(new Set());
      resetTitle();
      clearTimeout(toastTimer);
      host.remove();
    }
    changed();
    return { dispose, settings: dialogs.preferences };
  }

  // ── main ──
  // Direct links should open the original dynamic, even when the reader is enabled.
  if (/^\/(?:[a-z]{2}(?:-[a-z]+)?\/)?(?:\d+|opus|dynamic)(?:\/|$)/i.test(location.pathname) || window.top !== window.self) return;

  const enabledKey = storageKey('enabled');
  let reader;
  function toggle(next = !reader, remember = true) {
    if (!!reader === next) return;
    if (next) {
      if (!document.body || document.getElementById('bor-reader')) return;
      const host = document.createElement('div');
      host.id = 'bor-reader';
      host.lang = 'zh-CN';
      host.style.cssText = 'all:initial!important;position:fixed!important;inset:0!important;display:block!important;z-index:2147483646!important';
      document.body.append(host);
      try {
        reader = createReader(host, () => toggle(false));
        const lock = document.createElement('style');
        lock.textContent = 'html:has(#bor-reader){overflow:hidden!important;overscroll-behavior:none}';
        host.append(lock);
      } catch (error) {
        host.remove();
        throw error;
      }
    } else {
      reader.dispose();
      reader = null;
    }
    if (remember) GM_setValue(enabledKey, next);
  }

  function init() {
    if (GM_getValue(enabledKey, true)) toggle(true, false);
    GM_registerMenuCommand('切换办公阅读器（Alt+B）', () => toggle());
    GM_registerMenuCommand('阅读设置与备份', () => {
      if (!reader) toggle(true);
      reader?.settings();
    });
    document.addEventListener('keydown', event => {
      if (event.altKey && !event.ctrlKey && !event.metaKey && !event.repeat && event.key.toLowerCase() === 'b') {
        event.preventDefault();
        toggle();
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
