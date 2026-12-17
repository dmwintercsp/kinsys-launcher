package com.kintolauncher;

import android.app.Application;
import android.app.KeyguardManager;
import android.app.admin.DevicePolicyManager;
import android.content.ComponentName;
import android.content.Intent;
import android.os.Looper;
import org.junit.Test;
import org.junit.runner.RunWith;
import org.robolectric.Robolectric;
import org.robolectric.RobolectricTestRunner;
import org.robolectric.RuntimeEnvironment;
import org.robolectric.annotation.Config;
import static org.junit.Assert.*;
import static org.robolectric.Shadows.shadowOf;

@RunWith(RobolectricTestRunner.class)
@Config(sdk = 35)
public class LockTest {
    @Test public void oldAdminCannotTriggerCredentialOnlyLock() {
        Application app = RuntimeEnvironment.getApplication();
        var bridge = new KintoNativeBridge(app, js -> kotlin.Unit.INSTANCE);
        var admin = new ComponentName(app, KintoDeviceAdminReceiver.class);
        shadowOf(app.getSystemService(DevicePolicyManager.class)).setActiveAdmin(admin);
        assertFalse(bridge.lockScreen());
        shadowOf(Looper.getMainLooper()).idle();
        assertEquals(android.provider.Settings.ACTION_ACCESSIBILITY_SETTINGS,
            shadowOf(app).getNextStartedActivity().getAction());
        assertFalse(app.getSystemService(KeyguardManager.class).isDeviceLocked());
    }

    @Test public void connectionDoesNotLockAndOnlyExplicitLockDispatches() throws Exception {
        Application app = RuntimeEnvironment.getApplication();
        var bridge = new KintoNativeBridge(app, js -> kotlin.Unit.INSTANCE);
        var controller = Robolectric.buildService(ArcLockService.class).create();
        var service = controller.get();
        try {
            assertFalse(new org.json.JSONObject(bridge.getGrantStatus()).getBoolean("arcLock"));
            service.onServiceConnected();
            assertTrue(new org.json.JSONObject(bridge.getGrantStatus()).getBoolean("arcLock"));
            assertTrue(shadowOf(service).getGlobalActionsPerformed().isEmpty());
            assertTrue(bridge.lockScreen());
            assertEquals(java.util.List.of(ArcLockService.GLOBAL_ACTION_LOCK_SCREEN),
                shadowOf(service).getGlobalActionsPerformed());
            service.onUnbind(new Intent());
            assertFalse(new org.json.JSONObject(bridge.getGrantStatus()).getBoolean("arcLock"));
        } finally {
            controller.destroy();
        }
    }
}
