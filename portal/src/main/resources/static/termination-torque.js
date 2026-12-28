(function (root) {
  const factors = {'N·m': 1, 'lbf·in': 0.1129848290276167, 'lbf·ft': 1.3558179483314004};
  function convertTorque(value, unit) {
    if (!Number.isFinite(value) || value <= 0 || !Object.hasOwn(factors, unit)) {
      throw new Error('Enter a positive torque and select its unit.');
    }
    const nm = value * factors[unit];
    const converted = Object.fromEntries(Object.entries(factors).map(([name, factor]) => [name, nm / factor]));
    if (Object.values(converted).some(result => !Number.isFinite(result) || result <= 0)) {
      throw new Error('Torque is outside the supported conversion range.');
    }
    return converted;
  }

  if (typeof module !== 'undefined') {
    module.exports = {convertTorque};
    return;
  }

  const form = root.document.getElementById('torque-form');
  const result = root.document.getElementById('torque-result');
  form.addEventListener('submit', event => {
    event.preventDefault();
    const data = new FormData(form);
    result.removeAttribute('data-no-answer');
    try {
      const values = convertTorque(Number(data.get('torque')), data.get('unit'));
      const format = new Intl.NumberFormat(undefined, {maximumSignificantDigits: 6});
      result.textContent = Object.entries(values).map(([unit, value]) => format.format(value) + ' ' + unit).join(' · ');
    } catch (error) {
      result.setAttribute('data-no-answer', '');
      result.textContent = error.message;
    }
  });
  form.addEventListener('input', () => { result.textContent = ''; });
})(globalThis);
