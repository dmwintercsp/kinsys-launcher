package com.kintolauncher

import android.app.Notification
import android.app.PendingIntent
import android.app.RemoteInput
import android.content.Context
import android.content.Intent
import android.os.Bundle
import org.json.JSONArray
import org.json.JSONObject

/** Never expose an intent, URI or remote-input key to the page or model. */
class AlertCapabilities(private val pkg:String, n: Notification) {
    private val actions = n.actions.orEmpty().take(12)
    private val reply = actions.firstOrNull {
        it.actionIntent?.creatorPackage == pkg && !it.actionIntent.isActivity &&
        it.semanticAction == Notification.Action.SEMANTIC_ACTION_REPLY &&
        it.remoteInputs?.any { input -> input.allowFreeFormInput } == true
    }
    private val links = actions.mapIndexedNotNull { i, action ->
        val intent = action.actionIntent ?: return@mapIndexedNotNull null
        val title = action.title?.toString()?.trim() ?: return@mapIndexedNotNull null
        if (intent.creatorPackage==pkg && intent.isActivity && action.remoteInputs.isNullOrEmpty() &&
            action.semanticAction == Notification.Action.SEMANTIC_ACTION_NONE && navigational(title))
            i to (title to intent) else null
    }.toMap()
    fun describe(entry: JSONObject) {
        val options = JSONArray()
        links.forEach { (i,pair) -> options.put(JSONObject().put("index",i).put("label",pair.first)) }
        entry.put("links",options).put("canReply",reply!=null)
    }
    fun link(i:Int): PendingIntent? = links[i]?.second
    fun sendReply(context:Context, text:String):Boolean {
        val a = reply ?: return false
        val input = a.remoteInputs.firstOrNull { it.allowFreeFormInput } ?: return false
        if (text.isBlank() || text.length>2000) return false
        return runCatching {
            val fill = Intent()
            RemoteInput.addResultsToIntent(arrayOf(input),fill,Bundle().apply { putCharSequence(input.resultKey,text) })
            a.actionIntent.send(context,0,fill)
            true
        }.getOrDefault(false)
    }
    companion object {
        private val navigation = Regex("""(?i)(?:track(?: (?:package|order|shipment|delivery))?|join(?: (?:call|meeting|video call))?|(?:open|view|see|watch|show)(?: (?:app|details|alert|order|package|message|chat|conversation|thread|response|result|results|event|calendar|camera|video|live|live view|photo|photos|memory|memories|map|directions|document|report|activity|shipment|delivery|tracking|email))?|live view|directions|read more)""")
        @JvmStatic fun navigational(title:String) = navigation.matches(title)
    }
}
