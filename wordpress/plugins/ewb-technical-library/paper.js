// Draws every page of a stored PDF in the article. Pages are drawn as they come near the screen and cleared
// again when far away, so long papers do not fill a phone's memory.
const base = new URL('./vendor/pdfjs/', import.meta.url);
let library;
const pdfjs = () => library ??= import(new URL('pdf.min.js', base).href).then((lib) => {
  lib.GlobalWorkerOptions.workerSrc = new URL('pdf.worker.min.js', base).href;
  return lib;
});

async function show(section) {
  const status = section.querySelector('.ewb-paper-status');
  try {
    const lib = await pdfjs();
    const pdf = await lib.getDocument({ url: section.dataset.src, isEvalSupported: false }).promise;
    const pages = new Map();
    const draw = async (box) => {
      const state = pages.get(box);
      const width = box.clientWidth;
      if (state.width === width || !width) return;
      state.width = width;
      state.task?.cancel();
      const page = await pdf.getPage(state.number);
      const view = page.getViewport({ scale: width / page.getViewport({ scale: 1 }).width });
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const canvas = document.createElement('canvas');
      canvas.width = Math.floor(view.width * ratio);
      canvas.height = Math.floor(view.height * ratio);
      canvas.setAttribute('aria-hidden', 'true');
      const text = document.createElement('div');
      text.className = 'ewb-paper-text';
      text.style.setProperty('--total-scale-factor', view.scale);
      state.task = page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport: view, transform: [ratio, 0, 0, ratio, 0, 0] });
      try {
        await state.task.promise;
        await new lib.TextLayer({ textContentSource: page.streamTextContent(), container: text, viewport: view }).render();
      } catch (error) {
        if (error?.name === 'RenderingCancelledException') return;
        throw error;
      }
      if (state.width === width) box.replaceChildren(canvas, text);
    };
    const near = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => {
      const state = pages.get(target);
      state.near = isIntersecting;
      if (isIntersecting) draw(target).catch(console.error);
      else { state.task?.cancel(); state.width = 0; target.replaceChildren(); }
    }), { rootMargin: '1200px 0px' });
    const boxes = [];
    for (let number = 1; number <= pdf.numPages; number++) {
      const size = (await pdf.getPage(number)).getViewport({ scale: 1 });
      const box = document.createElement('div');
      box.className = 'ewb-paper-page';
      box.style.aspectRatio = `${size.width} / ${size.height}`;
      box.setAttribute('role', 'group');
      box.setAttribute('aria-label', `Page ${number} of ${pdf.numPages}`);
      pages.set(box, { number, width: 0 });
      boxes.push(box);
    }
    status.remove();
    section.append(...boxes);
    boxes.forEach((box) => near.observe(box));
    let timer;
    new ResizeObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => pages.forEach((state, box) => state.near && draw(box).catch(console.error)), 200);
    }).observe(section);
  } catch (error) {
    console.error(error);
    status.textContent = 'This paper could not be loaded. Reload the page to try again.';
  }
}

const start = new IntersectionObserver((entries) => entries.forEach(({ target, isIntersecting }) => {
  if (isIntersecting) { start.unobserve(target); show(target); }
}), { rootMargin: '1500px 0px' });
document.querySelectorAll('.ewb-paper').forEach((section) => start.observe(section));
