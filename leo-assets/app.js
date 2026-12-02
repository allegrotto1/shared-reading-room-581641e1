const el = id => document.getElementById(id);
const encode = new TextEncoder();
const decode = new TextDecoder();
const validSecret = /^[A-Za-z0-9_-]{43}$/;
const bytes = value => Uint8Array.from(atob(value.replace(/-/g, "+").replace(/_/g, "/")), ch => ch.charCodeAt(0));
const encodedKey = value => btoa(String.fromCharCode(...new Uint8Array(value)))
  .replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
const locationFor = (page, options = {}) => {
  const url = new URL(location.href);
  url.search = new URLSearchParams({view:page, ...options});
  return url;
};

async function scopedSecret(root) {
  const material = await crypto.subtle.importKey("raw", bytes(root), "HKDF", false, ["deriveBits"]);
  const key = await crypto.subtle.deriveBits({
    name:"HKDF", hash:"SHA-256",
    salt:encode.encode("HK Research Studio / project access / 2026"),
    info:encode.encode("shared-reading-room-581641e1/leo-evidence/v1"),
  }, material, 256);
  return encodedKey(key);
}

async function openAsset(name, key) {
  const response = await fetch("./leo-assets/" + name, {cache:"no-cache"});
  if (!response.ok) throw new Error("Asset unavailable");
  const {iv, data} = await response.json();
  return crypto.subtle.decrypt({name:"AES-GCM", iv:bytes(iv)}, key, bytes(data));
}

function node(tag, text, className) {
  const item = document.createElement(tag);
  if (text !== undefined) item.textContent = text;
  if (className) item.className = className;
  return item;
}

function external(text, url) {
  const link = node("a", text);
  link.href = url;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

const normalized = text => text.toString().normalize("NFKC").toLowerCase()
  .replace(/[‐‑‒–—−]/g, "-").replace(/,/g, "");
const matches = (query, fields) => {
  const content = normalized(fields.join(" "));
  return normalized(query).trim().split(/\s+/).every(part => content.includes(part));
};
const count = value => Number(value).toLocaleString("zh-HK");

function saveDownload(body, filename, type) {
  const link = node("a");
  const url = URL.createObjectURL(new Blob([body], {type}));
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function run(catalogue, key, secret, owner) {
  const {records, sources, datasets} = catalogue;
  const sourceMap = new Map(sources.map(source => [source.id, source]));
  const tables = new Map(datasets.map(table => [table.id, table]));
  const pages = ["records", "data", "sources"];
  const params = () => new URLSearchParams(location.search);
  let chosen = datasets[0];
  let sharedBundle;

  for (const topic of [...new Set(records.map(record => record.theme))]) {
    const option = node("option", topic);
    option.value = topic;
    el("theme").append(option);
  }
  for (const stage of [...new Set(records.map(record => record.stage))]) {
    const option = node("option", stage);
    option.value = stage;
    el("stage").append(option);
  }
  for (const dataset of datasets) {
    const option = node("option", dataset.label);
    option.value = dataset.id;
    el("dataset").append(option);
  }

  for (const [kind, length] of [["records", records.length], ["data", datasets.length], ["sources", sources.length]]) {
    document.querySelector('[data-count="' + kind + '"]').textContent = count(length);
  }

  function recordLinks(record) {
    const links = node("ul", undefined, "record-links");
    for (const citation of record.citations) {
      const source = sourceMap.get(citation.id);
      const year = source.publication.match(/\b20\d{2}\b/)?.[0];
      const label = [source.author, year, citation.locator].filter(Boolean).join(" · ");
      const link = external(label, source.url);
      link.title = source.title;
      const li = node("li");
      li.append(link);
      links.append(li);
    }
    if (record.dataset) {
      const link = node("a", "查閱數據表");
      link.href = locationFor("data", {table:record.dataset});
      const li = node("li");
      li.append(link);
      links.append(li);
    }
    const permalink = node("a", "紀錄連結");
    permalink.href = locationFor("records", {record:record.id});
    permalink.ariaLabel = "紀錄連結：" + record.title;
    const tail = node("li");
    tail.append(permalink);
    links.append(tail);
    return links;
  }

  function showRecords(jump = false) {
    const search = el("record-search").value;
    const theme = el("theme").value;
    const stage = el("stage").value;
    const requested = params().get("record");
    const filtered = records.filter(record => (!theme || record.theme === theme) &&
      (!stage || record.stage === stage) &&
      matches(search, [record.title, record.date, record.observation, record.limit,
                        record.stage, record.theme, record.id,
                        ...record.citations.map(entry => sourceMap.get(entry.id).author)]));

    const list = el("record-list");
    list.replaceChildren();
    el("record-count").textContent = "顯示 " + count(filtered.length) + " 筆，共 " + count(records.length) + " 筆";
    for (const record of filtered) {
      const item = node("article");
      item.id = record.id;
      item.classList.toggle("is-linked", requested === record.id);
      item.append(node("p", [record.theme, record.stage, record.date].join(" · "), "entry-meta"),
        node("h3", record.title), node("p", record.observation),
        node("p", record.limit, "limits"), recordLinks(record));
      list.append(item);
    }
    if (!filtered.length) list.append(node("p", "找不到符合條件的紀錄。可清除篩選或更換關鍵詞。"));
    if (jump && requested) requestAnimationFrame(() => el(requested)?.scrollIntoView({block:"center"}));
  }

  function showSources() {
    const search = el("source-search").value;
    const list = el("source-list");
    const filtered = sources.filter(source => matches(search, [source.author, source.title, source.publication, source.url]));
    list.replaceChildren();
    el("source-count").textContent = "顯示 " + count(filtered.length) + " 個來源，共 " + count(sources.length) + " 個";
    for (const source of filtered) {
      const entry = node("li");
      const line = node("p");
      line.append(external(source.title, source.url));
      entry.append(line, node("p", [source.author, source.publication].filter(Boolean).join(" · "), "source-meta"));
      list.append(entry);
    }
  }

  function showDataset(id) {
    chosen = tables.get(id) || datasets[0];
    el("dataset").value = chosen.id;
    const area = node("div", undefined, "dataset");
    area.append(node("h3", chosen.label), node("p", chosen.description),
      node("p", chosen.limit, "limits"), node("p", count(chosen.rows.length) + " 筆", "entry-meta"));
    const scroll = node("div", undefined, "table-wrap");
    scroll.tabIndex = 0;
    scroll.setAttribute("role", "region");
    scroll.setAttribute("aria-label", chosen.label + "的資料");
    const table = node("table");
    const head = table.createTHead().insertRow();
    for (const caption of chosen.columns) {
      const th = node("th", caption);
      th.scope = "col";
      head.append(th);
    }
    const body = table.createTBody();
    for (const row of chosen.rows) {
      const tr = body.insertRow();
      for (const cell of row) tr.insertCell().textContent = cell;
    }
    scroll.append(table);
    area.append(scroll);
    el("dataset-content").replaceChildren(area);
  }

  function route(jump = false) {
    const query = params();
    const page = pages.includes(query.get("view")) ? query.get("view") : "records";
    for (const panel of pages) el(panel).hidden = panel !== page;
    for (const link of el("sections").querySelectorAll("a")) {
      link.href = locationFor(link.dataset.page);
      if (link.dataset.page === page) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    }
    if (page === "records") showRecords(jump);
    else if (page === "sources") showSources();
    else showDataset(query.get("table"));
  }

  document.addEventListener("click", event => {
    const link = event.target.closest("#sections a, #record-list a");
    if (!link || link.target || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    history.pushState(null, "", link.href);
    route(true);
  });
  window.addEventListener("popstate", () => route(true));
  el("record-search").addEventListener("input", () => showRecords());
  el("theme").addEventListener("change", () => showRecords());
  el("stage").addEventListener("change", () => showRecords());
  el("reset").addEventListener("click", () => {
    for (const id of ["record-search", "theme", "stage"]) el(id).value = "";
    showRecords();
  });
  el("source-search").addEventListener("input", showSources);
  el("dataset").addEventListener("change", event => {
    history.pushState(null, "", locationFor("data", {table:event.target.value}));
    route();
  });
  el("download-csv").addEventListener("click", () => saveDownload(chosen.csv, chosen.filename, "text/csv;charset=utf-8"));
  el("download-zip").addEventListener("click", async () => {
    el("download-zip").disabled = true;
    el("download-status").textContent = "正在準備重算資料…";
    try {
      sharedBundle ??= await openAsset("replay.enc.json", key);
      saveDownload(sharedBundle, "香港低軌衛星研究_重算資料.zip", "application/zip");
      el("download-status").textContent = "已準備下載重算資料。";
    } catch {
      el("download-status").textContent = "未能下載。請重新開啟資料庫再試。";
    } finally {
      el("download-zip").disabled = false;
    }
  });
  el("share").addEventListener("click", async () => {
    const url = new URL(location.href);
    url.hash = new URLSearchParams({key:secret});
    const field = el("share-url");
    field.value = url.href;
    el("share-help").textContent = "將連結交給需要核對資料的人。";
    try {
      await navigator.clipboard.writeText(url.href);
      el("share-help").textContent = "已複製，可轉交給需要核對資料的人。";
    } catch {}
    el("share-dialog").showModal();
    field.select();
  });

  el("gate").hidden = true;
  el("database").hidden = false;
  el("share").hidden = !owner;
  route(true);
}

async function start() {
  const provided = new URLSearchParams(location.hash.slice(1)).get("key");
  try {
    let root;
    if (!provided) {
      try { root = sessionStorage.getItem("studio-session:" + new URL("./", location.href).pathname); } catch {}
    }
    if (!validSecret.test(provided || root || "")) {
      el("gate").replaceChildren(document.createTextNode("請用完整的資料庫分享連結，或從已開啟的 "),
        Object.assign(node("a", "sam's research studio"), {href:"./?project=leo"}),
        document.createTextNode(" 進入。"));
      return;
    }
    const secret = provided || await scopedSecret(root);
    const key = await crypto.subtle.importKey("raw", bytes(secret), "AES-GCM", false, ["decrypt"]);
    run(JSON.parse(decode.decode(await openAsset("catalogue.enc.json", key))), key, secret, !provided);
  } catch {
    el("gate").textContent = "未能開啟資料庫。請核對完整分享連結，或在 sam's research studio 重新開啟此項目。";
  }
}
start();
