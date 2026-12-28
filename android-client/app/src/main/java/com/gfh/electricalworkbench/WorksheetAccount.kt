package com.gfh.electricalworkbench

import android.webkit.JavascriptInterface
import org.json.JSONObject

/** What a packed worksheet may keep in the account. saved-records.js and WorksheetPortalBridge.swift hold the same list. */
internal val WORKSHEET_SYNC_BUCKETS = setOf("designReports", "equipmentChecks", "projects", "benderProfiles")

/** Reading a list has no body. Writing one goes to its batch address and has a body. Nothing else is passed on. */
internal fun isWorksheetSyncRequest(path: String, body: String): Boolean {
    val name = path.removePrefix("/api/sync/").removeSuffix("/batch")
    val expected = if (body.isEmpty()) "/api/sync/$name" else "/api/sync/$name/batch"
    return name in WORKSHEET_SYNC_BUCKETS && path == expected && body.length <= 16_000_000
}

/** The call that hands an answer to account-sync.js. Status 0 means there was no answer. */
internal fun worksheetReplyScript(id: Int, reply: Pair<Int, String>?): String =
    "window.EWBAccountReply&&EWBAccountReply($id,${reply?.first ?: 0},${JSONObject.quote(reply?.second ?: "").replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")});"

/**
 * Lets a packed worksheet save to the account. The app adds the sign-in; the page never sees it.
 * Only for pages with storage of their own for each account, so nobody's work reaches another account.
 */
internal class WorksheetAccount(private val username: String, private val onSaved: () -> Unit, private val answer: (String) -> Unit) {
    @JavascriptInterface
    fun send(id: Int, path: String, body: String) {
        Thread {
            val reply = runCatching { MobileAccountSync.worksheetReply(path, body, username) }.getOrNull()
            answer(worksheetReplyScript(id, reply))
            // The app's own lists hold the same records. Bring them up to date too.
            if (body.isNotEmpty() && reply?.first in 200..299) onSaved()
        }.start()
    }
}
