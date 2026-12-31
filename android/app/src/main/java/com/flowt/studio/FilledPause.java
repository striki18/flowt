package com.flowt.studio;

import ai.onnxruntime.OnnxTensor;
import ai.onnxruntime.OrtEnvironment;
import ai.onnxruntime.OrtSession;
import android.util.Base64;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.InputStream;
import java.nio.ByteBuffer;
import java.nio.ByteOrder;
import java.nio.FloatBuffer;
import java.util.Collections;
import java.util.concurrent.*;

@CapacitorPlugin(name="FilledPause")
public class FilledPause extends Plugin {
    private final ScheduledExecutorService worker = Executors.newSingleThreadScheduledExecutor();
    private ScheduledFuture<?> idle;
    private OrtSession session;

    private void release() {
        try { if (session != null) session.close(); } catch (Exception ignored) {}
        session = null;
    }

    private void load(OrtEnvironment env) throws Exception {
        if (session != null) return;
        try (InputStream stream = getContext().getAssets().open("filler.onnx");
             OrtSession.SessionOptions options = new OrtSession.SessionOptions()) {
            byte[] weights = new byte[48157438];
            int n = 0;
            while (n < weights.length) {
                int count = stream.read(weights,n,weights.length-n);
                if (count < 0) throw new java.io.EOFException();
                n += count;
            }
            options.setIntraOpNumThreads(2);
            options.setInterOpNumThreads(1);
            session = env.createSession(weights, options);
        }
    }

    // At most six seconds of mono 16 kHz PCM. No recording is written to disk.
    @PluginMethod public void frames(PluginCall call) {
        worker.execute(() -> {
            android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_BACKGROUND);
            if (idle != null) idle.cancel(false);
            try {
                String data = call.getString("pcm","");
                if (data.length()>256000) throw new IllegalArgumentException();
                byte[] bytes = Base64.decode(data,Base64.NO_WRAP);
                int size = bytes.length/2;
                if (size<16000 || size>96000 || bytes.length%2!=0) throw new IllegalArgumentException();
                ByteBuffer input = ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN);
                float[] audio = new float[size];
                for(int i=0;i<size;i++) audio[i] = input.getShort()/32768f;
                OrtEnvironment env = OrtEnvironment.getEnvironment();
                load(env);
                try (OnnxTensor tensor = OnnxTensor.createTensor(env,FloatBuffer.wrap(audio),new long[]{1,size});
                     OrtSession.Result out = session.run(Collections.singletonMap("audio",tensor))) {
                    float[][] probs = ((float[][][])out.get("probs").get().getValue())[0];
                    org.json.JSONArray pairs = new org.json.JSONArray();
                    for(float[] frame:probs) {
                        pairs.put((double)frame[1]);
                        pairs.put((double)frame[2]);
                    }
                    JSObject response = new JSObject();
                    response.put("pairs",pairs);
                    call.resolve(response);
                }
            } catch (Exception | LinkageError error) {
                release();
                call.reject("Filler check unavailable: "+error.getClass().getSimpleName());
            } finally {
                if (!worker.isShutdown()) idle = worker.schedule(this::release,15,TimeUnit.SECONDS);
            }
        });
    }

    @Override protected void handleOnDestroy() {
        if (idle != null) idle.cancel(false);
        worker.execute(this::release);
        worker.shutdown();
    }
}
