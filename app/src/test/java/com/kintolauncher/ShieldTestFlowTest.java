package com.kintolauncher;

import android.app.Activity;
import android.app.Notification;
import android.app.NotificationManager;
import android.os.Looper;
import android.service.notification.NotificationListenerService;
import android.service.notification.StatusBarNotification;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import java.time.Duration;
import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk=35)
public class ShieldTestFlowTest {
    private JSONObject status() throws Exception { return new JSONObject(ShieldTest.INSTANCE.getStatus()); }

    @Test public void onlyListenerRemovalOfThisTestPassesAndNoProbeEntersHistory() throws Exception {
        var controller=Robolectric.buildService(KintoNotificationListener.class).create();
        try (var activity=Robolectric.buildActivity(Activity.class).setup()) {
            var host=activity.get();
            var listener=controller.get();
            listener.onListenerConnected();
            var manager=host.getSystemService(NotificationManager.class);
            shadowOf(host.getApplication()).grantPermissions(android.Manifest.permission.POST_NOTIFICATIONS);
            RoutineMemory.INSTANCE.save(host,"{}");
            ShieldTest.INSTANCE.start(host);
            assertEquals("blocked",status().getString("stage"));
            assertEquals(0,manager.getActiveNotifications().length);
            RoutineMemory.INSTANCE.save(host,"{\"dismissPromosSince\":1}");
            for (int reason : new int[]{NotificationListenerService.REASON_CANCEL,NotificationListenerService.REASON_LISTENER_CANCEL}) {
                ShieldTest.INSTANCE.start(host);
                assertEquals("posted",status().optString("stage"));
                // Robolectric uses uptime for posts. Android supplies wall-clock milliseconds.
                var source=manager.getActiveNotifications()[0];
                var posted=new StatusBarNotification(source.getPackageName(),source.getOpPkg(),
                    source.getId(),source.getTag(),source.getUid(),0,0,source.getNotification(),
                    source.getUser(),System.currentTimeMillis());
                shadowOf(listener).addActiveNotification(posted);
                listener.onNotificationPosted(posted);
                assertEquals(status().toString(),"requested",status().getString("stage"));
                assertEquals(0,listener.getActiveNotifications().length);
                assertEquals("[]",KintoNotificationListener.Companion.recentAsJson());
                listener.onNotificationRemoved(posted,null,reason);
                assertEquals(reason==NotificationListenerService.REASON_CANCEL ? "failed" : "confirmed",status().getString("stage"));
                assertEquals("[]",NativeShield.INSTANCE.history(host));
                manager.cancel(posted.getTag(),posted.getId());
            }
        } finally { controller.destroy(); }
    }

    @Test public void missingListenerCallbackFailsAndCleansOnlyOurTest() throws Exception {
        var controller=Robolectric.buildService(KintoNotificationListener.class).create();
        try (var activity=Robolectric.buildActivity(Activity.class).setup()) {
            var host=activity.get();
            controller.get().onListenerConnected();
            shadowOf(host.getApplication()).grantPermissions(android.Manifest.permission.POST_NOTIFICATIONS);
            RoutineMemory.INSTANCE.save(host,"{\"dismissPromosSince\":1}");
            var manager=host.getSystemService(NotificationManager.class);
            ShieldTest.INSTANCE.start(host);
            var posted=manager.getActiveNotifications()[0];
            manager.notify("unrelated",posted.getId(),posted.getNotification());
            shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(9));
            assertEquals("failed",status().getString("stage"));
            assertEquals(1,manager.getActiveNotifications().length);
            assertEquals("unrelated",manager.getActiveNotifications()[0].getTag());
            assertEquals("[]",NativeShield.INSTANCE.history(host));
        } finally { controller.destroy(); }
    }

    @Test public void liveDismissalsRequireConfirmationAndHistoryStoresOnlyMetadata() throws Exception {
        var controller=Robolectric.buildService(KintoNotificationListener.class).create();
        try {
            var listener=controller.get();
            listener.onListenerConnected();
            RoutineMemory.INSTANCE.save(listener,"{\"dismissPromosSince\":1}");
            for (int id=1;id<=3;id++) {
                var n=new Notification.Builder(listener,"test").setContentTitle("Private title").setContentText("20% off · unsubscribe").build();
                var sbn=new StatusBarNotification("test.source","test.source",id,"private-tag",1000,0,0,n,
                    android.os.Process.myUserHandle(),System.currentTimeMillis());
                if (id!=3) shadowOf(listener).addActiveNotification(sbn);
                listener.onNotificationPosted(sbn);
                shadowOf(Looper.getMainLooper()).idle();
                if (id==1) listener.onNotificationRemoved(sbn,null,NotificationListenerService.REASON_LISTENER_CANCEL);
                shadowOf(Looper.getMainLooper()).idleFor(Duration.ofSeconds(9));
            }
            var raw=NativeShield.INSTANCE.history(listener);
            assertFalse(raw.contains("Private title") || raw.contains("unsubscribe") || raw.contains("private-tag"));
            var rows=new JSONArray(raw);
            assertEquals(raw,3,rows.length());
            assertEquals("request",rows.getJSONObject(0).getString("failure"));
            assertEquals("timeout",rows.getJSONObject(1).getString("failure"));
            assertTrue(rows.getJSONObject(2).getBoolean("dismissed"));
        } finally { controller.destroy(); }
    }
}
