export type ScrollBehaviorSetting = "smooth" | "instant";
export type AlignModeSetting = "center" | "top";

export interface ExtensionSettings {
  enabled: boolean;
  scrollBehavior: ScrollBehaviorSetting;
  alignMode: AlignModeSetting;
  disabledDomains: string[];
}

export const SETTINGS_KEY = "settings";
