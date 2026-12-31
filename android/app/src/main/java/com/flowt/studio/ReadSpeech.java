package com.flowt.studio;

import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.*;

@CapacitorPlugin(name="ReadSpeech")
public class ReadSpeech extends Plugin {
    // Voice enumeration makes Binder calls. Never block WebView rendering.
    private final ExecutorService speech = Executors.newSingleThreadExecutor();
    private void dispatch(Runnable task) {
        try { speech.execute(task); }
        catch (java.util.concurrent.RejectedExecutionException ignored) { /* destroyed */ }
    }
    private final Map<String, Voice> available = new TreeMap<>();
    private final List<PluginCall> waiting = new ArrayList<>();
    private TextToSpeech engine;
    private boolean ready;
    private String session;

    @PluginMethod public void voices(PluginCall call) {
        dispatch(() -> {
            if (ready) { list(call); return; }
            waiting.add(call);
            if (engine != null) return;
            engine = new TextToSpeech(getContext(), status -> dispatch(() -> {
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
        Voice defaultVoice = engine.getDefaultVoice();
        for (Voice v : available.values()) {
            JSObject item = new JSObject();
            item.put("voiceURI", v.getName());
            item.put("name", v.getName().replace("-local", ""));
            item.put("lang", v.getLocale().toLanguageTag());
            item.put("localService", true);
            item.put("default", v.equals(defaultVoice));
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
        dispatch(() -> {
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
        dispatch(() -> {
            if (session != null && session.equals(c.getString("session"))) {
                session = null;
                engine.stop();
            }
            c.resolve();
        });
    }

    @Override protected void handleOnDestroy() {
        dispatch(() -> {
            if (engine != null) { engine.stop(); engine.shutdown(); engine = null; }
            ready = false;
            waiting.clear();
            speech.shutdown();
        });
    }
}
