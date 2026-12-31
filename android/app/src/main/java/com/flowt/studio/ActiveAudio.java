package com.flowt.studio;

import android.content.Intent;
import androidx.core.content.ContextCompat;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name="ActiveAudio")
public class ActiveAudio extends Plugin {
    @PluginMethod public void begin(PluginCall call) {
        String session = call.getString("session", "");
        if (session.isEmpty() || session.length() > 64) { call.reject("Invalid audio session"); return; }
        Intent intent = new Intent(getContext(), ActiveAudioService.class)
            .setAction("begin").putExtra("session", session).putExtra("practice", call.getBoolean("practice", false));
        try { ContextCompat.startForegroundService(getContext(), intent); call.resolve(); }
        catch (RuntimeException unavailable) { call.reject("Background audio is unavailable."); }
    }

    @PluginMethod public void end(PluginCall call) {
        Intent intent = new Intent(getContext(), ActiveAudioService.class)
            .setAction("end").putExtra("session", call.getString("session", ""));
        try { getContext().startService(intent); call.resolve(); }
        catch (RuntimeException unavailable) { call.reject("Could not release audio session."); }
    }
}
