globalThis.onerror = function (message, url, line, col, err) {
  console.log('globalThis onerror', arguments);
  if (!globalThis.localStorage) {
    return;
  }
  var log = localStorage['log'] || '';
  if (err && err.stack) {
    log += err.stack + '\n\n';
  } else {
    log += url + ':' + line + ':' + col + ':\t' + message + '\n\n';
  }
  localStorage['log'] = log;
};
