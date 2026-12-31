package com.flowt.studio;

import android.os.Handler;
import android.os.Looper;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.*;

@CapacitorPlugin(name="ReadSpeech")
public class ReadSpeech extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private final Map<String, Voice> available = new TreeMap<>();
    private final List<PluginCall> waiting = new ArrayList<>();
    private TextToSpeech engine;
    private boolean ready;
    private String session;

    @PluginMethod public void voices(PluginCall call) {
        main.post(() -> {
            if (ready) { list(call); return; }
            waiting.add(call);
            if (engine != null) return;
            engine = new TextToSpeech(getContext(), status -> main.post(() -> {
                if (engine == null) return;
                ready = status == TextToSpeech.SUCCESS;
                if (ready) engine.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                    public void onStart(String id) { emit(id, "start", 0); }
                    public void onRangeStart(String id, int start, int end, int frame) { emit(id, "word", start); }
                    public void onDone(String id) { emit(id, "done", 0); }
                    public void onError(String id) { emit(id, "error", 0); }
                });
                else { engine.shutdown(); engine = null; }
                for (PluginCall c : waiting) {
                    if (ready) list(c);
                    else c.reject("Android speech unavailable");
                }
                waiting.clear();
            }));
        });
    }

    private void list(PluginCall call) {
        available.clear();
        Set<Voice> voices = engine.getVoices();
        if (voices != null) for (Voice v : voices) {
            if (!v.isNetworkConnectionRequired() && !v.getFeatures().contains("notInstalled"))
                available.put(v.getName(), v);
        }
        JSArray out = new JSArray();
        for (Voice v : available.values()) {
            JSObject item = new JSObject();
            item.put("voiceURI", v.getName());
            item.put("name", v.getName().replace("-local", ""));
            item.put("lang", v.getLocale().toLanguageTag());
            item.put("localService", true);
            item.put("default", v.equals(engine.getDefaultVoice()));
            out.put(item);
        }
        call.resolve(new JSObject().put("voices", out));
    }

    private void emit(String id, String type, int at) {
        JSObject event = new JSObject();
        event.put("id", id);
        event.put("type", type);
        event.put("at", at);
        notifyListeners("progress", event);
    }

    @PluginMethod public void enqueue(PluginCall c) {
        main.post(() -> {
            String key = c.getString("session");
            if (!ready || key == null) { c.reject("Voice unavailable"); return; }
            if (c.getBoolean("first", false)) {
                engine.stop();
                session = key;
                Voice voice = available.get(c.getString("voice"));
                if (voice == null || engine.setVoice(voice) != TextToSpeech.SUCCESS ||
                    engine.setSpeechRate(c.getFloat("rate", 1f)) != TextToSpeech.SUCCESS ||
                    engine.setPitch(c.getFloat("pitch", 1f)) != TextToSpeech.SUCCESS) {
                    session = null;
                    c.reject("Select an installed Android voice."); return;
                }
            }
            if (!key.equals(session)) { c.reject("Stopped"); return; }
            if (engine.speak(c.getString("text", ""), TextToSpeech.QUEUE_ADD, null,
                    c.getString("id")) == TextToSpeech.SUCCESS) c.resolve();
            else c.reject("Speech failed");
        });
    }

    @PluginMethod public void stop(PluginCall c) {
        main.post(() -> {
            if (session != null && session.equals(c.getString("session"))) {
                session = null;
                engine.stop();
            }
            c.resolve();
        });
    }

    @Override protected void handleOnDestroy() {
        main.post(() -> {
            if (engine != null) { engine.stop(); engine.shutdown(); engine = null; }
            ready = false;
            waiting.clear();
        });
    }
}
