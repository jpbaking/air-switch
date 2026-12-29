queryTab = (cb) ->
  chrome.tabs.query {active: true, lastFocusedWindow: true}, (tabs) ->
    if tabs.length == 0 or not (tabs[0].pendingUrl || tabs[0].url)
      cb()
    else
      cb(tabs[0])

getActiveTab = (activeTabId, cb) ->
  unless activeTabId
    sp = new URLSearchParams(document.location.search)
    activeTabId = sp.get('activeTabId')
  activeTabId = parseInt(activeTabId)
  if activeTabId
    chrome.tabs.get(activeTabId).then(cb).catch(->
      cb()
    )
  else
    queryTab(cb)

createOmegaTarget = ->
  decodeError = (obj) ->
    if obj._error == 'error'
      err = new Error(obj.message)
      err.name = obj.name
      err.stack = obj.stack
      err.original = obj.original
      err
    else
      obj

  callBackgroundNoReply = (method, args...) ->
    chrome.runtime.sendMessage({
      method: method
      args: args
      noReply: true
    })

  callBackground = (method, args...) ->
    new Promise (resolve, reject) ->
      # On Manifest V3 the background service worker may be asleep or still
      # initializing when the popup is opened right after a browser restart.
      # In that case sendMessage fails with chrome.runtime.lastError (e.g.
      # "Could not establish connection" or "The message port closed before a
      # response was received") and no response is ever delivered. Without a
      # retry the popup would hang forever showing only the toolbar icon, so
      # retry a few times with a small backoff to ride out the wake-up race.
      #
      # If the worker failed to start on a cold start, Chrome marks it invalid
      # and refuses to wake it again for a while; sendMessage then fails with
      # "Receiving end does not exist." A handful of quick retries is not
      # enough to ride that out, so on that specific error keep retrying with
      # a much longer exponential backoff (~15s total) before giving up.
      maxAttempts = 5
      maxWorkerDownAttempts = 9
      send = (attempt) ->
        chrome.runtime.sendMessage({
          method: method
          args: args
        }, (response) ->
          if chrome.runtime.lastError?
            err = chrome.runtime.lastError
            workerDown =
              err.message?.indexOf('Receiving end does not exist') >= 0
            max = if workerDown then maxWorkerDownAttempts else maxAttempts
            if attempt < max
              delay = if workerDown and attempt > maxAttempts
                2000 * Math.pow(2, attempt - maxAttempts - 1)
              else
                100 * attempt
              setTimeout((-> send(attempt + 1)), delay)
            else
              reject(err)
            return
          if response?.error
            reject(decodeError(response.error))
          else
            resolve(response?.result)
        )
        return
      send(1)

  connectBackground = (name, message, callback) ->
    port = chrome.runtime.connect({name: name})
    onDisconnect = ->
      port.onDisconnect.removeListener(onDisconnect)
      port.onMessage.removeListener(callback)
    port.onDisconnect.addListener(onDisconnect)

    port.postMessage(message)
    port.onMessage.addListener(callback)
    return

  isChromeUrl = (url) -> url.substr(0, 6) == 'chrome' or
    url.substr(0, 4) == 'moz-' or url.substr(0, 6) == 'about:'

  optionsChangeCallback = []
  requestInfoCallback = null
  prefix = 'omega.local.'
  urlParser = document.createElement('a')

  omegaTarget =
    options: null
    state: (name, value) ->
      if arguments.length == 1
        if Array.isArray(name)
          callBackground('getState', name).then (values) ->
            name.map((key) -> values[key])
        else
          callBackground('getState', [name]).then (values) ->
            values[name]
      else
        newItem = {}
        newItem[name] = value
        callBackground('setState', newItem).then ->
          value
    lastUrl: (url) ->
      name = 'web.last_url'
      if url
        localStorage[prefix + name] = url
        url
      else
        try
          JSON.parse(localStorage[prefix + name])
        catch
          localStorage[prefix + name]
    addOptionsChangeCallback: (callback) ->
      optionsChangeCallback.push(callback)
      return ->
        idx = optionsChangeCallback.indexOf(callback)
        optionsChangeCallback.splice(idx, 1) if idx >= 0
    refresh: (args) ->
      callBackground('getAll').then (opt) ->
        omegaTarget.options = opt
        for callback in optionsChangeCallback
          callback(omegaTarget.options)
        return args
    renameProfile: (fromName, toName) ->
      callBackground('renameProfile', fromName, toName).then omegaTarget.refresh
    replaceRef: (fromName, toName) ->
      callBackground('replaceRef', fromName, toName).then omegaTarget.refresh
    optionsPatch: (patch) ->
      callBackground('patch', patch).then omegaTarget.refresh
    resetOptions: (opt) ->
      callBackground('reset', opt).then omegaTarget.refresh
    getMessage: chrome.i18n.getMessage.bind(chrome.i18n)
    openOptions: (hash) ->
      new Promise (resolve) ->
        options_url = chrome.runtime.getURL('options.html')
        chrome.tabs.query url: options_url, (tabs) ->
          url = if hash
            urlParser.href = tabs[0]?.url || options_url
            urlParser.hash = hash
            urlParser.href
          else
            options_url
          if tabs.length > 0
            props = {active: true}
            if hash
              props.url = url
            chrome.tabs.update(tabs[0].id, props)
          else
            chrome.tabs.create({url: url})
          resolve()
    applyProfile: (name) ->
      callBackground('applyProfile', name)
    applyProfileNoReply: (name) ->
      callBackgroundNoReply('applyProfile', name)
    addTempRule: (domain, profileName, toggle) ->
      callBackground('addTempRule', domain, profileName, toggle)
    getTempRules: -> callBackground('getTempRules')
    openTempRules: ->
      new Promise (resolve) ->
        url = chrome.runtime.getURL('popup/temp_rules/index.html')
        chrome.tabs.query url: url, (tabs) ->
          if tabs?.length > 0
            chrome.tabs.update(tabs[0].id, {active: true}, -> resolve())
          else
            chrome.tabs.create({url: url}, -> resolve())
    addCondition: (condition, profileName) ->
      callBackground('addCondition', condition, profileName)
    addProfile: (profile) ->
      callBackground('addProfile', profile).then omegaTarget.refresh
    setDefaultProfile: (profileName, defaultProfileName) ->
      callBackground('setDefaultProfile', profileName, defaultProfileName)
    getActivePageInfo: (activeTabId) ->
      new Promise((resolve) ->
        getActiveTab activeTabId, (tab) ->
          unless tab
            resolve(null)
            return
          args = {tabId: tab.id, url: tab.pendingUrl || tab.url}
          if tab.id and requestInfoCallback
            connectBackground('tabRequestInfo', args,
              requestInfoCallback)
          resolve(callBackground('getPageInfo', args))
      ).then (info) -> if info?.url then info else null
    refreshActivePage: (activeTabId) ->
      new Promise (resolve) ->
        getActiveTab activeTabId, (tab) ->
          unless tab
            return resolve()
          url = tab.pendingUrl || tab.url
          if url and not isChromeUrl(url)
            if tab.pendingUrl
              chrome.tabs.update(tab.id, {url})
            else
              chrome.tabs.reload(tab.id, {bypassCache: true})
          resolve()
    openManage: ->
      chrome.tabs.create url: 'chrome://extensions/?id=' + chrome.runtime.id
    openShortcutConfig: ->
      if globalThis.browser?.commands?.openShortcutSettings
        browser.commands.openShortcutSettings()
        return
      chrome.tabs.create url: 'chrome://extensions/configureCommands'
    setRequestInfoCallback: (callback) ->
      requestInfoCallback = callback

  return omegaTarget

window.OmegaTargetWeb = createOmegaTarget()
