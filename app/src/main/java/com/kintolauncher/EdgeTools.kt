package com.kintolauncher

import android.content.Context
import android.content.Intent
import android.hardware.Sensor
import android.hardware.SensorEvent
import android.hardware.SensorEventListener
import android.hardware.SensorManager
import android.net.Uri
import android.provider.ContactsContract
import android.provider.ContactsContract.CommonDataKinds.Phone
import android.view.Surface
import android.view.WindowManager
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.UUID

/** Only explicit picks. No address book permission or bulk contact query. */
internal object EdgePeople {
    private fun file(c: Context) = File(c.noBackupFilesDir, "edge-people.json")
    private fun read(c: Context) = runCatching { JSONObject(file(c).readText()) }.getOrElse { JSONObject() }

    @Synchronized fun add(c: Context, uri: Uri): Boolean = runCatching {
        if (uri.scheme != "content" || uri.authority != ContactsContract.AUTHORITY) return false
        c.contentResolver.query(uri, arrayOf(Phone.DISPLAY_NAME, Phone.NUMBER), null, null, null)?.use {
            if (!it.moveToFirst()) return false
            val number = it.getString(1)?.takeIf(String::isNotBlank) ?: return false
            val people = read(c)
            if (people.keys().asSequence().any { id -> people.getJSONObject(id).optString("phone") == number }) return true
            val entry = JSONObject().put("name", it.getString(0) ?: number).put("phone", number)
            people.put(UUID.randomUUID().toString(), entry)
            file(c).writeText(people.toString())
            true
        } ?: false
    }.getOrDefault(false)

    @Synchronized fun list(c: Context): String {
        val people = read(c)
        val array = JSONArray()
        people.keys().forEach { id ->
            array.put(JSONObject().put("id", id).put("name", people.getJSONObject(id).optString("name")))
        }
        return array.toString()
    }

    @Synchronized fun action(c: Context, id: String, mode: String): Boolean = runCatching {
        val people = read(c)
        val phone = people.getJSONObject(id).getString("phone")
        when (mode) {
            "remove" -> {
                people.remove(id)
                file(c).writeText(people.toString())
            }
            "dial", "message" -> {
                val intent = if (mode == "dial") Intent(Intent.ACTION_DIAL, Uri.fromParts("tel", phone, null))
                    else Intent(Intent.ACTION_SENDTO, Uri.fromParts("smsto", phone, null))
                c.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            }
            else -> return false
        }
        true
    }.getOrDefault(false)
}

internal class EdgeCompass(private val context: Context, private val push: (String) -> Unit) : SensorEventListener {
    private val sensors = context.getSystemService(SensorManager::class.java)
    private var running = false
    private var last = 0L
    fun enable(on: Boolean) {
        if (!on) {
            sensors.unregisterListener(this)
            running = false
            return
        }
        val sensor = sensors.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR) ?: return
        if (!running) running = sensors.registerListener(this, sensor, SensorManager.SENSOR_DELAY_UI)
    }
    override fun onAccuracyChanged(sensor: Sensor?, accuracy: Int) = Unit
    override fun onSensorChanged(event: SensorEvent) {
        if (!running || event.timestamp - last < 100_000_000L) return
        last = event.timestamp
        val raw = FloatArray(9)
        val matrix = FloatArray(9)
        SensorManager.getRotationMatrixFromVector(raw, event.values)
        @Suppress("DEPRECATION")
        val rotation = context.getSystemService(WindowManager::class.java).defaultDisplay.rotation
        val axes = when (rotation) {
            Surface.ROTATION_90 -> SensorManager.AXIS_Y to SensorManager.AXIS_MINUS_X
            Surface.ROTATION_180 -> SensorManager.AXIS_MINUS_X to SensorManager.AXIS_MINUS_Y
            Surface.ROTATION_270 -> SensorManager.AXIS_MINUS_Y to SensorManager.AXIS_X
            else -> SensorManager.AXIS_X to SensorManager.AXIS_Y
        }
        SensorManager.remapCoordinateSystem(raw, axes.first, axes.second, matrix)
        val azimuth = SensorManager.getOrientation(matrix, FloatArray(3))[0]
        val heading = (Math.round(Math.toDegrees(azimuth.toDouble())) + 360) % 360
        push("window.dispatchEvent(new CustomEvent('kinsys-heading',{detail:$heading}))")
    }
}
