package com.kintolauncher

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.audiofx.Visualizer
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.sqrt

/**
 * Real audio-output capture for the home visualizer (KinSys 1.4.0).
 *
 * Uses android.media.audiofx.Visualizer on the output mix (session 0):
 * the MATH of what is playing — nothing is recorded, stored, or sent
 * anywhere. Frames are pushed into the web layer as
 * window.__kintoAudioFrame(json) with 48 normalized FFT magnitudes and
 * an overall level.
 *
 * Needs the RECORD_AUDIO runtime permission (onboarding offers it).
 * Without it — or on a device/app combo that blocks capture — this
 * simply stays silent and the visualizer falls back to its gentle
 * progress-driven breathing ring instead of faking a waveform.
 */
object KintoAudioCapture {

    private var visualizer: Visualizer? = null

    @Volatile
    private var enabled = false

    fun setEnabled(context: Context, on: Boolean, pushJs: (String) -> Unit) {
        if (!on) {
            enabled = false
            release()
            return
        }
        if (enabled && visualizer != null) return
        val granted = context.checkSelfPermission(Manifest.permission.RECORD_AUDIO) ==
            PackageManager.PERMISSION_GRANTED
        if (!granted) return
        try {
            val viz = Visualizer(0)
            val captureSize = minOf(
                1024,
                Visualizer.getCaptureSizeRange()[1]
            )
            viz.captureSize = captureSize
            viz.setDataCaptureListener(
                object : Visualizer.OnDataCaptureListener {
                    override fun onWaveFormDataCapture(
                        v: Visualizer?,
                        waveform: ByteArray?,
                        samplingRate: Int
                    ) {
                        // Level only — the FFT callback carries the shape.
                        if (waveform == null) return
                        var sum = 0.0
                        for (b in waveform) {
                            val centered = (b.toInt() and 0xFF) - 128
                            sum += (centered * centered).toDouble()
                        }
                        lastLevel = sqrt(sum / waveform.size) / 128.0
                    }

                    override fun onFftDataCapture(
                        v: Visualizer?,
                        fft: ByteArray?,
                        samplingRate: Int
                    ) {
                        if (fft == null) return
                        val bins = JSONArray()
                        // fft layout: [dcR, dcI, r1, i1, r2, i2, ...]
                        for (bin in 0 until 48) {
                            val idx = 2 + bin * 2
                            if (idx + 1 >= fft.size) {
                                bins.put(0.0)
                                continue
                            }
                            val re = fft[idx].toDouble()
                            val im = fft[idx + 1].toDouble()
                            val magnitude = sqrt(re * re + im * im) / 144.0
                            bins.put(magnitude.coerceIn(0.0, 1.0))
                        }
                        val payload = JSONObject()
                        payload.put("bins", bins)
                        payload.put("level", lastLevel.coerceIn(0.0, 1.0))
                        pushJs(
                            "window.__kintoAudioFrame && window.__kintoAudioFrame(" +
                                JSONObject.quote(payload.toString()) + ")"
                        )
                    }
                },
                10000, // half the documented max capture rate (20000 mHz)
                false,
                true
            )
            viz.enabled = true
            visualizer = viz
            enabled = true
        } catch (t: Throwable) {
            // Capture blocked on this device — the visualizer idles.
            release()
        }
    }

    @Volatile
    private var lastLevel: Double = 0.0

    private fun release() {
        try {
            visualizer?.enabled = false
            visualizer?.release()
        } catch (t: Throwable) {
            // Already gone.
        }
        visualizer = null
    }
}
