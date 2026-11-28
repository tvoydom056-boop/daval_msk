'use strict';

(() => {
  const element = id => document.getElementById(id);
  const dialog = element('asset-dialog');
  let sets = [];
  let selectedId = '';
  let selectedAsset = null;
  let returnFocus = null;
  let copyRequest = 0;

  function make(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function fileSize(bytes) {
    return bytes < 1048576 ? `${Math.max(1, Math.round(bytes / 1024))} КБ` : `${(bytes / 1048576).toLocaleString('ru-RU', { maximumFractionDigits: 1 })} МБ`;
  }

  function pngCount(count) {
    return `${count} PNG`;
  }

  function publicPath(path, extension) {
    const pattern = extension === 'png' ? /^png\/[a-z0-9-]+\/[a-z0-9-]+\.png$/ : /^packs\/[a-z0-9-]+\.zip$/;
    if (typeof path !== 'string' || !pattern.test(path)) throw new Error('Некорректная ссылка на файл.');
    return `./${path}`;
  }

  function readManifest(data) {
    if (!data || data.schemaVersion !== 1 || !Array.isArray(data.styles) || !data.common) throw new Error('Не удалось прочитать описание библиотеки.');
    const ids = new Set();
    return [...data.styles, data.common].map(set => {
      if (!set || !/^[a-z0-9-]+$/.test(set.id) || ids.has(set.id) || typeof set.title !== 'string' || typeof set.description !== 'string' || !Array.isArray(set.assets) || !Array.isArray(set.palette)) throw new Error('Описание набора повреждено.');
      ids.add(set.id);
      publicPath(set.zip, 'zip');
      if (!Number.isSafeInteger(set.zipBytes) || set.zipBytes < 0 || set.palette.some(color => !/^#[0-9a-f]{6}$/i.test(color))) throw new Error('Описание набора повреждено.');
      const assets = set.assets.map(asset => {
        if (!asset || typeof asset.id !== 'string' || typeof asset.title !== 'string' || !Array.isArray(asset.tags) || asset.tags.some(tag => typeof tag !== 'string') || typeof asset.projectPath !== 'string' || asset.projectPath !== `assets/album-sprites/${asset.png}` || ![asset.width, asset.height, asset.bytes].every(value => Number.isSafeInteger(value) && value > 0)) throw new Error('Описание предмета повреждено.');
        publicPath(asset.png, 'png');
        return { ...asset, setId: set.id, setTitle: set.title };
      });
      return { ...set, assets };
    });
  }

  function metadata(asset) {
    return `${asset.width} × ${asset.height} px · PNG · ${fileSize(asset.bytes)}`;
  }

  function setBackground(name) {
    document.documentElement.dataset.preview = name;
    for (const button of document.querySelectorAll('[data-background]')) button.setAttribute('aria-pressed', String(button.dataset.background === name));
  }

  function openDetail(asset, opener) {
    copyRequest += 1;
    selectedAsset = asset;
    if (!dialog.open) returnFocus = opener;
    element('detail-title').textContent = asset.title;
    element('detail-set').textContent = asset.setTitle;
    element('detail-meta').textContent = metadata(asset);
    element('detail-status').textContent = '';
    element('detail-copy').textContent = 'Скопировать путь';
    element('path-fallback').hidden = true;
    element('project-path').value = asset.projectPath;
    const image = element('detail-image');
    image.alt = asset.title;
    image.hidden = false;
    element('detail-image-error').hidden = true;
    image.onerror = () => {
      image.hidden = true;
      element('detail-image-error').hidden = false;
    };
    image.src = publicPath(asset.png, 'png');
    element('detail-download').href = publicPath(asset.png, 'png');
    element('detail-download').download = `${asset.setId}-${asset.id}.png`;
    if (!dialog.open) dialog.showModal();
  }

  async function copyPath(asset, opener) {
    const request = ++copyRequest;
    const wasDialogOpen = dialog.open;
    try {
      if (!navigator.clipboard || !navigator.clipboard.writeText) throw new Error('Clipboard unavailable');
      await navigator.clipboard.writeText(asset.projectPath);
      if (request !== copyRequest) return;
      element(wasDialogOpen ? 'detail-status' : 'copy-status').textContent = `Путь скопирован: ${asset.projectPath}`;
      opener.textContent = 'Путь скопирован';
    } catch {
      if (request !== copyRequest) return;
      if (!dialog.open) openDetail(asset, opener);
      element('path-fallback').hidden = false;
      element('detail-status').textContent = 'Автоматическое копирование недоступно. Путь можно скопировать вручную.';
      element('project-path').focus();
      element('project-path').select();
    }
  }

  function spriteCard(asset) {
    const card = make('article', 'sprite-card');
    const preview = make('button', 'sprite-preview preview-surface');
    preview.type = 'button';
    preview.setAttribute('aria-label', `Увеличить: ${asset.title}`);
    const image = make('img');
    image.alt = asset.title;
    image.loading = 'lazy';
    image.decoding = 'async';
    image.width = asset.width;
    image.height = asset.height;
    const error = make('span', 'image-error', 'Не удалось загрузить изображение. Нажмите, чтобы открыть просмотр.');
    error.hidden = true;
    image.onerror = () => { image.hidden = true; error.hidden = false; };
    image.src = publicPath(asset.png, 'png');
    preview.append(image, error);
    preview.addEventListener('click', () => openDetail(asset, preview));
    const copy = make('div', 'card-copy');
    copy.append(make('p', 'card-set', asset.setTitle), make('h3', '', asset.title), make('p', 'card-meta', metadata(asset)));
    const actions = make('div', 'card-actions');
    const download = make('a', 'button button-primary', 'Скачать PNG');
    download.href = publicPath(asset.png, 'png');
    download.download = `${asset.setId}-${asset.id}.png`;
    download.setAttribute('aria-label', `Скачать PNG: ${asset.title}`);
    const copyButton = make('button', '', 'Скопировать путь');
    copyButton.type = 'button';
    copyButton.setAttribute('aria-label', `Скопировать путь: ${asset.title}`);
    copyButton.addEventListener('click', () => copyPath(asset, copyButton));
    actions.append(download, copyButton);
    copy.append(actions);
    card.append(preview, copy);
    return card;
  }

  function renderSprites() {
    copyRequest += 1;
    const query = element('search').value.trim().toLocaleLowerCase('ru-RU');
    const selected = sets.find(set => set.id === selectedId);
    const assets = query ? sets.flatMap(set => set.assets).filter(asset => [asset.title, asset.setTitle, asset.kind, ...asset.tags].join(' ').toLocaleLowerCase('ru-RU').includes(query)) : selected.assets;
    element('sprite-grid').replaceChildren(...assets.map(spriteCard));
    element('result-count').textContent = query ? `Поиск по всем наборам: найдено ${pngCount(assets.length)}.` : `${selected.title}: ${pngCount(assets.length)}.`;
    element('empty-state').hidden = assets.length !== 0;
    element('empty-title').textContent = query ? 'Ничего не найдено' : 'В наборе пока нет предметов';
    element('empty-description').textContent = query ? 'Попробуйте другое название, тег или название набора.' : 'Выберите другой набор. Новые предметы появятся после обновления библиотеки.';
    element('clear-search').hidden = !query;
  }

  function selectSet(id, updateUrl = true) {
    const selected = sets.find(set => set.id === id);
    if (!selected) return;
    selectedId = id;
    element('search').value = '';
    element('copy-status').textContent = '';
    for (const button of element('set-tabs').children) button.setAttribute('aria-pressed', String(button.dataset.style === id));
    element('selected-title').textContent = selected.title;
    element('selected-description').textContent = selected.description;
    element('selected-count').textContent = `${pngCount(selected.assets.length)} в наборе`;
    element('palette').replaceChildren(...selected.palette.map(color => {
      const item = make('li');
      const swatch = make('span', 'palette-swatch');
      swatch.style.backgroundColor = color;
      swatch.setAttribute('aria-hidden', 'true');
      item.append(swatch, make('span', '', color.toUpperCase()));
      return item;
    }));
    element('palette').hidden = selected.palette.length === 0;
    const pack = element('download-pack');
    pack.href = publicPath(selected.zip, 'zip');
    pack.download = `${selected.id}.zip`;
    pack.replaceChildren(make('span', '', 'Скачать набор ZIP'), make('span', 'pack-size', `${pngCount(selected.assets.length)} · ${fileSize(selected.zipBytes)}`));
    if (updateUrl) {
      const url = new URL(location.href);
      url.searchParams.set('style', id);
      history.replaceState(null, '', url);
    }
    renderSprites();
  }

  async function loadLibrary() {
    element('loading').hidden = false;
    element('load-error').hidden = true;
    element('library').hidden = true;
    try {
      const response = await fetch('./manifest.json', { cache: 'no-store' });
      if (!response.ok) throw new Error(`Описание библиотеки недоступно (HTTP ${response.status}).`);
      sets = readManifest(await response.json());
      if (!sets.length) throw new Error('В библиотеке пока нет наборов.');
      const total = sets.reduce((sum, set) => sum + set.assets.length, 0);
      element('library-total').textContent = `${sets.length} наборов · ${pngCount(total)}`;
      element('search-help').textContent = `Ищет по названиям, тегам и всем ${sets.length} наборам. Оставьте поле пустым, чтобы увидеть выбранный набор.`;
      element('set-tabs').replaceChildren(...sets.map(set => {
        const button = make('button', 'set-tab');
        button.type = 'button';
        button.dataset.style = set.id;
        button.setAttribute('aria-pressed', 'false');
        button.append(make('span', 'set-tab-title', set.title), make('span', '', String(set.assets.length)));
        button.addEventListener('click', () => selectSet(set.id));
        return button;
      }));
      const requested = new URLSearchParams(location.search).get('style');
      const initial = sets.some(set => set.id === requested) ? requested : sets.some(set => set.id === 'childhood') ? 'childhood' : sets[0].id;
      selectSet(initial, false);
      element('library').hidden = false;
    } catch (error) {
      element('load-error-text').textContent = `${error instanceof SyntaxError ? 'Описание библиотеки повреждено.' : error.message} Откройте собранную библиотеку через локальный сервер и попробуйте снова.`;
      element('load-error').hidden = false;
    } finally {
      element('loading').hidden = true;
    }
  }

  element('retry').addEventListener('click', loadLibrary);
  element('search').addEventListener('input', renderSprites);
  element('clear-search').addEventListener('click', () => { element('search').value = ''; renderSprites(); element('search').focus(); });
  for (const button of document.querySelectorAll('[data-background]')) button.addEventListener('click', () => setBackground(button.dataset.background));
  element('detail-copy').addEventListener('click', event => { if (selectedAsset) copyPath(selectedAsset, event.currentTarget); });
  element('project-path').addEventListener('focus', event => event.currentTarget.select());
  dialog.addEventListener('close', () => { copyRequest += 1; if (returnFocus && returnFocus.isConnected) returnFocus.focus({ preventScroll: true }); });
  loadLibrary();
})();
