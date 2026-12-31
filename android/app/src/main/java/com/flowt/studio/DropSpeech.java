package com.flowt.studio;

import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.util.concurrent.*;
import java.util.zip.*;
import org.json.JSONObject;
import org.vosk.Model;
import org.vosk.Recognizer;

// Only processes PCM passed by Drop. No microphone ownership or network requests.
@CapacitorPlugin(name="DropSpeech")
public class DropSpeech extends Plugin {
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor();
    private Model model;
    private Recognizer recognizer;
    private ScheduledFuture<?> idle;
    private String session;
    private int next;

    private static String timeGrammar(){
        org.json.JSONArray phrases=new org.json.JSONArray();
        phrases.put("[unk]");
        for(String day:"today tomorrow monday tuesday wednesday thursday friday saturday sunday tonight".split(" ")){
            phrases.put(day+" at"); phrases.put(day+" morning"); phrases.put(day+" evening");
        }
        for(String n:"one two three four five six seven eight nine ten eleven twelve".split(" ")){
            for(String suffix:new String[]{" am"," pm"," a m"," p m"," in the morning"," in the evening"," in the afternoon"," o'clock"," thirty pm"," thirty am"}){
                phrases.put("at "+n+suffix);
            }
        }
        phrases.put("in five ten fifteen twenty thirty forty fifty minutes hours");
        phrases.put("noon midnight quarter past half past");
        return phrases.toString();
    }

    private Model loadModel() throws IOException {
        File base = getContext().getNoBackupFilesDir();
        File dir = new File(base, "drop-en-0.15");
        File ready = new File(dir, ".complete");
        if (!ready.exists()) {
            final String prefix = "vosk-model-small-en-us-0.15/";
            try (ZipInputStream zip = new ZipInputStream(getContext().getAssets().open("drop-en.zip"))) {
                byte[] block = new byte[65536];
                for (ZipEntry entry; (entry = zip.getNextEntry()) != null;) {
                    if (entry.isDirectory() || !entry.getName().startsWith(prefix)) continue;
                    File out = new File(dir,entry.getName().substring(prefix.length()));
                    if (!out.getCanonicalPath().startsWith(dir.getCanonicalPath()+File.separator))
                        throw new IOException("Invalid model path");
                    File parent = out.getParentFile();
                    if (!parent.isDirectory() && !parent.mkdirs()) throw new IOException("Storage unavailable");
                    try (OutputStream stream = new BufferedOutputStream(new FileOutputStream(out))) {
                        for (int n; (n=zip.read(block)) != -1;) stream.write(block,0,n);
                    }
                }
            }
            if (!new File(dir,"am/final.mdl").isFile()) throw new IOException("Incomplete model");
            ready.createNewFile();
        }
        return new Model(dir.getAbsolutePath());
    }

    private String collect(String json,org.json.JSONArray words) throws org.json.JSONException {
        JSONObject result=new JSONObject(json);
        org.json.JSONArray list=result.optJSONArray("result");
        if(list!=null)for(int i=0;i<list.length();i++)words.put(list.get(i));
        return result.optString("text","");
    }

    private void end() {
        session = null;
        if (recognizer!=null) { recognizer.close(); recognizer=null; }
    }

    private void release() {
        end();
        if (model!=null) { model.close(); model=null; }
    }

    @PluginMethod public void decode(PluginCall call) {
        worker.execute(()->{
            String id=call.getString("id","");
            int index=call.getInt("index",-1);
            String payload=call.getString("pcm","");
            if (id.isEmpty() || payload.isEmpty() || payload.length()>100000 ||
                    index<0 || (index>0 && (!id.equals(session) || index!=next))) {
                call.reject("Invalid voice segment.");
                return;
            }
            if (idle!=null) idle.cancel(false);
            try {
                if (index==0) {
                    end();
                    if (model==null) model=loadModel();
                    recognizer=call.getBoolean("commandOnly",false)
                            ?new Recognizer(model,16000f,new org.json.JSONArray()
                                .put("remind me to").put("remind me tomorrow").put("please remind me")
                                .put("also remind me").put("can you remind me")
                                .put("set a reminder to").put("set reminder to")
                                .put("do not remind me").put("don't remind me")
                                .put("forget to remind me")
                                .put("[unk]").toString())
                            :call.getBoolean("timeOnly",false)
                            ?new Recognizer(model,16000f,timeGrammar()):new Recognizer(model,16000f);
                    recognizer.setWords(true);
                    session=id;
                }
                byte[] bytes=Base64.decode(payload,Base64.NO_WRAP);
                org.json.JSONArray words=new org.json.JSONArray();
                String text="";
                if (recognizer.acceptWaveForm(bytes,bytes.length))
                    text=collect(recognizer.getResult(),words);
                if (call.getBoolean("last",false)) {
                    text+=" "+collect(recognizer.getFinalResult(),words);
                    end();
                }
                next=index+1;
                JSObject value=new JSObject();
                value.put("text",text.trim());
                value.put("words",words);
                call.resolve(value);
            } catch (Exception | LinkageError error) {
                release();
                call.reject("Offline voice recognition unavailable. Check free space and retry.");
            } finally {
                if (!worker.isShutdown()) idle=worker.schedule(this::release,60,TimeUnit.SECONDS);
            }
        });
    }
    @Override protected void handleOnDestroy() {
        if (idle!=null) idle.cancel(false);
        worker.execute(this::release);
        worker.shutdown();
    }
}
