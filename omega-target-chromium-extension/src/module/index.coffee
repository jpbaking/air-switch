module.exports =
  Storage: require('./storage')
  Options: require('./options')
  ChromeTabs: require('./tabs')
  WebRequestMonitor: require('./web_request_monitor')
  Inspect: require('./inspect')
  Url: require('url')
  proxy: require('./proxy')

for name, value of require('omega-target')
  module.exports[name] ?= value
