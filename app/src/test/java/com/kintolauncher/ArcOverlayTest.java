package com.kintolauncher;

import android.content.Context;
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
            arc.handlePrefs(service).edit().putBoolean("edgePanel", true).commit();
            arc.setLauncherForeground(false);
            assertEquals(2, windows.getViews().size());
            touch(tab, MotionEvent.ACTION_DOWN, 40);
            touch(tab, MotionEvent.ACTION_UP, 39);
            assertEquals(3, windows.getViews().size());
            assertTrue(shadowOf((WebView) windows.getViews().get(2)).getLastLoadedUrl().endsWith("surface=arc"));
            arc.setLauncherForeground(true);
            assertTrue(windows.getViews().isEmpty());
        } finally {
            controller.destroy();
            arc.setLauncherForeground(false);
            ShadowSettings.setCanDrawOverlays(false);
        }
    }
}
