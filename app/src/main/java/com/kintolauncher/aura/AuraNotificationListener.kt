package com.kintolauncher.aura

import android.app.Notification
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification

class AuraNotificationListener : NotificationListenerService() {

    override fun onListenerConnected() {
        super.onListenerConnected()
        AuraContextIndexer.init(applicationContext)
        // Index currently active notifications on connect
        runCatching {
            activeNotifications?.take(12)?.forEach { sbn ->
                forwardNotification(sbn)
            }
        }
    }

    override fun onNotificationPosted(sbn: StatusBarNotification?) {
        super.onNotificationPosted(sbn)
        if (sbn != null) {
            forwardNotification(sbn)
        }
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification?) {
        super.onNotificationRemoved(sbn)
        if (sbn != null) {
            AuraContextIndexer.removeByNotificationKey(sbn.key)
        }
    }

    private fun forwardNotification(sbn: StatusBarNotification) {
        val pkg = sbn.packageName ?: return
        if (pkg == applicationContext.packageName || pkg == "android" || pkg == "com.android.systemui") {
            return
        }
        val notif = sbn.notification ?: return
        // Skip persistent foreground service / ongoing silent notifications
        if ((notif.flags and Notification.FLAG_ONGOING_EVENT) != 0) return
        if ((notif.flags and Notification.FLAG_GROUP_SUMMARY) != 0) return

        val extras = notif.extras ?: return
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString()?.trim().orEmpty()
        val bigText = extras.getCharSequence(Notification.EXTRA_BIG_TEXT)?.toString()?.trim().orEmpty()
        val body = bigText.ifBlank {
            extras.getCharSequence(Notification.EXTRA_TEXT)?.toString()?.trim().orEmpty()
        }
        if (title.isBlank() && body.isBlank()) return

        val source = if (pkg.contains("messaging") || pkg.contains("sms") || pkg.contains("whatsapp")) {
            AuraSignalSource.SMS
        } else if (pkg.contains("calendar")) {
            AuraSignalSource.CALENDAR
        } else {
            AuraSignalSource.NOTIFICATION
        }

        val signal = AuraRawSignal(
            id = "notif-${sbn.key.hashCode()}",
            source = source,
            sender = title.ifBlank { pkg.substringAfterLast('.') },
            title = title,
            text = body.ifBlank { title },
            packageName = pkg,
            notificationKey = sbn.key,
            timestampMs = sbn.postTime.takeIf { it > 0L } ?: System.currentTimeMillis(),
            pendingIntent = notif.contentIntent
        )

        AuraContextIndexer.ingestSignal(signal) { keyToCancel ->
            runCatching { cancelNotification(keyToCancel) }
        }
    }
}
