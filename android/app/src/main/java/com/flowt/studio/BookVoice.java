package com.flowt.studio;

import ai.onnxruntime.*;
import android.util.Base64;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.nio.*;
import java.security.MessageDigest;
import java.util.*;
import java.util.concurrent.*;

@CapacitorPlugin(name="BookVoice")
public class BookVoice extends Plugin {
    private static final long SIZE = 92361116;
    private static final String HASH = "fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478";
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor();
    private OrtSession model;
    private ScheduledFuture<?> idle;
    private File asset() { return new File(getContext().getNoBackupFilesDir(), "kokoro-q8-v1.onnx"); }
    private void release() {
        try { if (model != null) model.close(); } catch (Exception ignored) {}
        model = null;
    }
    @PluginMethod public void ready(PluginCall call) {
        call.resolve(new JSObject().put("ready",asset().length()==SIZE));
    }
    @PluginMethod public void stage(PluginCall call) {
        worker.execute(() -> {
            File file=asset(), partial=new File(file.getParentFile(),file.getName()+".partial");
            try {
                int offset=call.getInt("offset",-1);
                String data=call.getString("data","");
                if(offset<0||data.length()>1400000)throw new IOException("Invalid packet");
                byte[] bytes=Base64.decode(data,Base64.NO_WRAP);
                if((offset>0&&partial.length()!=offset)||offset+bytes.length>SIZE)throw new IOException("Invalid offset");
                try(FileOutputStream out=new FileOutputStream(partial,offset>0)){out.write(bytes);}
                if(partial.length()==SIZE){
                    MessageDigest digest=MessageDigest.getInstance("SHA-256");
                    try(InputStream stream=new FileInputStream(partial)){
                        byte[] buffer=new byte[65536]; int n;
                        while((n=stream.read(buffer))!=-1)digest.update(buffer,0,n);
                    }
                    StringBuilder hex=new StringBuilder();
                    for(byte b:digest.digest())hex.append(String.format(Locale.ROOT,"%02x",b&255));
                    if(!HASH.equals(hex.toString())||!partial.renameTo(file))throw new IOException("Invalid model file");
                }
                call.resolve();
            }catch(Exception error){partial.delete();call.reject("Unable to prepare Android voice engine.");}
        });
    }
    @PluginMethod public void render(PluginCall call) {
        worker.execute(() -> {
            if(idle!=null)idle.cancel(false);
            try {
                JSArray ids=call.getArray("ids"), style=call.getArray("style");
                if(ids==null||ids.length()<3||ids.length()>512||style==null||style.length()!=256)
                    throw new IllegalArgumentException();
                long[] tokens=new long[ids.length()];
                for(int i=0;i<tokens.length;i++)tokens[i]=ids.getLong(i);
                float[] voice=new float[256];
                for(int i=0;i<256;i++)voice[i]=(float)style.getDouble(i);
                OrtEnvironment env=OrtEnvironment.getEnvironment();
                if(model==null)try(OrtSession.SessionOptions options=new OrtSession.SessionOptions()){
                    options.setIntraOpNumThreads(3);
                    options.setInterOpNumThreads(1);
                    model=env.createSession(asset().getAbsolutePath(),options);
                }
                try(OnnxTensor text=OnnxTensor.createTensor(env,LongBuffer.wrap(tokens),new long[]{1,tokens.length});
                    OnnxTensor voiceTensor=OnnxTensor.createTensor(env,FloatBuffer.wrap(voice),new long[]{1,256});
                    OnnxTensor speed=OnnxTensor.createTensor(env,FloatBuffer.wrap(new float[]{call.getFloat("speed",1f)}),new long[]{1});
                    OrtSession.Result output=model.run(inputs(text,voiceTensor,speed))){
                    FloatBuffer audio=((OnnxTensor)output.get("waveform").get()).getFloatBuffer();
                    ByteBuffer bytes=ByteBuffer.allocate(audio.remaining()*4).order(ByteOrder.LITTLE_ENDIAN);
                    bytes.asFloatBuffer().put(audio);
                    call.resolve(new JSObject().put("pcm",Base64.encodeToString(bytes.array(),Base64.NO_WRAP)));
                }
            }catch(Exception|LinkageError error){release();call.reject("Android voice could not generate audio.");}
            finally{if(!worker.isShutdown())idle=worker.schedule(this::release,25,TimeUnit.SECONDS);}
        });
    }
    private Map<String,OnnxTensor> inputs(OnnxTensor text,OnnxTensor voice,OnnxTensor speed){
        Map<String,OnnxTensor> map=new HashMap<>();
        map.put("input_ids",text);map.put("style",voice);map.put("speed",speed);
        return map;
    }
    @Override protected void handleOnDestroy() {
        if(idle!=null)idle.cancel(false);
        worker.execute(this::release);
        worker.shutdown();
    }
}
