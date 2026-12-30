// Web layout for the desktop drug reader. Keep the original molecule mounted:
// reconnecting mol-ball-view would reset the camera, selection and chain state.
(() => {
  'use strict';
  const body = document.body;
  const article = document.querySelector('.detail article');
  const tools = document.querySelector('.detail .tools');
  const compact = matchMedia('(max-width: 1079px)');
  let hideList = compact.matches, hideInfo = false, zoomInfo = false;
  let ownsFullscreen = false, previousPocket = null;

  function iconButton(path, action) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'readerControl';
    b.innerHTML = '<svg width="20" height="20" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5" aria-hidden="true">' + path + '</svg>';
    b.addEventListener('click', action);
    return b;
  }
  const panel = '<rect x="1.7" y="3" width="16.6" height="14" rx="2.5"/><path d="M8 3v14M4.5 7h1M4.5 10h1M4.5 13h1"/>';
  const left = iconButton(panel, () => {
    if (inspecting) {
      expandFigure(false);
      hideList = false;
    } else hideList = !hideList;
    if (compact.matches) hideInfo = false;
    sync();
  });
  const right = iconButton(panel, () => {
    const show = right.getAttribute('aria-expanded') === 'false';
    if (inspecting && !previousPocket) zoomInfo = show;
    else hideInfo = !show;
    if (compact.matches && show && !inspecting) hideList = true;
    sync();
  });
  const fullscreen = iconButton('<path d="M3 8V3h5m4 0h5v5m0 4v5h-5m-4 0H3v-5"/>', toggleFullscreen);
  left.setAttribute('aria-controls', 'catalog');
  right.setAttribute('aria-controls', 'readerInfo');
  right.classList.add('readerRight');
  fullscreen.classList.add('readerFullscreen');
  tools.prepend(left);
  tools.append(fullscreen, right);

  function label(button, text, expanded) {
    button.title = text;
    button.setAttribute('aria-label', text);
    if (expanded !== undefined) button.setAttribute('aria-expanded', expanded);
  }
  function leaveFullscreen() {
    if (!ownsFullscreen) return;
    ownsFullscreen = false;
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }
  async function toggleFullscreen() {
    if (document.fullscreenElement) {
      await document.exitFullscreen().catch(() => {});
      return;
    }
    expandFigure(true);
    // In embedded windows the browser may deny fullscreen. The expanded
    // in-page viewer is still usable there.
    try {
      await document.documentElement.requestFullscreen();
      ownsFullscreen = true;
      sync();
    } catch { sync(); }
  }
  function closeExpanded() {
    if (ownsFullscreen) {
      leaveFullscreen();
      return true;
    }
    if (!inspecting || !body.classList.contains('onlineDrug')) return false;
    expandFigure(false);
    sync();
    return true;
  }

  const observer = new MutationObserver(sync);
  function mountInfo(molecule) {
    const aside = document.createElement('aside');
    aside.id = 'readerInfo';
    article.append(aside);
    for (const section of article.querySelectorAll(':scope > .rxSections, :scope > .rxSection')) {
      aside.append(section);
    }
    // The original reader replaces the picture with the PK or clinical tab.
    // Here these have their own column, so the structure can stay visible.
    molecule.hidden = false;
    // Observe just the pocket mount points, not canvas or atom-pair updates.
    observer.observe(molecule, { childList: true });
    observer.observe(aside, { childList: true });
    return aside;
  }
  function sync() {
    const molecule = article.querySelector('.rxMolecule');
    const active = lifted && !directory && !rxPick.on && !comparison.enabled &&
      !body.classList.contains('at-home') && !!molecule;
    const pocket = active && article.querySelector('.pocketInfo');
    if (!inspecting || pocket) zoomInfo = false;
    if (pocket && !previousPocket) hideInfo = false;
    const listOpen = !inspecting && (!hideList || article.hidden);
    const infoOpen = inspecting && !pocket ? zoomInfo : !hideInfo && !(compact.matches && listOpen);
    if (active) {
      const aside = article.querySelector('#readerInfo') || mountInfo(molecule);
      if (pocket && pocket.parentElement !== aside) aside.append(pocket);
      if (pocket !== previousPocket) aside.scrollTop = 0;
      aside.setAttribute('aria-label', pocket ? '复合物与相互作用' : '药物详情');
      label(left, (listOpen ? '收起' : '展开') + '药物列表', listOpen);
      label(right, (infoOpen ? '收起' : '展开') + (pocket ? '相互作用' : '药物详情'), infoOpen);
      label(fullscreen, document.fullscreenElement ? '退出全屏' : '全屏查看结构');
      fullscreen.hidden = !document.fullscreenEnabled || article.hidden;
      left.disabled = article.hidden;
      right.hidden = article.hidden;
    }
    previousPocket = pocket;
    body.classList.toggle('onlineDrug', active);
    body.classList.toggle('readerComplex', !!pocket);
    const wasHidden = body.classList.contains('readerLeftShut');
    body.classList.toggle('readerLeftShut', active && !listOpen);
    body.classList.toggle('readerRightShut', active && !infoOpen);
    if (wasHidden && active && listOpen && !article.hidden) {
      document.querySelector('#catalog .entry[aria-pressed=true]')?.scrollIntoView({block: 'nearest'});
    }
    if (!active || !inspecting || article.hidden) leaveFullscreen();
  }

  observer.observe(article, { childList: true, attributes: true, attributeFilter: ['hidden'] });
  observer.observe(body, { attributes: true, attributeFilter: ['class'] });
  compact.addEventListener('change', () => {
    hideList = compact.matches;
    hideInfo = false;
    sync();
  });
  document.addEventListener('fullscreenchange', () => {
    if (!document.fullscreenElement) ownsFullscreen = false;
    sync();
  });
  window.onlineReader = { sync, closeExpanded };
  sync();
})();
