package com.kintolauncher

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.text.Normalizer

/** Runs on fresh listener callbacks even when both WebViews are asleep. */
object NativeShield {
    private val protected = Regex("""\b(?:security|verification|otp|code|pin|passcode|fraud|transaction|deposit|withdrawal|account|payment|transfer|order|delivery|delivered|shipped|shipment|pickup|receipt|appointment|meeting|reminder|urgent|doorbell|motion detected|missed call|alarm|password|sign.in|expir(?:es|ed|ing)|renewal|billing|balance|statement|prescription|flight|emergency|refund|ticket|booking)\b""")
    private val footer = Regex("""\b(?:unsubscribe|(?:reply|text) ["']?stop|stop to (?:opt[ -]?out|end|cancel|quit)|opt[ -]?out by replying)\b""")
    private val sale = Regex("""\d+(?:\.\d+)?\s*% off\b|\b(?:flash sale|shop now|limited.time (?:deal|offer)|claim your (?:reward|prize)|exclusive deal|free trial (?:tomorrow|starts|weekend)|want a free [$][\d,]+|upgrade today and save|buy one get one|enter (?:now |for a chance )?to win|new .{0,24}matches just listed)\b""")
    private val fundraising = Regex("""\b(?:actblue|winred)\.(?:com|org)\b|\b(?:campaign|election|ballot|pac|vote|majority)\b.{0,90}\b(?:donate|contribute|chip in)\b""")
    private val carrier = Regex("""\b(?:carrier|wireless|mobile|verizon|t-mobile|at&t)\b.{0,75}\b(?:upgrade (?:now|today|your phone)|free (?:phone|line|upgrade)|special offer|save [$]|deal today)""")
    private val nudge = Regex("""\b(?:your comeback starts now|come back (?:and|to) (?:earn|claim|collect|shop)|suggested (?:posts|friends|accounts)|it.s been (?:about )?\d+ (?:days|weeks) since your last (?:check.in|workout))\b""")
    fun reason(n: JSONObject, prefs: JSONObject, now: Long): String? {
        val since = prefs.optLong("dismissPromosSince")
        val posted = n.optLong("postedAt")
        if (since <= 0 || posted <= since || now-posted !in 0L..60000L ||
            !prefs.optBoolean("brief",true) || !n.optBoolean("clearable") || n.optBoolean("hidden")) return null
        val pkg = n.optString("packageName")
        val apps = prefs.optJSONArray("shieldAllowed") ?: JSONArray()
        if ((0 until apps.length()).any { apps.optString(it)==pkg }) return null
        val allowed = prefs.optJSONArray("shieldSenders") ?: JSONArray()
        if ((0 until allowed.length()).any {
            val s = allowed.optJSONObject(it)
            s?.optString("packageName")==pkg && s.optString("senderKey")==n.optString("senderKey")
        }) return null
        if (pkg in setOf("android","com.android.systemui","com.android.shell")) return null
        val category = n.optString("category")
        if (category in setOf("event","alarm","call","missed_call","transport","progress","service","status","reminder","navigation","emergency")) return null
        val text = Normalizer.normalize(n.optString("title")+" "+n.optString("text"),Normalizer.Form.NFKC)
            .lowercase().replace(Regex("\\s+")," ")
        if (protected.containsMatchIn(text) || n.optString("text").length>=1500) return null
        val explicit = footer.containsMatchIn(text)
        // Preserve the narrower consent given by older builds. Never dismiss a personal
        // conversation based on an offer mentioned in the body alone.
        val email = category=="email" || pkg=="com.google.android.gm"
        val extended = prefs.optBoolean("shadeOffers") && category!="msg" &&
            (email || (!n.optBoolean("conversation") && !n.optBoolean("canReply")))
        if (!explicit && !extended) return null
        return when {
            fundraising.containsMatchIn(text) -> "Fundraising"
            carrier.containsMatchIn(text) -> "Carrier offer"
            sale.containsMatchIn(text) -> "Promotion"
            extended && prefs.optString("shieldMode")=="pro" && nudge.containsMatchIn(text) -> "App engagement reminder"
            else -> null
        }
    }

    private fun log(c:Context) = c.getSharedPreferences("shade-audit",Context.MODE_PRIVATE)
    fun history(c:Context):String = log(c).getString("entries","[]") ?: "[]"

    // One outcome per alert. Keep no cleartext sender or message.
    fun record(c:Context, n:JSONObject, reason:String, failure:String? = null) {
        val raw = JSONArray().put(n.getString("packageName")).put(n.getString("id")).put(n.getLong("firstSeen")).toString().replace("\\/","/")
        var hash = 2166136261L.toInt()
        raw.codePoints().forEach { hash = (hash xor Character.toChars(it)[0].code) * 16777619 }
        val key = "%08x".format(hash)
        val row = JSONObject().put("key",key).put("reason","FREE_KEYWORD").put("detail",reason).put("dismissed",failure==null).put("failure",failure)
        for (field in listOf("postedAt","appLabel","packageName","senderKey")) row.put(field,n.opt(field))
        val previous = runCatching { JSONArray(history(c)) }.getOrDefault(JSONArray())
        val next = JSONArray().put(row)
        for (i in 0 until previous.length()) {
            val item = previous.optJSONObject(i) ?: continue
            if (item.optString("key")!=key && next.length()<30) next.put(item)
        }
        log(c).edit().putString("entries",next.toString()).apply()
    }
}
