// Lets a reader stop the moving light, and rests the workplace pictures that are off the screen.
(function () {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  document.querySelectorAll('.ewb-motion').forEach(function (button) {
    button.hidden = false;
    button.addEventListener('click', function () {
      var paused = button.closest('section').classList.toggle('ewb-paused');
      button.textContent = paused ? 'Play motion' : 'Pause motion';
    });
  });
  if (!('IntersectionObserver' in window)) return;
  var watch = new IntersectionObserver(function (entries) {
    entries.forEach(function (entry) { entry.target.classList.toggle('ewb-resting', !entry.isIntersecting); });
  });
  document.querySelectorAll('.ewb-work').forEach(function (picture) { watch.observe(picture); });
})();
