package com.flowt.studio;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override public void onCreate(Bundle state) {
        registerPlugin(ReadSpeech.class);
        registerPlugin(ReadArticle.class);
        registerPlugin(ActiveAudio.class);
        registerPlugin(DropSpeech.class);
        registerPlugin(FilledPause.class);
        registerPlugin(ReminderSettings.class);
        super.onCreate(state);
    }
}
