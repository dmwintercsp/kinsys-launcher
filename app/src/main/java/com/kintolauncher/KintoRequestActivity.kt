package com.kintolauncher

import android.app.Activity
import android.app.admin.DevicePolicyManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.provider.ContactsContract.CommonDataKinds.Phone
import android.provider.Settings
import android.widget.Toast

/** Private result host for requests originating from either WebView. No native UI. */
class KintoRequestActivity : Activity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        KintoArcOverlayService.setRequestVisible(true)
        if (state != null) return
        val contact = intent.action == PICK
        val request = if (contact) Intent(Intent.ACTION_PICK).setType(Phone.CONTENT_TYPE)
            else adminIntent(this)
        try {
            // Android rejects ACTION_ADD_DEVICE_ADMIN launched as a new task.
            startActivityForResult(request, if (contact) 2 else 1)
        } catch (e: RuntimeException) {
            if (contact) message("No phone contact picker is available.")
            else {
                message("Open Device admin apps in Settings and enable ${appName()}.")
                runCatching { startActivity(Intent(Settings.ACTION_SECURITY_SETTINGS)) }
            }
            finish()
        }
    }

    private fun appName() = applicationInfo.loadLabel(packageManager)
    private fun message(text: String) = Toast.makeText(this, text, Toast.LENGTH_LONG).show()

    @Deprecated("Activity result callback")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == 1) {
            if (active(this)) message("Lock phone enabled. Release on Lock screen to lock.")
            else message("Lock is off. In Settings, search Device admin apps and enable ${appName()}.")
        } else if (requestCode == 2 && resultCode == RESULT_OK) {
            val saved = data?.data?.let { EdgePeople.add(this, it) } == true
            message(if (saved) "Added to Edge Panel · People" else "Could not add that phone number.")
        }
        finish()
    }

    override fun onDestroy() {
        if (!isChangingConfigurations) KintoArcOverlayService.setRequestVisible(false)
        super.onDestroy()
    }

    companion object {
        const val PICK = "com.kintolauncher.PICK_PHONE"
        const val ADMIN = "com.kintolauncher.ENABLE_LOCK"
        fun receiver(context: Context) = ComponentName(context, KintoDeviceAdminReceiver::class.java)
        fun active(context: Context) = runCatching {
            context.getSystemService(DevicePolicyManager::class.java).isAdminActive(receiver(context))
        }.getOrDefault(false)

        fun adminIntent(context: Context) = Intent(DevicePolicyManager.ACTION_ADD_DEVICE_ADMIN)
            .putExtra(DevicePolicyManager.EXTRA_DEVICE_ADMIN, receiver(context))
            .putExtra(DevicePolicyManager.EXTRA_ADD_EXPLANATION,
                "Allow Arc to lock this phone when you release on Lock screen. Only force-lock is requested.")

        fun open(context: Context, action: String) {
            val intent = Intent(context, KintoRequestActivity::class.java).setAction(action)
            if (context !is Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            try {
                context.startActivity(intent)
            } catch (e: RuntimeException) {
                val text = if (action == PICK) "Open People from Home to add a contact."
                    else "Open Device admin apps in Settings to enable Lock phone."
                Toast.makeText(context, text, Toast.LENGTH_LONG).show()
            }
        }
    }
}
