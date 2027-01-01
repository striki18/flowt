package com.flowt.studio;

import android.content.Intent;
import android.os.PowerManager;
import android.provider.Settings;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ReminderSettings")
public class ReminderSettings extends Plugin {
    @PluginMethod
    public void powerSaving(PluginCall call) {
        PowerManager power = getContext().getSystemService(PowerManager.class);
        JSObject result = new JSObject();
        result.put("enabled", power != null && power.isPowerSaveMode());
        call.resolve(result);
    }

    @PluginMethod
    public void openBatterySaver(PluginCall call) {
        try {
            getActivity().startActivity(new Intent(Settings.ACTION_BATTERY_SAVER_SETTINGS));
            call.resolve();
        } catch (android.content.ActivityNotFoundException error) {
            call.reject("Open Battery settings on your device.");
        }
    }
}
