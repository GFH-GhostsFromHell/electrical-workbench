// The workplace pictures have a night and a day version. They follow the reader's clock until the button is used.
(function () {
  var section = document.querySelector('.ewb-jobs'), button = document.querySelector('.ewb-light');
  if (!section || !button) return;
  var hour = new Date().getHours(), light;
  function show(next) {
    light = next;
    section.dataset.light = light;
    button.textContent = light === 'day' ? 'Show night' : 'Show daylight';
    section.querySelectorAll('.ewb-scene-img').forEach(function (picture) {
      ['src', 'srcset'].forEach(function (name) {
        var plain = picture.getAttribute(name).replace(/-day(?=(-960)?\.webp)/g, '');
        picture.setAttribute(name, light === 'day' ? plain.replace(/((?:-960)?\.webp)/g, '-day$1') : plain);
      });
    });
  }
  button.hidden = false;
  show(hour >= 7 && hour < 18 ? 'day' : 'night');
  button.addEventListener('click', function () { show(light === 'day' ? 'night' : 'day'); });
})();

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
