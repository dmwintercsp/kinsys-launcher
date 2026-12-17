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
}
