// Native pointer gestures: horizontal movement belongs to the tabs, vertical
// movement stays with the browser. No gestures are installed in the AR scene.
export function createTabNavigation({ nav, view, pages, getPage, navigate, canNavigate = () => true }) {
  nav.classList.add('gliding-nav');
  const buttons = [...nav.querySelectorAll('[data-page]')];
  const row = document.createElement('div');
  row.className = 'nav-row';
  row.append(...buttons);
  const pill = document.createElement('div');
  pill.className = 'nav-active-pill';
  pill.setAttribute('aria-hidden', 'true');
  pill.inert = true;
  const zoom = document.createElement('div');
  zoom.className = 'nav-row';
  for (const button of buttons) {
    const copy = document.createElement('span');
    copy.className = 'journey-item';
    copy.append(...Array.from(button.children, child => child.cloneNode(true)));
    zoom.append(copy);
  }
  pill.append(zoom);
  // Slide a fixed cutout over the row. Its inverse translation keeps the buttons stationary.
  const mask = document.createElement('div');
  mask.className = 'nav-cutout';
  mask.append(row);
  nav.append(mask, pill);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let lastCenter, lastWidth, stretch;

  let gesture = null, suppressClickUntil = 0;
  function mark(page, pointerX) {
    const button = buttons.find(node => node.dataset.page === page);
    if (!button || !nav.getClientRects().length) return;
    const bounds = row.getBoundingClientRect();
    const rect = button.getBoundingClientRect();
    const half = rect.width / 2;
    const center = pointerX === undefined ? rect.left + half - bounds.left
      : Math.max(half, Math.min(bounds.width - half, pointerX - bounds.left));
    const resized = lastWidth !== bounds.width;
    if (!resized && Math.abs(center - lastCenter) < .01) return;
    if (resized) {
      nav.style.setProperty('--lens-half', (half + 3) + 'px');
      zoom.style.width = bounds.width + 'px';
    }
    nav.style.setProperty('--lens-x', center + 'px');
    if (resized) {
      // A resize changes the coordinate system, so align all layers immediately.
      for (const layer of [mask, row, pill, zoom]) {
        for (const motion of layer.getAnimations()) if (motion.transitionProperty === 'translate') motion.finish();
      }
    } else if (pointerX === undefined && !reduced.matches && pill.animate) {
      const currentScale = getComputedStyle(pill).scale;
      stretch?.cancel();
      stretch = pill.animate([
        { scale:currentScale }, { scale:'1.05 1', offset:.38 }, { scale:'1 1' }
      ], { duration:520, easing:'ease-in-out' });
    }
    lastCenter = center;
    lastWidth = bounds.width;
  }
  function sync() { if (!gesture?.dragged) mark(getPage()); }
  function clear() { gesture = null; nav.classList.remove('is-dragging'); view.classList.remove('is-swiping'); sync(); }
  function pointerDown(event, surface) {
    if (!canNavigate() || event.isPrimary === false || event.button > 0 || (surface === 'page' && event.pointerType !== 'touch')) return;
    if (surface === 'page' && event.target.closest('button,a,input,select,textarea,summary,canvas,label,[role="slider"],[data-map],[data-no-swipe]')) return;
    suppressClickUntil = 0;
    if (gesture) { clear(); return; }
    gesture = { id: event.pointerId, surface, x: event.clientX, y: event.clientY, dragged: false, target: getPage(), rejected: false };
  }
  function pointerMove(event) {
    if (!gesture || gesture.id !== event.pointerId || gesture.rejected) return;
    const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
    if (!gesture.dragged) {
      if (Math.abs(dy) > 10 && Math.abs(dy) >= Math.abs(dx)) { gesture.rejected = true; return; }
      if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(dy) * 1.35) return;
      gesture.dragged = true;
      if (gesture.surface === 'nav') { nav.setPointerCapture(event.pointerId); nav.classList.add('is-dragging'); }
      else view.classList.add('is-swiping');
    }
    event.preventDefault();
    if (gesture.surface === 'nav') {
      const closest = buttons.reduce((a, b) => {
        const ar = a.getBoundingClientRect(), br = b.getBoundingClientRect();
        return Math.abs(event.clientX - ar.left - ar.width / 2) < Math.abs(event.clientX - br.left - br.width / 2) ? a : b;
      });
      gesture.target = closest.dataset.page; mark(gesture.target, event.clientX);
    } else {
      const index = pages.indexOf(getPage()), direction = dx < 0 ? 1 : -1;
      gesture.target = Math.abs(dx) >= Math.min(72, view.clientWidth * .18) ? pages[Math.max(0, Math.min(pages.length - 1, index + direction))] : getPage();
      mark(gesture.target);
    }
  }
  function pointerUp(event) {
    if (!gesture || gesture.id !== event.pointerId) return;
    const { dragged, target } = gesture;
    if (dragged) {
      suppressClickUntil = performance.now() + 350;
      if (target !== getPage() && canNavigate()) navigate(target, { focus: false });
    }
    clear();
  }
  for (const [surface, node] of [['nav', nav], ['page', view]]) {
    node.addEventListener('pointerdown', event => pointerDown(event, surface));
    node.addEventListener('pointermove', pointerMove, { passive: false });
    node.addEventListener('pointerup', pointerUp);
    node.addEventListener('pointercancel', clear);
    node.addEventListener('lostpointercapture', event => { if (event.target === node && gesture) clear(); });
    node.addEventListener('click', event => { if (performance.now() < suppressClickUntil) { event.preventDefault(); event.stopImmediatePropagation(); } }, true);
  }
  nav.addEventListener('keydown', event => {
    if (!['ArrowLeft','ArrowRight','Home','End'].includes(event.key) || !canNavigate()) return;
    event.preventDefault();
    const current = pages.indexOf(getPage());
    const index = event.key === 'Home' ? 0 : event.key === 'End' ? pages.length - 1 : Math.max(0, Math.min(pages.length - 1, current + (event.key === 'ArrowRight' ? 1 : -1)));
    navigate(pages[index], { focus: false }); buttons[index].focus();
  });
  const observer = new ResizeObserver(sync); observer.observe(nav);
  sync();
  return { sync, animate(node, direction) {
    for (const animation of node.getAnimations?.() || []) animation.cancel();
    if (matchMedia('(prefers-reduced-motion: reduce)').matches || !node.animate) return;
    const frames = node.id === 'page-route' ? [{opacity:.98},{opacity:1}] : [{opacity:.94,transform:'translateY(6px)'},{opacity:1,transform:'translateY(0)'}];
    node.animate(frames,{duration:240,easing:'cubic-bezier(.2,.7,.2,1)'});
  } };
}
