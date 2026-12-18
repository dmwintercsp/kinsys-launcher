package com.kintolauncher;
import android.app.*;
import android.content.Intent;
import android.service.notification.StatusBarNotification;
import org.json.*;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
public class AlertActionsTest {
    @Test public void onlyAdmittedActivityLabelsAreExposed() throws Exception {
        var c = Robolectric.buildService(KintoNotificationListener.class).create();
        try {
            var service=c.get();
            var target=PendingIntent.getActivity(service,71,new Intent("test.TRACK"),PendingIntent.FLAG_IMMUTABLE);
            var n=new Notification.Builder(service,"test").setContentTitle("Test")
                .addAction(new Notification.Action.Builder(null,"Delete",target).build())
                .addAction(new Notification.Action.Builder(null,"Track package",target).build()).build();
            var cap=new AlertCapabilities(target.getCreatorPackage(),n);
            var entry=new JSONObject();
            cap.describe(entry);
            assertEquals(1,entry.getJSONArray("links").length());
            assertNull(cap.link(0));
            assertEquals(target,cap.link(1));
            assertFalse(cap.sendReply(service,"anything"));
            assertNull(new AlertCapabilities("other",n).link(1));
            assertFalse(AlertCapabilities.navigational("Open and send"));
        } finally { c.destroy(); }
    }

    @Test public void shadeFilteringRequiresExplicitConsentFreshnessAndExclusions() throws Exception {
        var shield=NativeShield.INSTANCE;
        var n=new JSONObject().put("packageName","source").put("postedAt",123L).put("clearable",true)
            .put("text","Free trial tomorrow").put("category","email");
        var prefs=new JSONObject();
        assertNull(shield.reason(n,prefs,127));
        prefs.put("dismissPromosSince",100);
        assertNull(shield.reason(n,prefs,127));
        prefs.put("shadeOffers",true);
        assertEquals("Promotion",shield.reason(n,prefs,127));
        assertNull(shield.reason(n,prefs,70000));
        assertNull(shield.reason(n.put("category","msg"),prefs,127));
        assertNull(shield.reason(n.put("category","email").put("text","Your security code · 20% off · unsubscribe"),prefs,127));
        n.put("text","20% off · unsubscribe").put("senderKey","sender");
        assertEquals("Promotion",shield.reason(n,prefs,127));
        assertNull(shield.reason(n,prefs.put("shieldSenders",new JSONArray().put(new JSONObject().put("packageName","source").put("senderKey","sender"))),127));
        assertNull(shield.reason(n,prefs.put("shieldSenders",new JSONArray()).put("shieldAllowed",new JSONArray().put("source")),127));
        assertNull(shield.reason(n,prefs.put("shieldAllowed",new JSONArray()).put("brief",false),127));
    }

    @Test public void previewCannotUseArcUpdateOrViceVersa() throws Exception {
        var id="com.kintolauncher.kinsys.preview";
        var json=new JSONObject().put("package",id).put("versionName","1.12.0")
            .put("versionCode",24).put("size",128).put("sha256","a".repeat(64))
            .put("parts",1).put("notes","Test");
        assertThrows(IllegalArgumentException.class,()->new ArcRelease(json));
        assertTrue(new ArcRelease(json,id).accepts(id,"1.12.0",24,23));
        json.put("package","com.kintolauncher.kinsys.arc");
        assertThrows(IllegalArgumentException.class,()->new ArcRelease(json,id));
    }
}
