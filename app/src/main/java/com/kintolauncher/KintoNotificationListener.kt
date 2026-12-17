package com.kintolauncher

import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import org.json.JSONArray
import org.json.JSONObject

/**
 * Notification listener with two jobs:
 *  1. Its declaration is what lets MediaSessionManager hand the bridge
 *     the device's active media sessions.
 *  2. It keeps a small ring of recent notifications (sender, title, text)
 *     that the bridge serves to the web layer, where the on-device AI
 *     classifies them into the Aura brief / shield digest.
 * Nothing leaves the phone. Inert until the user grants notification
 * access to Kinto in Android settings.
 */
class KintoNotificationListener : NotificationListenerService() {

    override fun onListenerConnected() {
        super.onListenerConnected()
        clearSnapshot()
        val active = runCatching { activeNotifications }.getOrNull() ?: return
        active.sortedBy { it.postTime }.takeLast(60).forEach { onNotificationPosted(it) }
        connected = true
        changed()
    }

    override fun onListenerDisconnected() {
        clearSnapshot()
        super.onListenerDisconnected()
    }

    override fun onDestroy() {
        clearSnapshot()
        super.onDestroy()
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        val notification = sbn?.notification ?: return
        if (sbn.packageName == packageName) return
        changed()
        forget(sbn.key)
        if (notification.flags and Notification.FLAG_ONGOING_EVENT != 0) return
        if (notification.flags and Notification.FLAG_GROUP_SUMMARY != 0) return

        val extras = notification.extras
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val text = (
            extras.getCharSequence(Notification.EXTRA_BIG_TEXT)
                ?: extras.getCharSequence(Notification.EXTRA_TEXT)
            )?.toString()?.trim().orEmpty()
        if (title.isEmpty() && text.isEmpty()) return

        val appLabel = try {
            val pm = applicationContext.packageManager
            pm.getApplicationLabel(pm.getApplicationInfo(sbn.packageName, 0)).toString()
        } catch (e: Exception) {
            sbn.packageName
        }

        // Retain the notification's own intent so a brief tap can reopen
        // the EXACT conversation/event it came from (Michael, 2026-12-07).
        val contentIntent = notification.contentIntent
        synchronized(intents) {
            if (contentIntent != null) {
                intents[sbn.key] = contentIntent
            } else {
                intents.remove(sbn.key)
            }
            while (intents.size > 30) {
                val eldest = intents.keys.firstOrNull()
                if (eldest != null) intents.remove(eldest) else break
            }
        }

        val entry = JSONObject()
        entry.put("id", sbn.key)
        entry.put("revision", ++revision)
        entry.put("packageName", sbn.packageName)
        entry.put("appLabel", appLabel)
        entry.put("title", title)
        entry.put("text", text.take(1500))
        entry.put("postedAt", sbn.postTime)
        synchronized(recent) {
            recent.removeAll { it.optString("id") == sbn.key }
            recent.addFirst(entry)
            while (recent.size > 30) recent.removeLast()
        }
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {
        val key = sbn?.key ?: return
        forget(key)
        changed()
    }

    companion object {
        @Volatile var connected = false
            private set

        private fun forget(key: String) {
            synchronized(intents) { intents.remove(key) }
            synchronized(recent) { recent.removeAll { it.optString("id") == key } }
        }

        private fun clearSnapshot() {
            connected = false
            changed()
            synchronized(intents) { intents.clear() }
            synchronized(recent) { recent.clear() }
        }

        // A pulse carries no content. Coalesce bursts and let each live surface
        // fetch the same revision-checked snapshot through the existing bridge.
        private val observers = java.util.WeakHashMap<KintoNativeBridge, Boolean>()
        private val handler by lazy { android.os.Handler(android.os.Looper.getMainLooper()) }
        private val pulse = Runnable {
            synchronized(observers) { observers.keys.toList() }.forEach { it.notificationsChanged() }
        }
        fun observe(bridge: KintoNativeBridge) {
            synchronized(observers) { observers[bridge] = true }
        }
        private fun changed() {
            if (!handler.hasCallbacks(pulse)) handler.postDelayed(pulse, 120)
        }

        fun current(id: String, rev: Long): Boolean = synchronized(recent) {
            connected && recent.any { it.optString("id") == id && it.optLong("revision") == rev && !it.optBoolean("hidden") }
        }

        private var revision = 0L

        // Only a still-active revision may receive a model result. Never persist messages.
        fun updateBrief(id: String, rev: Long, value: String) {
            synchronized(recent) {
                val entry = recent.firstOrNull { it.optString("id") == id && it.optLong("revision") == rev } ?: return
                if (value == "hide") entry.put("hidden", true)
                else if (value.length < 12000) runCatching { entry.put("analysis", JSONObject(value)) }
                changed()
            }
        }

        private val recent = ArrayDeque<JSONObject>()
        private val intents = LinkedHashMap<String, PendingIntent>()

        fun recentAsJson(): String {
            val array = JSONArray()
            synchronized(recent) {
                for (entry in recent) array.put(entry)
            }
            return array.toString()
        }

        /**
         * Fires the retained intent for a captured notification, opening
         * the exact conversation/event. False when the intent is gone
         * (notification dismissed, app updated, device rebooted).
         */
        fun openIntent(id: String, context: Context): Boolean {
            val intent = synchronized(intents) { intents[id] } ?: return false
            return try {
                intent.send()
                true
            } catch (e: PendingIntent.CanceledException) {
                synchronized(intents) { intents.remove(id) }
                false
            } catch (e: Exception) {
                false
            }
        }
    }
}
