package com.gfh.electricalworkbench

import android.content.Context
import android.webkit.JavascriptInterface
import android.webkit.WebView
import com.google.mlkit.genai.common.DownloadStatus
import com.google.mlkit.genai.common.FeatureStatus
import com.google.mlkit.genai.prompt.Generation
import com.google.mlkit.genai.prompt.GenerativeModel
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicBoolean

internal const val MAX_ASSIST_TEXT = 20_000
private val ASSIST_OPERATIONS = setOf("status", "enable", "disable", "download", "device", "external")

/** One known operation, a sensible number, and text only where text belongs. */
internal fun isAssistRequest(id: Int, operation: String, text: String): Boolean =
    id > 0 && operation in ASSIST_OPERATIONS && if (operation == "device" || operation == "external") text.isNotBlank() && text.length <= MAX_ASSIST_TEXT else text.isEmpty()

/** The one line of script that answers the page. The body is quoted, so an answer can never run as script. */
internal fun assistReplyScript(id: Int, ok: Boolean, body: JSONObject): String =
    "window.EWBAssistReply&&window.EWBAssistReply($id,$ok,${JSONObject.quote(body.toString())})"

/**
 * Lets AI Assist in a packaged worksheet use this phone's own model, or the ChatGPT account already connected in Ask ChatGPT.
 * The page chooses which, after the person presses. It never receives a sign-in, token or account name.
 * Google's library reports technical usage data, so it is not touched until the person turns the phone's AI on.
 */
internal class AssistBridge(private val web: WebView, private val username: String, private val chatAllowed: Boolean, private val mayUse: (String?) -> Boolean) {
    private val context: Context = web.context.applicationContext
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main.immediate)
    private val answering = AtomicBoolean(false)
    private val choice = context.getSharedPreferences("ai_assist", Context.MODE_PRIVATE)
    private var model: GenerativeModel? = null
    private fun phoneModel() = model ?: Generation.getClient().also { model = it }

    @JavascriptInterface
    fun ask(id: Int, operation: String, text: String) {
        if (!isAssistRequest(id, operation, text)) return
        scope.launch {
            // The address is read here, on the main thread, so a page that is not a packaged worksheet gets nothing.
            if (!mayUse(web.url)) return@launch
            val slow = operation !in setOf("status", "enable", "disable")
            if (slow && !answering.compareAndSet(false, true)) { reply(id, false, message("The last question is still being answered. Try again in a moment.")); return@launch }
            try {
                reply(id, true, run(operation, text))
            } catch (stopped: kotlinx.coroutines.CancellationException) {
                throw stopped
            } catch (error: Exception) {
                reply(id, false, message(if (operation == "external") error.message ?: "ChatGPT did not answer. Try again." else "This phone's AI did not answer. The built-in helper still works."))
            } finally { if (slow) answering.set(false) }
        }
    }

    private suspend fun run(operation: String, text: String): JSONObject = when (operation) {
        "status" -> JSONObject().put("device", deviceState()).put("name", "this phone").put("blocked", !chatAllowed)
            .put("external", chatAllowed && chatGptConnected(context, username)).put("connect", chatAllowed).put("on", isOn())
        "enable" -> { choice.edit().putBoolean(ENABLED, true).apply(); JSONObject() }
        "disable" -> { choice.edit().putBoolean(ENABLED, false).apply(); release(); JSONObject() }
        "download" -> {
            check(isOn())
            phoneModel().download().collect { if (it is DownloadStatus.DownloadFailed) throw it.e }
            JSONObject()
        }
        "device" -> {
            check(isOn())
            JSONObject().put("text", phoneModel().generateContent(text).candidates.firstOrNull()?.text.orEmpty())
        }
        else -> {
            check(chatAllowed) { "ChatGPT is turned off for this account." }
            JSONObject().put("text", withContext(Dispatchers.IO) { askConnectedChatGpt(context, username, text) })
        }
    }

    private fun isOn() = choice.getBoolean(ENABLED, false)

    private suspend fun deviceState(): String {
        if (!isOn()) return "off"
        return try {
            when (phoneModel().checkStatus()) {
                FeatureStatus.AVAILABLE -> "available"
                FeatureStatus.DOWNLOADABLE -> "downloadable"
                FeatureStatus.DOWNLOADING -> "downloading"
                else -> "unavailable"
            }
        } catch (stopped: kotlinx.coroutines.CancellationException) {
            throw stopped
        } catch (_: Exception) { "unavailable" }
    }

    private fun message(text: String) = JSONObject().put("message", text)
    private fun reply(id: Int, ok: Boolean, body: JSONObject) { if (mayUse(web.url)) web.evaluateJavascript(assistReplyScript(id, ok, body), null) }

    /** Called before the page is destroyed. A late answer then has nowhere to go. */
    fun close() {
        scope.cancel()
        release()
    }

    private fun release() {
        runCatching { model?.close() }
        model = null
    }

    private companion object { const val ENABLED = "phone_model_on" }
}
