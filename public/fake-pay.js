(function () {
  var token = location.pathname.split('/')[3];
  function go(result) { fetch('/api/fake/' + token + '/' + result, { method: 'POST' }).then(function () { location.href = '/t/' + token; }); }
  document.getElementById('ok').onclick = function () { go('success'); };
  document.getElementById('no').onclick = function () { go('failure'); };
})();
