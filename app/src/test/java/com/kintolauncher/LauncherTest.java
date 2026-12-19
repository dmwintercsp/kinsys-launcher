package com.kintolauncher;

import android.content.Intent;
import android.media.AudioManager;
import android.provider.Settings;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import org.json.JSONArray;
import org.json.JSONObject;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowSettings;
import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35, shadows = LauncherTest.WriteAccess.class)
public class LauncherTest {
    @org.robolectric.annotation.Implements(Settings.System.class)
    public static class WriteAccess extends ShadowSettings.ShadowSystem {
        static boolean allowed;
        @org.robolectric.annotation.Implementation
        public static boolean canWrite(android.content.Context context) { return allowed; }
    }

    private static android.webkit.WebResourceRequest request(String url, boolean main) {
        return new android.webkit.WebResourceRequest() {
            public android.net.Uri getUrl() { return android.net.Uri.parse(url); }
            public boolean isForMainFrame() { return main; }
            public boolean isRedirect() { return false; }
            public boolean hasGesture() { return false; }
            public String getMethod() { return "GET"; }
            public java.util.Map<String,String> getRequestHeaders() { return java.util.Collections.emptyMap(); }
        };
    }

    @Test public void servesOnlyTheLocalLauncherDocument() throws Exception {
        var context = org.robolectric.RuntimeEnvironment.getApplication();
        var client = new LauncherPage(context);
        var web = new WebView(context);
        String base = "https://appassets.androidplatform.net/assets/www/";
        var doc = client.shouldInterceptRequest(web, request(base + "index.html?surface=arc", true));
        assertNotNull(doc);
        assertTrue(doc.getResponseHeaders().get("Content-Security-Policy").contains("frame-src 'none'"));
        String html = new String(doc.getData().readAllBytes(), java.nio.charset.StandardCharsets.UTF_8);
        assertTrue(html.contains("data-native"));
        var script = java.util.regex.Pattern.compile("src=\"[.]/(assets/[^\"]+[.]js)\"").matcher(html);
        assertTrue(script.find());
        var js = client.shouldInterceptRequest(web, request(base + script.group(1), false));
        assertEquals("text/javascript", js.getMimeType());
        assertTrue(js.getData().read() >= 0);
        assertTrue(client.shouldOverrideUrlLoading(web, request("https://example.org/", true)));
        assertEquals(403, client.shouldInterceptRequest(web, request("https://example.org/", true)).getStatusCode());
        assertEquals(403, client.shouldInterceptRequest(web, request(base + "../secret", false)).getStatusCode());
        web.destroy();
    }

    @Test public void resumeReusesHomeWithoutRequestingAnAppScan() {
        var home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        try (var controller = Robolectric.buildActivity(MainActivity.class, home).setup()) {
            ViewGroup content = controller.get().findViewById(android.R.id.content);
            WebView web = (WebView) content.getChildAt(0);
            controller.pause().resume();
            assertSame(web, content.getChildAt(0));
            assertTrue(shadowOf(web).getLastEvaluatedJavascript().contains("kinsys-resume"));
            web.getWebViewClient().onPageFinished(web, shadowOf(web).getLastLoadedUrl());
            controller.newIntent(new Intent(MainActivity.OPEN_SETTINGS));
            assertTrue(shadowOf(web).getLastEvaluatedJavascript().contains("kinsys-settings"));
        }
    }

    @Test public void wallpaperReachesBothBarsWhileControlsRespectTheKeyboard() {
        var home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        try (var controller = Robolectric.buildActivity(MainActivity.class, home).setup()) {
            var activity = controller.get();
            ViewGroup content = activity.findViewById(android.R.id.content);
            WebView web = (WebView) content.getChildAt(0);
            var bridge = (KintoNativeBridge) shadowOf(web).getJavascriptInterface("KintoNative");
            web.getWebViewClient().onPageFinished(web, shadowOf(web).getLastLoadedUrl());
            var bars = new android.view.WindowInsets.Builder()
                .setInsets(android.view.WindowInsets.Type.systemBars(), android.graphics.Insets.of(8,66,4,24))
                .setVisible(android.view.WindowInsets.Type.systemBars(),true);
            web.dispatchApplyWindowInsets(bars.build());
            assertEquals("[66,4,24,8]",bridge.getHomeInsets());
            assertTrue(shadowOf(web).getLastEvaluatedJavascript().contains("kinsys-insets"));
            assertEquals(0,content.getPaddingTop());
            assertEquals(0,content.getPaddingBottom());
            assertFalse(activity.getWindow().isStatusBarContrastEnforced());
            assertFalse(activity.getWindow().isNavigationBarContrastEnforced());
            web.dispatchApplyWindowInsets(bars.setInsets(android.view.WindowInsets.Type.ime(),
                android.graphics.Insets.of(0,0,0,520)).setVisible(android.view.WindowInsets.Type.ime(),true).build());
            assertEquals("[66,4,520,8]",bridge.getHomeInsets());
            assertEquals(0,web.getPaddingBottom());
        }
    }

    @Test public void brightnessUsesSystemMinimumWithoutTurningScreenOff() throws Exception {
        var app = org.robolectric.RuntimeEnvironment.getApplication();
        var bridge = new KintoNativeBridge(app, js -> kotlin.Unit.INSTANCE);
        WriteAccess.allowed = true;
        try {
            for (double level : new double[]{1.0, 0.5, 0.08, 0.03, 0.0, -0.1}) {
                assertTrue(bridge.setBrightness(level));
                int expected = Math.max(1, (int) Math.round(255 * level));
                assertEquals(expected, Settings.System.getInt(app.getContentResolver(),
                    Settings.System.SCREEN_BRIGHTNESS));
                double readback = new JSONObject(bridge.getSystemState()).getDouble("brightness");
                assertEquals(expected == 1 ? 0.0 : expected / 255.0, readback, 0.00001);
            }
        } finally {
            WriteAccess.allowed = false;
        }
    }

    @Test public void homeHostsLocalWebAppAndDeviceBridge() throws Exception {
        Intent home = new Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME);
        try (var controller = Robolectric.buildActivity(MainActivity.class, home).setup()) {
            var activity = controller.get();
            assertTrue((activity.getWindow().getAttributes().flags &
                WindowManager.LayoutParams.FLAG_SHOW_WALLPAPER) != 0);
            ViewGroup content = activity.findViewById(android.R.id.content);
            WebView web = (WebView) content.getChildAt(0);
            assertEquals(0, shadowOf(web).getBackgroundColor());
            assertEquals("https://appassets.androidplatform.net/assets/www/index.html",
                shadowOf(web).getLastLoadedUrl());
            assertFalse(web.getSettings().getAllowFileAccess());
            assertFalse(web.getSettings().getAllowContentAccess());
            var bridge = (KintoNativeBridge) shadowOf(web).getJavascriptInterface("KintoNative");
            assertNotNull(bridge);
            for (String name : new String[]{"getInstalledApps","launchApp","setBrightness","setVolume","getMediaState"}) {
                assertTrue(name, java.util.Arrays.stream(bridge.getClass().getMethods()).anyMatch(
                    m -> m.getName().equals(name) && m.isAnnotationPresent(JavascriptInterface.class)));
            }
            var apps = new JSONArray(bridge.getInstalledApps());
            for (int i=0; i<apps.length(); i++) {
                assertNotEquals(activity.getPackageName(), apps.getJSONObject(i).getString("packageName"));
            }
            assertFalse(bridge.launchApp("invalid.missing.package"));
            assertFalse(new JSONObject(bridge.getMediaState()).getBoolean("available"));
            WriteAccess.allowed = false;
            assertFalse(bridge.setBrightness(0.5));
            WriteAccess.allowed = true;
            assertTrue(bridge.setBrightness(0.5));
            assertEquals(128, Settings.System.getInt(activity.getContentResolver(), Settings.System.SCREEN_BRIGHTNESS));
            assertFalse(bridge.setBrightness(Double.NaN));
            AudioManager audio = activity.getSystemService(AudioManager.class);
            assertTrue(bridge.setVolume(1.0));
            assertEquals(audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC),
                audio.getStreamVolume(AudioManager.STREAM_MUSIC));
        }
    }
}
