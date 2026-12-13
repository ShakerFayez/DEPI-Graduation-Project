import { formattingSettings } from "powerbi-visuals-utils-formattingmodel";
import FormattingSettingsCard = formattingSettings.SimpleCard;
import FormattingSettingsSlice = formattingSettings.Slice;
import FormattingSettingsModel = formattingSettings.Model;
/**
 * Copilot Appearance Formatting Card (matches capabilities.json objects.copilotAppearance)
 */
declare class CopilotAppearanceCardSettings extends FormattingSettingsCard {
    showHeader: formattingSettings.ToggleSwitch;
    showStarterPrompts: formattingSettings.ToggleSwitch;
    name: string;
    displayName: string;
    slices: Array<FormattingSettingsSlice>;
}
export declare class VisualFormattingSettingsModel extends FormattingSettingsModel {
    copilotAppearanceCard: CopilotAppearanceCardSettings;
    cards: CopilotAppearanceCardSettings[];
}
export {};
