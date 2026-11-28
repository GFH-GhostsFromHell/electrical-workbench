(function (root) {
  function dimensions(values) {
    if (values.some(value => !Number.isFinite(value) || value < 0)) {
      throw new Error('Enter non-negative finite dimensions.');
    }
  }

  function mastGuying(spanM, clampToAttachmentM, loadedTensionKg) {
    dimensions([spanM, clampToAttachmentM]);
    if (loadedTensionKg !== null) dimensions([loadedTensionKg]);
    if (spanM > 30 || clampToAttachmentM > 1.5 || loadedTensionKg > 270) return 'required';
    return loadedTensionKg === null ? 'unknown' : 'below-triggers';
  }

  function span(a, b) {
    if ([...a, ...b].some(value => !Number.isFinite(value))) throw new Error('Enter finite coordinates.');
    return Math.hypot(b[0] - a[0], b[1] - a[1]);
  }

  function lineAngle(a, b, c) {
    if (!span(a, b) || !span(b, c)) throw new Error('Adjacent poles must have different coordinates.');
    const first = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const second = Math.atan2(c[1] - b[1], c[0] - b[0]);
    const difference = second - first;
    return Math.abs(Math.atan2(Math.sin(difference), Math.cos(difference))) * 180 / Math.PI;
  }

  function guyGeometry(riseM, leadM) {
    dimensions([riseM, leadM]);
    if (!riseM || !leadM) throw new Error('Guy rise and lead must be greater than zero.');
    return {lengthM: Math.hypot(riseM, leadM), elevationDeg: Math.atan2(riseM, leadM) * 180 / Math.PI};
  }

  const methods = {mastGuying, span, lineAngle, guyGeometry};
  if (typeof module !== 'undefined') module.exports = methods;
  else root.OverheadLayoutMath = methods;
})(globalThis);
