import * as citation from './citations.mjs';
import { explainText, summarizePdf } from './analysis.mjs?v=20261202-reader';

const get = id => document.getElementById(id);
const ui = Object.fromEntries([
  'fileInput', 'dropZone', 'fileName', 'readerStatus', 'progressBox', 'readProgress', 'readerWorkspace',
  'pdfCanvas', 'pageText', 'pagePrev', 'pageNext', 'pageNumber', 'pageCount', 'viewCanvas', 'viewText',
  'canvasPane', 'textPane', 'analyzePdf', 'summarySentence', 'summaryPoints', 'resultStatus',
  'explainSelection', 'explainPage', 'explainStatus', 'explainOutput', 'citeStyle', 'copyCitation',
  'citationPreview', 'citationStatus', 'themeToggle',
].map(id => [id, get(id)]));
const fields = {
  type: 'citeType', authors: 'citeAuthor', date: 'citeYear', title: 'citeTitle', publisher: 'citePublisher',
  journal: 'citeJournal', volume: 'citeVolume', issue: 'citeIssue', pages: 'citePages', doi: 'citeDoi', url: 'citeUrl',
};
const maxBytes = 50 * 1024 * 1024;
const maxAnalysisPages = 150;
const pdfAssets = new URL('./vendor/pdfjs/', import.meta.url);
let pdfModule;
let current;
let selection = '';
let citationParts = [];

function theme(value) {
  document.documentElement.dataset.studioTheme = value;
  if (ui.themeToggle) {
    ui.themeToggle.setAttribute('aria-pressed', String(value === 'dark'));
    ui.themeToggle.textContent = value === 'dark' ? '淺色' : '深色';
  }
}

try { theme(localStorage.getItem('research_studio_theme_v1') === 'dark' ? 'dark' : 'light'); }
catch { theme('light'); }
ui.themeToggle?.addEventListener('click', () => {
  const value = document.documentElement.dataset.studioTheme === 'dark' ? 'light' : 'dark';
  theme(value);
  try { localStorage.setItem('research_studio_theme_v1', value); } catch {}
});

function displayProgress(value) {
  ui.progressBox.hidden = value === null;
  if (value === undefined) ui.readProgress.removeAttribute('value');
  else if (value !== null) ui.readProgress.value = value;
}

function reportAnalysisProgress(room, target, progress) {
  if (current !== room) return;
  if (progress.stage === 'download') {
    target.textContent = '準備裝置上嘅 AI 模型';
    displayProgress(progress.progress == null ? undefined : progress.progress * 100);
  } else {
    target.textContent = '正在用白話整理內容…';
    displayProgress(undefined);
  }
}

function message(error, fallback) {
  if (error?.name === 'AbortError') return '';
  if (error?.name === 'PasswordException') return '呢份 PDF 已加密。請先用原有密碼解鎖，再開啟解除加密嘅副本。';
  if (error?.name === 'InvalidPDFException') return '讀唔到呢份 PDF。請確認檔案完整，再揀一次。';
  return error?.userMessage || fallback;
}

function getPdfModule() {
  pdfModule ??= import(new URL('pdf.min.mjs', pdfAssets)).then(api => {
    api.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.mjs', pdfAssets).href;
    return api;
  });
  return pdfModule;
}

function pageText(room, number) {
  if (!room.text.has(number)) {
    room.text.set(number, room.pdf.getPage(number).then(page => page.getTextContent()).then(content => {
      return content.items.map(item => {
        if (typeof item.str !== 'string') return '';
        return item.str + (item.hasEOL ? '\n' : ' ');
      }).join('').replace(/[\t ]+\n/g, '\n').replace(/[\t ]{2,}/g, ' ').trim();
    }).catch(error => {
      room.text.delete(number);
      throw error;
    }));
  }
  return room.text.get(number);
}

function setPanel(showText) {
  ui.viewText.setAttribute('aria-pressed', String(showText));
  ui.viewCanvas.setAttribute('aria-pressed', String(!showText));
  ui.textPane.hidden = !showText;
  ui.canvasPane.hidden = showText;
  if (!showText && current?.pdf) paintCanvas(current, current.page);
}

function markSource(text, quote) {
  ui.pageText.textContent = text || '呢頁未讀到可選取嘅文字。可以切換至 PDF 原頁睇圖像。';
  if (!quote) return;
  const pattern = quote.trim().split(/\s+/u).map(part => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('\\s+');
  const match = pattern && new RegExp(pattern, 'u').exec(text);
  if (!match) return;
  const mark = document.createElement('mark');
  mark.textContent = match[0];
  ui.pageText.replaceChildren(text.slice(0, match.index), mark, text.slice(match.index + match[0].length));
  mark.scrollIntoView({ block: 'nearest' });
}

async function paintCanvas(room, number) {
  const generation = ++room.paint;
  const previous = room.render;
  previous?.cancel();
  await previous?.promise.catch(() => {});
  try {
    const page = await room.pdf.getPage(number);
    if (room !== current || room.paint !== generation || ui.canvasPane.hidden) return;
    const natural = page.getViewport({ scale: 1 });
    const width = Math.min(Math.max(ui.canvasPane.clientWidth - 4, 220), 1100);
    const viewport = page.getViewport({ scale: width / natural.width });
    const density = Math.min(window.devicePixelRatio || 1, 2);
    ui.pdfCanvas.width = Math.ceil(viewport.width * density);
    ui.pdfCanvas.height = Math.ceil(viewport.height * density);
    ui.pdfCanvas.style.width = `${viewport.width}px`;
    ui.pdfCanvas.style.height = `${viewport.height}px`;
    room.render = page.render({ canvas: ui.pdfCanvas, viewport, transform: [density, 0, 0, density, 0, 0] });
    await room.render.promise;
  } catch (error) {
    if (room === current && error.name !== 'RenderingCancelledException') {
      ui.readerStatus.textContent = '暫時畫唔到 PDF 呢一頁，可以切換至「可選取文字」。';
    }
  }
}

async function showPage(number, quote = '') {
  const room = current;
  if (!room?.pdf) return;
  const page = Math.max(1, Math.min(room.pdf.numPages, Math.trunc(Number(number)) || room.page));
  const visit = ++room.visit;
  room.page = page;
  selection = '';
  ui.explainSelection.disabled = true;
  ui.pageNumber.value = page;
  ui.pagePrev.disabled = page <= 1;
  ui.pageNext.disabled = page >= room.pdf.numPages;
  ui.pageText.textContent = '讀取本頁文字…';
  if (quote) setPanel(true);
  else if (!ui.canvasPane.hidden) paintCanvas(room, page);
  try {
    const text = await pageText(room, page);
    if (current !== room || visit !== room.visit) return;
    markSource(text, quote);
    if (quote) ui.textPane.scrollIntoView({ block: 'nearest' });
  } catch {
    if (current === room && visit === room.visit) ui.pageText.textContent = '暫時讀唔到本頁嘅文字。';
  }
}

function summaryPoints(points) {
  return points.map(point => {
    const item = document.createElement('li');
    const line = document.createElement('p');
    const source = document.createElement('button');
    source.type = 'button';
    source.className = 'source-page';
    source.textContent = `PDF 第 ${point.page} 頁`;
    source.addEventListener('click', () => showPage(point.page, point.quote));
    line.textContent = point.text;
    item.append(line, source);
    return item;
  });
}

async function runSummary(room) {
  if (room !== current || room.busy || !room.pages?.length) return;
  room.busy = true;
  ui.analyzePdf.disabled = true;
  ui.explainPage.disabled = true;
  ui.explainSelection.disabled = true;
  ui.resultStatus.textContent = '白話解讀準備中…';
  displayProgress(undefined);
  try {
    const result = await summarizePdf(room.pages, {
      signal: room.controller.signal,
      onProgress: progress => reportAnalysisProgress(room, ui.resultStatus, progress),
    });
    if (current !== room) return;
    ui.summarySentence.textContent = result.sentence;
    ui.summaryPoints.replaceChildren(...summaryPoints(result.points));
    ui.summarySentence.parentElement.hidden = false;
    ui.summaryPoints.parentElement.hidden = false;
    const partial = result.partial || room.sampled || room.pages.length < room.pdf.numPages;
    ui.resultStatus.textContent = partial ? '根據讀到嘅部分原文整理，可逐點跳返 PDF 核對。' : '已完成。可逐點跳返 PDF 核對。';
  } catch (error) {
    if (current === room) ui.resultStatus.textContent = message(error, '白話解讀暫時未完成。可以重試，或者繼續睇原文同整理引用。');
  } finally {
    room.busy = false;
    if (current === room) {
      ui.analyzePdf.disabled = false;
      ui.explainPage.disabled = false;
      ui.explainSelection.disabled = !selection;
      displayProgress(null);
    }
  }
}

async function discoverPages(room) {
  const count = room.pdf.numPages;
  const considered = Math.min(count, maxAnalysisPages);
  room.sampled = considered < count;
  const pages = [];
  for (let i = 1; i <= considered; i++) {
    if (current !== room) return;
    const page = room.sampled ? Math.round(1 + (i - 1) * (count - 1) / (considered - 1)) : i;
    const text = await pageText(room, page).catch(() => '');
    if (current !== room) return;
    if (text) pages.push({ page, text });
    ui.readerStatus.textContent = `正在讀取文字（${i}／${considered} 頁）`;
    displayProgress(i * 100 / considered);
  }
  room.pages = pages;
  displayProgress(null);
  ui.readerStatus.textContent = `${count} 頁 · ${pages.length} 頁讀到文字`;
  if (pages.length) {
    ui.analyzePdf.disabled = false;
    ui.explainPage.disabled = false;
    await runSummary(room);
  } else {
    ui.resultStatus.textContent = '呢份 PDF 可能係掃描圖片。你仍可睇 PDF 原頁同手動填寫引用。';
  }
}

function refreshCitation() {
  const metadata = Object.fromEntries(Object.entries(fields).map(([field, id]) => [field, get(id).value]));
  const style = ui.citeStyle.value;
  citationParts = citation.formatCitationParts?.(metadata, style)
    ?? [{ text: citation.formatCitation(metadata, style) }];
  const available = Boolean(metadata.title.trim()) && citationParts.some(part => part.text?.trim());
  ui.citationPreview.replaceChildren(...(available ? citationParts.map(part => {
    const element = document.createElement(part.italic ? 'i' : 'span');
    element.textContent = part.text;
    return element;
  }) : ['填寫標題，就可以產生引用。']));
  ui.copyCitation.disabled = !available;
  ui.citationStatus.textContent = '';
}

async function openFile(file) {
  if (!file) return;
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
    ui.readerStatus.textContent = '請揀 PDF 檔案。';
    return;
  }
  if (file.size > maxBytes) {
    ui.readerStatus.textContent = 'PDF 最大支援 50 MB。';
    return;
  }
  const old = current;
  const room = { controller: new AbortController(), text: new Map(), page: 1, paint: 0, visit: 0 };
  current = room;
  old?.controller.abort();
  old?.render?.cancel();
  old?.task?.destroy().catch(() => {});
  ui.readerWorkspace.hidden = true;
  ui.analyzePdf.disabled = true;
  ui.explainSelection.disabled = true;
  ui.explainPage.disabled = true;
  ui.explainOutput.textContent = '';
  ui.explainStatus.textContent = '';
  ui.summarySentence.textContent = '';
  ui.summaryPoints.replaceChildren();
  ui.summarySentence.parentElement.hidden = true;
  ui.summaryPoints.parentElement.hidden = true;
  ui.resultStatus.textContent = '準備讀取 PDF…';
  ui.fileName.textContent = file.name;
  ui.readerStatus.textContent = '正在開啟 PDF…';
  displayProgress(undefined);
  try {
    const [api, data] = await Promise.all([getPdfModule(), file.arrayBuffer()]);
    if (current !== room) return;
    room.task = api.getDocument({
      data: new Uint8Array(data),
      isEvalSupported: false,
      cMapUrl: new URL('cmaps/', pdfAssets).href,
      standardFontDataUrl: new URL('standard_fonts/', pdfAssets).href,
      wasmUrl: new URL('wasm/', pdfAssets).href,
    });
    room.pdf = await room.task.promise;
    if (current !== room) return;
    ui.pageNumber.max = room.pdf.numPages;
    ui.pageCount.textContent = room.pdf.numPages;
    Object.entries(fields).forEach(([field, id]) => { get(id).value = field === 'type' ? 'report' : ''; });
    refreshCitation();
    ui.readerWorkspace.hidden = false;
    setPanel(false);
    showPage(1);
    const [info, firstPage] = await Promise.all([
      room.pdf.getMetadata().catch(() => null), pageText(room, 1).catch(() => ''),
    ]);
    if (current !== room) return;
    const metadata = citation.readPdfMetadata(info, firstPage);
    for (const [field, id] of Object.entries(fields)) {
      if (metadata[field] && (field === 'type' || !get(id).value)) get(id).value = metadata[field];
    }
    refreshCitation();
    await discoverPages(room);
  } catch (error) {
    if (current !== room) return;
    ui.readerStatus.textContent = message(error, '未能開啟呢份 PDF。請重試或者揀另一份檔案。');
    displayProgress(null);
  }
}

async function explain(selected) {
  const room = current;
  if (!room?.pdf || room.busy) return;
  room.busy = true;
  ui.analyzePdf.disabled = true;
  ui.explainSelection.disabled = true;
  ui.explainPage.disabled = true;
  const page = room.page;
  ui.explainOutput.textContent = '';
  try {
    const text = selected || await pageText(room, page);
    if (current !== room) return;
    if (!text) {
      ui.explainStatus.textContent = `PDF 第 ${page} 頁未讀到文字。`;
      return;
    }
    displayProgress(undefined);
    const output = await explainText(text, {
      signal: room.controller.signal,
      onProgress: progress => reportAnalysisProgress(room, ui.explainStatus, progress),
    });
    if (current !== room) return;
    ui.explainStatus.textContent = `PDF 第 ${page} 頁 · ${selected ? '所選文字' : '本頁文字'}`;
    ui.explainOutput.textContent = output;
  } catch (error) {
    if (current === room) ui.explainStatus.textContent = message(error, '暫時未能解釋呢段文字。');
  } finally {
    room.busy = false;
    if (current === room) {
      ui.analyzePdf.disabled = !room.pages?.length;
      ui.explainSelection.disabled = !selection;
      ui.explainPage.disabled = false;
      displayProgress(null);
    }
  }
}

ui.fileInput.addEventListener('change', () => {
  const file = ui.fileInput.files[0];
  ui.fileInput.value = '';
  openFile(file);
});
for (const event of ['dragenter', 'dragover']) ui.dropZone.addEventListener(event, e => {
  e.preventDefault();
  ui.dropZone.classList.add('is-dragging');
});
ui.dropZone.addEventListener('dragleave', e => {
  if (!ui.dropZone.contains(e.relatedTarget)) ui.dropZone.classList.remove('is-dragging');
});
ui.dropZone.addEventListener('drop', e => {
  e.preventDefault();
  ui.dropZone.classList.remove('is-dragging');
  openFile(e.dataTransfer.files[0]);
});
ui.viewCanvas.addEventListener('click', () => setPanel(false));
ui.viewText.addEventListener('click', () => setPanel(true));
ui.pagePrev.addEventListener('click', () => showPage(current.page - 1));
ui.pageNext.addEventListener('click', () => showPage(current.page + 1));
ui.pageNumber.addEventListener('change', () => showPage(ui.pageNumber.value));
ui.analyzePdf.addEventListener('click', () => runSummary(current));
document.addEventListener('selectionchange', () => {
  const range = window.getSelection();
  if (ui.pageText.contains(range?.anchorNode) && ui.pageText.contains(range?.focusNode)) {
    selection = range.toString().trim();
    ui.explainSelection.disabled = !selection || Boolean(current?.busy);
  }
});
ui.explainSelection.addEventListener('click', () => { if (selection) explain(selection); });
ui.explainPage.addEventListener('click', () => explain(''));
for (const id of Object.values(fields)) get(id).addEventListener('input', refreshCitation);
ui.citeStyle.addEventListener('change', refreshCitation);
ui.copyCitation.addEventListener('click', async () => {
  const plain = citationParts.map(part => part.text).join('');
  try {
    if (typeof ClipboardItem === 'function' && navigator.clipboard?.write) {
      const item = new ClipboardItem({
        'text/plain': new Blob([plain], { type: 'text/plain' }),
        'text/html': new Blob([ui.citationPreview.innerHTML], { type: 'text/html' }),
      });
      await navigator.clipboard.write([item]);
    } else await navigator.clipboard.writeText(plain);
    ui.citationStatus.textContent = '已複製引用。';
  } catch {
    try {
      await navigator.clipboard.writeText(plain);
      ui.citationStatus.textContent = '已複製純文字引用。';
    } catch {
      const range = document.createRange();
      range.selectNodeContents(ui.citationPreview);
      const chosen = window.getSelection();
      chosen.removeAllRanges();
      chosen.addRange(range);
      ui.citationStatus.textContent = '引用已選取，可以手動複製。';
    }
  }
});
ui.fileInput.disabled = false;
ui.readerStatus.textContent = '';
