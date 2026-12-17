package com.kintolauncher;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
public class UpdatesTest {
    private static final String PKG = "com.kintolauncher.kinsys.arc";
    private JSONObject manifest() throws Exception {
        return new JSONObject().put("package", PKG).put("versionName", "1.8.0")
            .put("versionCode", 20).put("size", 128).put("sha256", "a".repeat(64))
            .put("parts", 1).put("notes", "Update");
    }

    @Test public void onlyNewerExactPackageAndVersion() throws Exception {
        var r = new ArcRelease(manifest());
        assertTrue(r.accepts(PKG, "1.8.0", 20, 19));
        assertFalse(r.accepts(PKG, "1.8.0", 20, 20));
        assertFalse(r.accepts(PKG, "1.8.0", 20, 21));
        assertFalse(r.accepts("com.kintolauncher", "1.8.0", 20, 19));
        assertFalse(r.accepts(PKG, "1.8.1", 20, 19));
        assertFalse(r.accepts(PKG, "1.8.0", 21, 19));
    }

    @Test public void invalidOrUnboundedMetadataRejected() throws Exception {
        for (Object[] pair : new Object[][] {
            {"package", "other"}, {"versionName", "../1.2"}, {"versionName", "https://example.org"},
            {"size", 0}, {"size", 100663297}, {"versionCode", -1}, {"parts", 129},
            {"parts", 0}, {"sha256", "short"}, {"notes", "a".repeat(1801)}
        }) {
            assertThrows(IllegalArgumentException.class, () ->
                new ArcRelease(manifest().put((String)pair[0], pair[1])));
        }
    }

    @Test public void onlyFixedPaths() throws Exception {
        var m = manifest().put("url","https://example.org/other.apk");
        assertEquals("builds/1.8.0/KinSys-Arc-1.8.0.apk", new ArcRelease(m).path(1));
        var r = new ArcRelease(m.put("parts",2));
        assertEquals("builds/1.8.0/KinSys-Arc-1.8.0.apk.002", r.path(2));
        assertThrows(IllegalArgumentException.class, () -> r.path(3));
    }

    @Test public void streamLimitEnforcedBeforeWrite() {
        var sink = new ByteArrayOutputStream();
        assertThrows(IllegalArgumentException.class, () -> KintoUpdatesKt.copyBounded(
            new ByteArrayInputStream(new byte[11]), sink, 10L, bytes -> kotlin.Unit.INSTANCE));
        assertEquals(0, sink.size());
    }

    @Test public void serviceBridgeCannotRequestUpdates() {
        var app = org.robolectric.RuntimeEnvironment.getApplication();
        var bridge = new KintoNativeBridge(app, js -> kotlin.Unit.INSTANCE);
        assertEquals("{}", bridge.getUpdateState());
        bridge.updateAction("autoOff");
        assertFalse(app.getSharedPreferences("arc-updates", 0).contains("auto"));
    }
}
