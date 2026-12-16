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
    @Test public void activationUsesResultHostWithoutNewTaskAndCancellationDoesNotLock() {
        Application app = RuntimeEnvironment.getApplication();
        var bridge = new KintoNativeBridge(app, js -> kotlin.Unit.INSTANCE);
        bridge.openGrant("admin");
        shadowOf(Looper.getMainLooper()).idle();
        Intent host = shadowOf(app).getNextStartedActivity();
        assertEquals(new ComponentName(app, KintoRequestActivity.class), host.getComponent());
        assertFalse(bridge.lockScreen());
        shadowOf(Looper.getMainLooper()).idle();
        assertEquals(host.getComponent(), shadowOf(app).getNextStartedActivity().getComponent());
        try (var controller = Robolectric.buildActivity(KintoRequestActivity.class, host).setup()) {
            var activity = controller.get();
            Intent intent = shadowOf(activity).getNextStartedActivityForResult().intent;
            assertEquals(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN, intent.getAction());
            assertEquals(0, intent.getFlags() & Intent.FLAG_ACTIVITY_NEW_TASK);
            assertEquals(new ComponentName(app, KintoDeviceAdminReceiver.class),
                intent.getParcelableExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, ComponentName.class));
            activity.onActivityResult(1, android.app.Activity.RESULT_CANCELED, null);
            assertFalse(app.getSystemService(KeyguardManager.class).isDeviceLocked());
        }
    }

    @Test public void activeReceiverReallyLocksThroughBridge() {
        Application app = RuntimeEnvironment.getApplication();
        var bridge = new KintoNativeBridge(app, js -> kotlin.Unit.INSTANCE);
        var admin = new ComponentName(app, KintoDeviceAdminReceiver.class);
        var policy = app.getSystemService(DevicePolicyManager.class);
        shadowOf(policy).setActiveAdmin(admin);
        assertTrue(bridge.lockScreen());
        assertTrue(app.getSystemService(KeyguardManager.class).isDeviceLocked());
    }
}
