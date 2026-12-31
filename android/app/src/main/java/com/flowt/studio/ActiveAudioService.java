package com.flowt.studio;

import android.app.*;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

public class ActiveAudioService extends Service {
    private static final String CHANNEL = "active-audio";
    private PowerManager.WakeLock wake;
    private String session;

    @Override public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent == null) { stopSelf(startId); return START_NOT_STICKY; }
        String id = intent.getStringExtra("session");
        if ("end".equals(intent.getAction())) {
            if (id != null && id.equals(session)) {
                stopForeground(STOP_FOREGROUND_REMOVE);
                releaseWake();
                session = null;
                stopSelf(startId);
            }
            return START_NOT_STICKY;
        }
        session = id;
        boolean practice = intent.getBooleanExtra("practice", false);
        NotificationManager manager = getSystemService(NotificationManager.class);
        if (Build.VERSION.SDK_INT >= 26) {
            manager.createNotificationChannel(new NotificationChannel(CHANNEL, "Active audio", NotificationManager.IMPORTANCE_LOW));
        }
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent content = PendingIntent.getActivity(this, 6844, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        Notification notice = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(android.R.drawable.ic_media_play)
            .setContentTitle(practice ? "Flowt practice in progress" : "Flowt reading aloud")
            .setContentIntent(content)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setOnlyAlertOnce(true).setOngoing(true).setShowWhen(false).build();
        int type = ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK;
        if (practice && Build.VERSION.SDK_INT >= 30) type |= ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE;
        try {
            ServiceCompat.startForeground(this, 6844, notice, type);
            if (wake == null) wake = ((PowerManager)getSystemService(Context.POWER_SERVICE))
                .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Flowt:ActiveAudio");
            if (!wake.isHeld()) wake.acquire(90 * 60 * 1000L);
        } catch (SecurityException | IllegalStateException unavailable) {
            releaseWake();
            stopSelf(startId);
        }
        return START_NOT_STICKY;
    }

    private void releaseWake() {
        if (wake != null && wake.isHeld()) wake.release();
    }
    @Override public void onTaskRemoved(Intent rootIntent) { stopSelf(); }
    @Override public void onDestroy() { releaseWake(); super.onDestroy(); }
    @Override public IBinder onBind(Intent intent) { return null; }
}
