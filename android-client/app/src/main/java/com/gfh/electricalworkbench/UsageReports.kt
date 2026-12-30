package com.gfh.electricalworkbench

import android.content.Context
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import java.util.concurrent.Executors

/**
 * Anonymous usage counts, off until the person agrees. Our server passes them to Google Analytics, so there is no Google
 * software or key in the app. Sent: which tool was opened, never an account or a value. See docs/USAGE_ANALYTICS.md.
 */
internal object UsageReports {
    private const val PREFS = "ewb.usage.v1"
    private const val CHOICE = "choice"
    private const val CLIENT = "client"
    private val TOOL = Regex("[a-z0-9][a-z0-9-]{0,59}")
    private val VERSION = Regex("[0-9]{1,5}(\\.[0-9]{1,5}){0,3}")
    private val line = Executors.newSingleThreadExecutor()
    private val session = System.currentTimeMillis() / 1000
    private var opened = false

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    /** Null until the person has answered. */
    fun choice(context: Context): Boolean? = prefs(context).let { if (it.contains(CHOICE)) it.getBoolean(CHOICE, false) else null }

    /** Saying no also forgets the random identifier. */
    fun choose(context: Context, yes: Boolean) {
        prefs(context).edit().putBoolean(CHOICE, yes).apply { if (!yes) remove(CLIENT) }.apply()
        if (yes) appOpened(context) else opened = false
    }

    fun appOpened(context: Context) {
        if (opened || choice(context) != true) return
        opened = true
        send(context, "workbench_open", null)
    }

    fun toolOpened(context: Context, id: String) { if (TOOL.matches(id)) send(context, "tool_open", id) }

    internal fun body(event: String, client: String, session: Long, version: String, tool: String?): String? {
        val number = VERSION.find(version)?.takeIf { it.range.first == 0 }?.value ?: return null
        return JSONObject().put("event", event).put("platform", "android").put("version", number)
            .put("client", client).put("session", session).apply { if (tool != null) put("tool", tool) }.toString()
    }

    private fun send(context: Context, event: String, tool: String?) {
        if (choice(context) != true || BuildConfig.DEBUG || BuildConfig.PLAY_BILLING_SANDBOX) return
        val saved = prefs(context)
        val client = saved.getString(CLIENT, null) ?: UUID.randomUUID().toString().also { saved.edit().putString(CLIENT, it).apply() }
        val json = body(event, client, session, BuildConfig.VERSION_NAME, tool) ?: return
        // Offline or refused: the count is dropped. Nothing is queued or retried.
        line.execute {
            runCatching {
                val connection = URL(BuildConfig.PORTAL_ORIGIN + "/api/public/usage").openConnection() as HttpURLConnection
                try {
                    connection.requestMethod = "POST"
                    connection.connectTimeout = 8_000
                    connection.readTimeout = 8_000
                    connection.doOutput = true
                    connection.setRequestProperty("Content-Type", "application/json")
                    connection.outputStream.use { it.write(json.toByteArray()) }
                    connection.responseCode
                } finally { connection.disconnect() }
            }
        }
    }
}

/** Asks once, after sign-in. The answer can be changed in Profile & Settings. */
@Composable
internal fun UsageQuestion() {
    val context = LocalContext.current
    var ask by remember { mutableStateOf(UsageReports.choice(context) == null) }
    LaunchedEffect(Unit) { UsageReports.appOpened(context) }
    if (!ask) return
    fun answer(yes: Boolean) { UsageReports.choose(context, yes); ask = false }
    AlertDialog(
        onDismissRequest = { answer(false) },
        title = { Text("Share which tools you use?") },
        text = { Text("It helps decide what to improve. Only the tool name, app version and a random number are sent, through our server to Google Analytics. Your account, calculations and projects are not. You can change this in Profile & Settings.") },
        confirmButton = { OutlinedButton(onClick = { answer(true) }) { Text("Yes, share") } },
        dismissButton = { OutlinedButton(onClick = { answer(false) }) { Text("No") } }
    )
}

@Composable
internal fun UsageCard() {
    val context = LocalContext.current
    var on by remember { mutableStateOf(UsageReports.choice(context) == true) }
    MWCard("Usage statistics") {
        Text(if (on) "On. Tool names, the app version and a random number are shared." else "Off. Nothing is shared.", color = MWMuted)
        OutlinedButton(onClick = { on = !on; UsageReports.choose(context, on) }) { Text(if (on) "Turn off" else "Turn on") }
    }
}
