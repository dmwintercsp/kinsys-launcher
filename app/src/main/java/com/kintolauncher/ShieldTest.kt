package com.kintolauncher

import android.app.Activity
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONObject
import java.util.UUID

/** One user-initiated, silent Android notification. State lives only in this process.
 * All transitions run on the main thread. The bridge reads an immutable snapshot. */
object ShieldTest {
    const val PERMISSION = 7314
    private const val CHANNEL = "kinto.shield.test"
    private const val ID = 7314
    private val main by lazy { Handler(Looper.getMainLooper()) }
    private var tag: String? = null
    private var entry: JSONObject? = null
    private var requested = false
    private var waiting = false
    @Volatile var status = "{}"
        private set

    private fun report(stage: String, message: String) {
        status = JSONObject().put("stage",stage).put("message",message)
            .put("entry",entry).put("requested",requested).toString()
    }

    fun start(activity: Activity) {
        if (tag != null || waiting) return
        entry = null
        requested = false
        val prefs = runCatching { JSONObject(RoutineMemory.read(activity)) }.getOrNull()
        when {
            prefs == null || !prefs.optBoolean("brief",true) ->
                report("blocked","Turn on Notification brief to test Shield.")
            prefs.optLong("dismissPromosSince") <= 0 ->
                report("blocked","Turn on Dismiss clear promotions in Android to test removal.")
            !KintoNotificationListener.connected ->
                report("blocked","Check Notification access and wait for the listener to connect.")
            Build.VERSION.SDK_INT >= 33 && activity.checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED -> {
                waiting = true
                report("permission","Allow Kinto to post the silent test notification.")
                runCatching { activity.requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS),PERMISSION) }
                    .onFailure { permissionResult(activity,false) }
            }
            else -> post(activity.applicationContext)
        }
    }

    fun permissionResult(activity: Activity, granted: Boolean) {
        if (!waiting) return
        waiting = false
        if (granted) start(activity)
        else report("blocked","Allow notifications for Kinto in Android app settings, then run the test again.")
    }

    private fun post(context: Context) {
        val manager = context.getSystemService(NotificationManager::class.java)
        val token = "shield-test-"+UUID.randomUUID()
        runCatching {
            manager.createNotificationChannel(NotificationChannel(CHANNEL,"Shield tests",NotificationManager.IMPORTANCE_LOW).apply {
                setSound(null,null)
                enableVibration(false)
                setShowBadge(false)
            })
            if (!manager.areNotificationsEnabled() || manager.getNotificationChannel(CHANNEL)?.importance == NotificationManager.IMPORTANCE_NONE) {
                report("blocked","Enable Kinto notifications and the Shield tests channel in Android settings.")
                return
            }
            val notice = Notification.Builder(context,CHANNEL)
                .setSmallIcon(R.drawable.ic_launcher_foreground)
                .setContentTitle("Kinto · Shield test")
                .setContentText("Testing promotion detection · 20% off · Unsubscribe")
                .setOnlyAlertOnce(true).setTimeoutAfter(12000L).build()
            tag = token
            report("posted","Waiting for Android’s notification listener…")
            manager.notify(token,ID,notice)
            main.postDelayed({
                if (tag == token) finish(context,if (requested) "Android did not confirm removal in time."
                    else "The listener did not receive the test in time. Check notification access.")
            },8000L)
        }.onFailure { finish(context,"Android could not post the test notification.") }
    }

    fun matches(context: Context, sbn: StatusBarNotification) = tag != null && sbn.tag == tag &&
        sbn.id == ID && sbn.packageName == context.packageName && sbn.uid == android.os.Process.myUid()

    fun receive(context: Context, notice: JSONObject) {
        if (entry != null) return
        entry = notice
        val prefs = runCatching { JSONObject(RoutineMemory.read(context)) }.getOrNull()
        if (prefs == null || NativeShield.reason(notice,prefs,System.currentTimeMillis()) == null) {
            finish(context,"Android received the test but current Shield rules did not select it for removal.")
            return
        }
        requested = true
        report("requested","Promotion detected. Waiting for Android to confirm removal…")
        if (!KintoNotificationListener.cancelLive(notice)) finish(context,"Couldn’t request removal of the live test notification.")
    }

    fun removed(context: Context, sbn: StatusBarNotification, reason: Int) {
        if (!matches(context,sbn)) return
        if (requested && entry?.optString("id")==sbn.key && entry?.optLong("postedAt")==sbn.postTime &&
            reason == NotificationListenerService.REASON_LISTENER_CANCEL) {
            tag = null
            report("confirmed","Android confirmed removal.")
        } else finish(context,"Removed outside Shield. Run again without swiping the test away.")
    }

    private fun finish(context: Context, message: String) {
        val old = tag
        tag = null
        report("failed",message)
        if (old != null) runCatching { context.getSystemService(NotificationManager::class.java).cancel(old,ID) }
    }
}
