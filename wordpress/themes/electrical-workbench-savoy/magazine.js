// Lets a reader stop the moving light on the homepage picture.
(function () {
  var button = document.querySelector('.ewb-motion');
  if (!button || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  button.hidden = false;
  button.addEventListener('click', function () {
    var paused = button.parentNode.classList.toggle('ewb-paused');
    button.textContent = paused ? 'Play motion' : 'Pause motion';
  });
})();
