package com.kintolauncher

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.provider.ContactsContract.CommonDataKinds.Phone
import android.widget.Toast

/** Private result host for requests originating from either WebView. No native UI. */
class KintoRequestActivity : Activity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        KintoArcOverlayService.setRequestVisible(true)
        if (state != null) return
        if (intent.action != PICK) return finish()
        try {
            startActivityForResult(Intent(Intent.ACTION_PICK).setType(Phone.CONTENT_TYPE), 2)
        } catch (e: RuntimeException) {
            message("No phone contact picker is available.")
            finish()
        }
    }

    private fun message(text: String) = Toast.makeText(this, text, Toast.LENGTH_LONG).show()

    @Deprecated("Activity result callback")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == 2 && resultCode == RESULT_OK) {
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
        fun open(context: Context, action: String) {
            val intent = Intent(context, KintoRequestActivity::class.java).setAction(action)
            if (context !is Activity) intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            try {
                context.startActivity(intent)
            } catch (e: RuntimeException) {
                val text = "Open People from Home to add a contact."
                Toast.makeText(context, text, Toast.LENGTH_LONG).show()
            }
        }
    }
}
