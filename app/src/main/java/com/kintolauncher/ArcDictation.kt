package com.kintolauncher

import android.app.Activity
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import org.json.JSONObject

/** A single, user-initiated utterance. Never fall back to a network recognizer. */
internal class ArcDictation(private val activity: Activity, private val evaluate: (String)->Unit) {
    private var recognizer: SpeechRecognizer? = null
    private val handler = Handler(Looper.getMainLooper())
    private val timeout = Runnable { finish(null) }

    fun stop() {
        val previous = recognizer
        recognizer = null
        handler.removeCallbacks(timeout)
        runCatching { previous?.cancel() }
        runCatching { previous?.destroy() }
    }

    private fun finish(words:String?) {
        stop()
        val data = JSONObject().put("text",words.orEmpty().take(450))
        evaluate("window.dispatchEvent(new CustomEvent('kinto-arc-voice',{detail:$data}))")
    }

    fun start() {
        stop()
        if (Build.VERSION.SDK_INT<31 || activity.isFinishing || activity.isDestroyed ||
            !activity.hasWindowFocus()) return finish(null)
        runCatching {
            if (!SpeechRecognizer.isOnDeviceRecognitionAvailable(activity)) return finish(null)
            val current = SpeechRecognizer.createOnDeviceSpeechRecognizer(activity)
            recognizer = current
            current.setRecognitionListener(object: RecognitionListener {
                override fun onResults(results:Bundle?) {
                    if (current===recognizer)
                        finish(results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull())
                }
                override fun onError(error:Int) { if (current===recognizer) finish(null) }
                override fun onReadyForSpeech(params:Bundle?) {}
                override fun onBeginningOfSpeech() {}
                override fun onRmsChanged(rmsdB:Float) {}
                override fun onBufferReceived(buffer:ByteArray?) {}
                override fun onEndOfSpeech() {}
                override fun onPartialResults(partialResults:Bundle?) {}
                override fun onEvent(eventType:Int,params:Bundle?) {}
            })
            handler.postDelayed(timeout,30000)
            current.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true)
                .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS,1))
        }.onFailure { finish(null) }
    }
}
