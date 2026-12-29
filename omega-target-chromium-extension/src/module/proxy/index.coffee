FirefoxProxyImpl = require('./proxy_impl_firefox')
ListenerProxyImpl = require('./proxy_impl_listener')
SettingsProxyImpl = require('./proxy_impl_settings')

exports.proxyImpls = [
  FirefoxProxyImpl,
  ListenerProxyImpl,
  SettingsProxyImpl
]
exports.getProxyImpl = (log) ->
  for Impl in exports.proxyImpls
    if Impl.isSupported()
      return new Impl(log)
  throw new Error('Your browser does not support proxy settings!')
