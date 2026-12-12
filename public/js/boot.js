// v13.1: instant opening — paint the last home screen (dimmed) before anything else loads.
// main.js replaces it with fresh numbers in a moment; tapping is blocked until then.
(function () {
  try {
    var h = location.hash.slice(1);
    if (h && h !== 'home') return;
    var v = JSON.parse(localStorage.getItem('cmsLastHome') || 'null');
    var n = new Date();
    var today = n.getFullYear() + '-' + String(n.getMonth() + 1).padStart(2, '0') + '-' + String(n.getDate()).padStart(2, '0');
    if (!v || v.d !== today || !v.html) return;
    var app = document.getElementById('app');
    app.innerHTML = v.html;
    app.classList.add('refreshing');
  } catch (e) { /* nothing saved: normal loading */ }
})();
