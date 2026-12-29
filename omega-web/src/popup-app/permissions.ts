interface FirefoxApi {
  proxy?: { onRequest?: unknown };
  permissions?: { contains(permissions: { origins: string[] }): Promise<boolean> };
  extension?: { isAllowedIncognitoAccess(): Promise<boolean> };
}

/**
 * Firefox lets the user withhold access to sites and to private windows, and AirSwitch can't set a
 * proxy without them. Private windows don't matter on Android, which has no context menus.
 */
export async function lacksFirefoxPermissions(): Promise<boolean> {
  const { browser, chrome } = globalThis as { browser?: FirefoxApi; chrome?: { contextMenus?: unknown } };
  if (!browser?.proxy?.onRequest || !browser.permissions || !browser.extension) return false;
  const [sites, privateWindows] = await Promise.all([
    browser.permissions.contains({ origins: ['<all_urls>'] }),
    browser.extension.isAllowedIncognitoAccess(),
  ]);
  return !sites || (!!chrome?.contextMenus && !privateWindows);
}
