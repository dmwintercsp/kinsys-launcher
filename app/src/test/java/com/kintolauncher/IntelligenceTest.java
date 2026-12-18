package com.kintolauncher;

import android.app.Notification;
import android.service.notification.StatusBarNotification;
import org.json.JSONArray;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
public class IntelligenceTest {
    @Test public void notificationLaunchUsesSenderOptionsAndOnlyAllowsVisibleOnModernAndroid() {
        var listener = KintoNotificationListener.Companion;
        assertEquals(android.app.ActivityOptions.MODE_BACKGROUND_ACTIVITY_START_ALLOWED,
            listener.launchOptions().getPendingIntentBackgroundActivityStartMode());
        assertEquals(4, listener.senderMode(36));
    }

    @Test public void userSelectionSendsOnlyTheExactNotificationIntent() throws Exception {
        var controller = Robolectric.buildService(KintoNotificationListener.class).create();
        var listener = controller.get();
        var cache = KintoNotificationListener.Companion;
        try {
            listener.onListenerConnected();
            var target = android.app.PendingIntent.getActivity(listener, 1,
                new android.content.Intent("test.VIEW_ALERT").setData(android.net.Uri.parse("test://item/38")),
                android.app.PendingIntent.FLAG_IMMUTABLE);
            var n = new Notification.Builder(listener, "test").setContentTitle("Test").setContentIntent(target).build();
            var sbn = new StatusBarNotification("android","android",1,null,1000,0,0,n,android.os.Process.myUserHandle(),1L);
            listener.onNotificationPosted(sbn);
            long rev = new JSONArray(cache.recentAsJson()).getJSONObject(0).getLong("revision");
            assertFalse(cache.openIntent(sbn.getKey(),listener,rev-1));
            assertTrue(cache.openIntent(sbn.getKey(),listener,rev));
            var intent = org.robolectric.Shadows.shadowOf(listener.getApplication()).getNextStartedActivity();
            assertEquals("test://item/38",intent.getDataString());
            cache.updateBrief(sbn.getKey(),rev,"hide");
            assertFalse(cache.openIntent(sbn.getKey(),listener,rev));
        } finally {controller.destroy();}
    }

    @Test public void settingsAndResetsAreVisibleAcrossBothWindows() {
        var app = org.robolectric.RuntimeEnvironment.getApplication();
        var home = new KintoNativeBridge(app, js -> kotlin.Unit.INSTANCE);
        var arc = new KintoNativeBridge(app, js -> kotlin.Unit.INSTANCE);
        home.writeRoutine("{\"learning\":false,\"history\":[]}");
        assertEquals(home.readRoutine(), arc.readRoutine());
        arc.writeRoutine("{}");
        assertEquals("{}", home.readRoutine());
    }

    @Test public void hiddenOrRemovedAlertsAndStaleModelResultsCannotReappear() throws Exception {
        var controller = Robolectric.buildService(KintoNotificationListener.class).create();
        var listener = controller.get();
        var cache = KintoNotificationListener.Companion;
        try {
            var n = new Notification.Builder(listener,"test").setContentTitle(listener.getPackageName()).build();
            var sbn = new StatusBarNotification("android","android",1,null,1000,0,0,n,android.os.Process.myUserHandle(),1L);
            listener.onNotificationPosted(sbn);
            long old = new JSONArray(cache.recentAsJson()).getJSONObject(0).getLong("revision");
            cache.updateBrief(sbn.getKey(),old,"hide");
            assertTrue(new JSONArray(cache.recentAsJson()).getJSONObject(0).getBoolean("hidden"));
            listener.onNotificationPosted(sbn);
            cache.updateBrief(sbn.getKey(),old,"{}");
            var updated = new JSONArray(cache.recentAsJson()).getJSONObject(0);
            assertFalse(updated.has("hidden"));
            assertFalse(updated.has("analysis"));
            cache.updateBrief(sbn.getKey(),updated.getLong("revision"),"{}");
            assertTrue(new JSONArray(cache.recentAsJson()).getJSONObject(0).has("analysis"));
            listener.onNotificationRemoved(sbn);
            assertEquals("[]",cache.recentAsJson());
        } finally { controller.destroy(); }
    }

    @Test public void listenerRetainsMoreThanThirtyAndCoalescesReposts() throws Exception {
        var controller = Robolectric.buildService(KintoNotificationListener.class).create();
        var listener = controller.get();
        var cache = KintoNotificationListener.Companion;
        try {
            var n = new Notification.Builder(listener,"test").setCategory(Notification.CATEGORY_MESSAGE)
                .setContentTitle("Test sender").setContentText("Test body").build();
            for (int i=1; i<=41; i++) {
                listener.onNotificationPosted(new StatusBarNotification("android","android",i,null,1000,0,0,n,
                    android.os.Process.myUserHandle(),i));
            }
            var before = new JSONArray(cache.recentAsJson());
            assertEquals(41, before.length());
            var repost = new StatusBarNotification("android","android",1,null,1000,0,0,n,android.os.Process.myUserHandle(),42L);
            listener.onNotificationPosted(repost);
            var after = new JSONArray(cache.recentAsJson());
            assertEquals(41, after.length());
            var row = after.getJSONObject(0);
            assertEquals(1L,row.getLong("firstSeen"));
            assertEquals(42L,row.getLong("postedAt"));
            assertTrue(row.getString("senderKey").matches("[a-f0-9]{64}"));
            assertFalse(row.getBoolean("canOpen"));
            assertNotEquals(before.getJSONObject(40).getLong("revision"),row.getLong("revision"));
            listener.onNotificationRemoved(repost);
            assertEquals(40,new JSONArray(cache.recentAsJson()).length());
        } finally { controller.destroy(); }
    }
}
