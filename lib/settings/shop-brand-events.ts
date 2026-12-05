export const SHOP_SETTINGS_UPDATED_EVENT = "shop-settings-updated";

export function notifyShopSettingsUpdated() {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new Event(SHOP_SETTINGS_UPDATED_EVENT));
}