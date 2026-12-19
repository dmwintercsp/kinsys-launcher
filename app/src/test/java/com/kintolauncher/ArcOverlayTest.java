package com.kintolauncher;

import android.content.Context;
import android.app.usage.UsageEvents;
import android.app.usage.UsageStatsManager;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.webkit.WebView;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.annotation.Config;
import org.robolectric.shadows.ShadowSettings;
import org.robolectric.shadows.ShadowWindowManagerImpl;
import org.robolectric.shadow.api.Shadow;
import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
public class ArcOverlayTest {
    @Test public void siblingInstallIsDistinctFromOurOverlayGrant() throws Exception {
        var app = org.robolectric.RuntimeEnvironment.getApplication();
        String sibling = app.getPackageName().endsWith(".arc")
            ? "com.kintolauncher.kinsys.preview" : "com.kintolauncher.kinsys.arc";
        var info = new PackageInfo();
        info.packageName = sibling;
        info.applicationInfo = new ApplicationInfo();
        info.applicationInfo.packageName = sibling;
        info.applicationInfo.nonLocalizedLabel = "Second installation";
        shadowOf(app.getPackageManager()).installPackage(info);
        var bridge = new KintoNativeBridge(app, js -> kotlin.Unit.INSTANCE);
        ShadowSettings.setCanDrawOverlays(false);
        var setup = new org.json.JSONObject(bridge.getArcSetup());
        assertTrue(setup.getJSONArray("others").toString().contains("Second installation"));
        assertFalse(setup.getBoolean("overlay"));
        assertEquals(bridge.isDefaultHome(), setup.getBoolean("isHome"));
        try {
            ShadowSettings.setCanDrawOverlays(true);
            assertTrue(new org.json.JSONObject(bridge.getArcSetup()).getBoolean("overlay"));
        } finally { ShadowSettings.setCanDrawOverlays(false); }
    }

    @Test public void noOverlayWithoutGrant() {
        ShadowSettings.setCanDrawOverlays(false);
        var controller = Robolectric.buildService(KintoArcOverlayService.class).create();
        assertTrue(shadowOf(controller.get()).isStoppedBySelf());
        assertNull(shadowOf(controller.get()).getLastForegroundNotification());
        controller.destroy();
    }

    private static void touch(View handle, int action, float x) {
        MotionEvent event = MotionEvent.obtain(0, 10, action, x, 40, 0);
        try { handle.dispatchTouchEvent(event); } finally { event.recycle(); }
    }

    @Test public void handleFollowsHomeAndCannotOpenAfterColdRelease() {
        ShadowSettings.setCanDrawOverlays(true);
        var arc = KintoArcOverlayService.Companion;
        arc.handlePrefs(org.robolectric.RuntimeEnvironment.getApplication()).edit().putBoolean("edgePanel", false).commit();
        arc.setLauncherForeground(true);
        var controller = Robolectric.buildService(KintoArcOverlayService.class).create();
        var service = controller.get();
        ShadowWindowManagerImpl windows = Shadow.extract(service.getSystemService(Context.WINDOW_SERVICE));
        try {
            assertTrue(shadowOf(service).isLastForegroundNotificationAttached());
            assertTrue(windows.getViews().isEmpty());
            arc.setLauncherForeground(false);
            assertEquals(1, windows.getViews().size());
            WebView tab = (WebView) windows.getViews().get(0);
            assertTrue(shadowOf(tab).getLastLoadedUrl().endsWith("surface=handle&edge=right"));
            assertEquals(WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                ((WindowManager.LayoutParams) tab.getLayoutParams()).type);
            assertEquals(0, shadowOf(tab).getBackgroundColor());
            touch(tab, MotionEvent.ACTION_DOWN, 40);
            touch(tab, MotionEvent.ACTION_CANCEL, 39);
            assertEquals(1, windows.getViews().size());
            touch(tab, MotionEvent.ACTION_DOWN, 40);
            touch(tab, MotionEvent.ACTION_MOVE, -150);
            assertEquals(2, windows.getViews().size());
            WebView fan = (WebView) windows.getViews().get(1);
            assertNotEquals(0, ((WindowManager.LayoutParams)fan.getLayoutParams()).flags &
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE);
            touch(tab, MotionEvent.ACTION_UP, -150);
            fan.getWebViewClient().onPageFinished(fan, shadowOf(fan).getLastLoadedUrl());
            assertEquals(1, windows.getViews().size());
            assertEquals(1f, tab.getAlpha(), 0f);
            arc.setLauncherForeground(true);
            assertTrue(windows.getViews().isEmpty());
            arc.handlePrefs(service).edit().putString("side", "both").commit();
            arc.setLauncherForeground(false);
            assertEquals(2, windows.getViews().size());
            // Reusing the detached fan must refresh slices even when the tab
            // position and other Android window settings did not change.
            assertTrue(shadowOf(fan).getLastEvaluatedJavascript().contains("kinsys-arc-sync"));
            arc.handlePrefs(service).edit().putBoolean("edgePanel", true).commit();
            arc.setLauncherForeground(false);
            assertEquals(2, windows.getViews().size());
            touch(tab, MotionEvent.ACTION_DOWN, 40);
            touch(tab, MotionEvent.ACTION_UP, 39);
            assertEquals(2, windows.getViews().size()); // Arc taps never open a panel
            arc.handlePrefs(service).edit().putBoolean("panelEnabled", true).putBoolean("arcEnabled", false).commit();
            arc.setLauncherForeground(false);
            assertEquals(1, windows.getViews().size());
            WebView panel = (WebView) windows.getViews().get(0);
            assertTrue(shadowOf(panel).getLastLoadedUrl().endsWith("edge=panel-left"));
            touch(panel, MotionEvent.ACTION_DOWN, 10);
            touch(panel, MotionEvent.ACTION_UP, 10);
            assertEquals(2, windows.getViews().size());
            arc.setLauncherForeground(true);
            assertTrue(windows.getViews().isEmpty());
        } finally {
            controller.destroy();
            arc.setLauncherForeground(false);
            ShadowSettings.setCanDrawOverlays(false);
        }
    }

    @Test public void latestResumedGameWinsOverSystemAndBackgroundEvents() {
        var app = org.robolectric.RuntimeEnvironment.getApplication();
        var stats = app.getSystemService(UsageStatsManager.class);
        var events = shadowOf(stats);
        events.addEvent("ordinary.pkg", 1000L, UsageEvents.Event.ACTIVITY_RESUMED);
        events.addEvent("game.pkg", 2000L, UsageEvents.Event.ACTIVITY_RESUMED);
        events.addEvent("ordinary.pkg", 2200L, UsageEvents.Event.ACTIVITY_PAUSED);
        events.addEvent("com.android.systemui", 2300L, UsageEvents.Event.ACTIVITY_RESUMED);
        var latest = OverlayPause.Companion.latestApp(stats.queryEvents(0, 2500L));
        assertEquals("game.pkg", latest.getFirst());
        assertEquals(Long.valueOf(2000L), latest.getSecond());
        assertNull(OverlayPause.Companion.latestApp(stats.queryEvents(2100L, 2500L)));
        var pkg = new PackageInfo();
        pkg.packageName = "game.pkg";
        pkg.applicationInfo = new ApplicationInfo();
        pkg.applicationInfo.packageName = pkg.packageName;
        pkg.applicationInfo.category = ApplicationInfo.CATEGORY_GAME;
        shadowOf(app.getPackageManager()).installPackage(pkg);
        var pause = new OverlayPause(app, () -> kotlin.Unit.INSTANCE);
        try {
            pause.launched(latest.getFirst(), latest.getSecond());
            assertTrue(pause.paused());
            pause.home();
            assertFalse(pause.paused());
        } finally { pause.close(); }
    }

    @Test public void gameAndExcludedLaunchDetachTheActualTouchWindowUntilAppChange() {
        ShadowSettings.setCanDrawOverlays(true);
        var arc = KintoArcOverlayService.Companion;
        arc.setLauncherForeground(true);
        var controller = Robolectric.buildService(KintoArcOverlayService.class).create();
        var service = controller.get();
        ShadowWindowManagerImpl windows = Shadow.extract(service.getSystemService(Context.WINDOW_SERVICE));
        try {
            var bridge = new KintoNativeBridge(service, js -> kotlin.Unit.INSTANCE);
            bridge.setArcHandleConfig("{\"gamePackages\":[\"game.pkg\"],\"excludedPackages\":[\"manual.pkg\"]}");
            arc.launched("game.pkg", 1);
            arc.setLauncherForeground(false);
            assertTrue(windows.getViews().isEmpty());
            arc.launched("ordinary.pkg", 2);
            assertEquals(1, windows.getViews().size());
            arc.launched("manual.pkg", 3);
            assertTrue(windows.getViews().isEmpty());
            bridge.setArcHandleConfig("{\"hideGames\":false,\"gamePackages\":[\"game.pkg\"]}");
            arc.launched("game.pkg", 4);
            assertEquals(1, windows.getViews().size());
            arc.setLauncherForeground(true);
            assertTrue(windows.getViews().isEmpty());
        } finally {
            controller.destroy();
            arc.setLauncherForeground(false);
            ShadowSettings.setCanDrawOverlays(false);
        }
    }
}
