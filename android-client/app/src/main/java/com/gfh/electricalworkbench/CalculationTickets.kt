package com.gfh.electricalworkbench

import android.content.Context
import android.webkit.JavascriptInterface
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.dp
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.util.Base64
import java.util.UUID

internal enum class TicketState { SENT, HELD, REFUSED, STUCK }
internal data class TicketAnswer(val state: TicketState, val reference: String = "")

/**
 * Reports of questionable results from the app's own calculators and from the packaged worksheets, which cannot reach the website.
 * A ticket is kept under the account that wrote it until the server has stored it, so it is never sent as someone else.
 */
internal object CalculationTickets {
    private const val PATH = "/api/profile/calculation-tickets"
    private const val KEEP = 20
    private const val MAX_CHARS = 200_000
    private fun store(context: Context) = context.getSharedPreferences("electrical_workbench_calculation_tickets", Context.MODE_PRIVATE)
    private fun waiting(context: Context, owner: String): List<JSONObject> {
        val rows = runCatching { JSONArray(store(context).getString(owner, "[]")) }.getOrDefault(JSONArray())
        return (0 until rows.length()).mapNotNull { rows.optJSONObject(it) }
    }
    private fun save(context: Context, owner: String, rows: List<JSONObject>): Boolean =
        store(context).edit().run { if (rows.isEmpty()) remove(owner) else putString(owner, JSONArray(rows).toString()) }.commit()

    /** Keeps the ticket, then tries to send it. Does its work off the main thread and answers on it. */
    fun file(context: Context, raw: String, account: MobileSession? = null, done: (TicketAnswer) -> Unit) {
        val app = context.applicationContext
        Thread {
            val answer = runCatching { fileNow(app, raw, account) }.getOrDefault(TicketAnswer(TicketState.STUCK))
            android.os.Handler(android.os.Looper.getMainLooper()).post { done(answer) }
        }.start()
    }

    private fun fileNow(context: Context, raw: String, account: MobileSession?): TicketAnswer {
        val session = account ?: RememberedMobileSession.restore(context) ?: return TicketAnswer(TicketState.STUCK)
        val ticket = ticketFrom(raw) ?: return TicketAnswer(TicketState.REFUSED)
        val id = ticket.getString("id")
        val kept = synchronized(this) {
            val rows = waiting(context, session.username).filter { it.optString("id") != id }
            rows.size < KEEP && save(context, session.username, rows + ticket)
        }
        val answer = if (hasUsableInternet(context)) send(ticket, session.username, session.password) else TicketAnswer(TicketState.HELD)
        if (answer.state == TicketState.HELD) return if (kept) answer else TicketAnswer(TicketState.STUCK)
        drop(context, session.username, id)
        return answer
    }

    @Synchronized private fun drop(context: Context, owner: String, id: String) {
        save(context, owner, waiting(context, owner).filter { it.optString("id") != id })
    }

    /** Called with a signed-in account while records sync. The server knows each ID, so a repeat never makes a second ticket. */
    fun flush(context: Context, owner: String, secret: String) {
        for (ticket in synchronized(this) { waiting(context, owner) }) {
            if (send(ticket, owner, secret).state == TicketState.HELD) return
            drop(context, owner, ticket.optString("id"))
        }
    }

    internal fun ticketFrom(raw: String): JSONObject? = runCatching {
        require(raw.length <= MAX_CHARS)
        JSONObject(raw).also { UUID.fromString(it.getString("id")) }
    }.getOrNull()

    private fun send(ticket: JSONObject, user: String, secret: String): TicketAnswer = runCatching {
        val connection = URL(BuildConfig.PORTAL_ORIGIN + PATH).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.instanceFollowRedirects = false
            connection.doOutput = true
            connection.connectTimeout = 15_000
            connection.readTimeout = 30_000
            connection.setRequestProperty("Authorization", "Basic " + Base64.getEncoder().encodeToString("$user:$secret".toByteArray()))
            connection.setRequestProperty("Content-Type", "application/json")
            connection.setRequestProperty("Accept", "application/json")
            connection.outputStream.use { it.write(ticket.toString().toByteArray()) }
            when (connection.responseCode) {
                200 -> JSONObject(connection.inputStream.bufferedReader().use { it.readText() })
                    .takeIf { it.optBoolean("saved") }?.let { TicketAnswer(TicketState.SENT, it.optString("reference")) } ?: TicketAnswer(TicketState.HELD)
                400, 409, 413 -> TicketAnswer(TicketState.REFUSED)
                else -> TicketAnswer(TicketState.HELD)
            }
        } finally { connection.disconnect() }
    }.getOrDefault(TicketAnswer(TicketState.HELD))
}

/** Lets a worksheet hand over a ticket the person has read and chosen to send. It can do nothing else. */
internal class TicketBridge(private val onTicket: (String) -> Unit) {
    @JavascriptInterface fun version(): String = BuildConfig.VERSION_NAME
    @JavascriptInterface fun file(raw: String): Boolean {
        if (CalculationTickets.ticketFrom(raw) == null) return false
        onTicket(raw)
        return true
    }
}
/** Tells the worksheet what became of its ticket. */
internal fun ticketAnswerScript(raw: String, answer: TicketAnswer): String =
    "window.EWBFlag&&EWBFlag.answered(" + JSONObject.quote(CalculationTickets.ticketFrom(raw)?.optString("id").orEmpty()) + "," +
        JSONObject.quote(answer.state.name.lowercase()) + "," + JSONObject.quote(answer.reference) + ")"

/** Results no calculator should show, whatever was entered. */
internal fun calculationProblems(result: String): List<String> = result.lines().filter { Regex("""(?<!\w)(NaN|Infinity)(?!\w)""").containsMatchIn(it) }
    .take(6).map { "“${it.trim().take(160)}” is a failed calculation, not a value." }

internal fun calculationTicket(id: String, toolId: String, toolName: String, reason: String, expected: String, basis: String, findings: List<String>,
                               inputs: List<Pair<String, String>>, result: String): JSONObject = JSONObject()
    .put("id", id).put("source", if (findings.isEmpty()) "USER" else "AI_ASSIST").put("platform", "android").put("appVersion", BuildConfig.VERSION_NAME.take(80))
    .put("toolId", toolId).put("toolName", toolName).put("route", "app:$toolId").put("reason", reason.trim().take(2000)).put("expected", expected.trim().take(500))
    .put("reference", basis.trim().take(500)).put("findings", JSONArray(findings))
    .put("inputs", JSONArray(inputs.filter { it.second.isNotBlank() }.take(80).map { JSONObject().put("label", it.first.take(160)).put("value", it.second.trim().take(200)) }))
    .put("results", JSONArray(result.lines().map { it.trim().take(300) }.filter { it.isNotEmpty() }.take(60)))

/** Goes under a native calculator's result. Callers leave out names, projects and pay. */
@Composable
internal fun FlagResult(toolId: String, toolName: String, inputs: List<Pair<String, String>>, result: String) {
    if (result.isBlank()) return
    val context = LocalContext.current
    // The inputs as they were when this result appeared. Later edits did not produce it.
    val used = remember(toolId, result) { inputs }
    val findings = remember(result) { calculationProblems(result) }
    var open by remember { mutableStateOf(false) }
    findings.forEach { Text(it, color = EWColors.warning, style = MaterialTheme.typography.bodySmall) }
    OutlinedButton(onClick = { open = true }, modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)) { Text("Report a questionable result") }
    if (!open) return
    val id = remember { UUID.randomUUID().toString() }
    var reason by remember { mutableStateOf("") }
    var expected by remember { mutableStateOf("") }
    var basis by remember { mutableStateOf("") }
    var showAll by remember { mutableStateOf(false) }
    var status by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var finished by remember { mutableStateOf(false) }
    AlertDialog(
        onDismissRequest = { if (!busy) open = false },
        title = { Text("Report a questionable result") },
        text = {
            Column(Modifier.verticalScroll(rememberScrollState()), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(toolName)
                findings.forEach { Text(it) }
                OutlinedTextField(reason, { reason = it.take(2000) }, enabled = !busy && !finished, modifier = Modifier.fillMaxWidth(), minLines = 3,
                    label = { Text(if (findings.isEmpty()) "What looks wrong, and why?" else "Anything to add? (optional)") })
                OutlinedTextField(expected, { expected = it.take(500) }, enabled = !busy && !finished, modifier = Modifier.fillMaxWidth(), label = { Text("What did you expect? (optional)") })
                OutlinedTextField(basis, { basis = it.take(500) }, enabled = !busy && !finished, modifier = Modifier.fillMaxWidth(), label = { Text("What is that based on? (optional)") })
                Text("Such as a rule number, a nameplate or a hand calculation. Leave out customer and project names.", style = MaterialTheme.typography.bodySmall)
                TextButton(onClick = { showAll = !showAll }) { Text(if (showAll) "Hide what is sent" else "See everything that is sent") }
                if (showAll) Text((used.filter { it.second.isNotBlank() }.map { it.first + ": " + it.second } + listOf("", result.trim())).joinToString("\n"), style = MaterialTheme.typography.bodySmall)
                Text("Your account name goes with it. Do not use this result until you have checked it another way.", style = MaterialTheme.typography.bodySmall)
                if (status.isNotEmpty()) Text(status, color = EWColors.warning)
            }
        },
        confirmButton = {
            if (!finished) Button(enabled = !busy, onClick = {
                val ticket = calculationTicket(id, toolId, toolName, reason, expected, basis, findings, used, result)
                if (reason.isBlank() && findings.isEmpty()) status = "Say what looks wrong first." else {
                    busy = true; status = "Sending…"
                    CalculationTickets.file(context, ticket.toString()) { answer ->
                        busy = false; finished = answer.state == TicketState.SENT || answer.state == TicketState.HELD
                        status = when (answer.state) {
                            TicketState.SENT -> "Sent. Your ticket is ${answer.reference}."
                            TicketState.HELD -> "Saved on this phone. It is sent when you are connected and signed in."
                            TicketState.REFUSED -> "The server did not accept this report. Use the support page instead."
                            TicketState.STUCK -> "This could not be sent or saved. Sign in, then try again."
                        }
                    }
                }
            }) { Text("Send to the developers") }
        },
        dismissButton = { TextButton(enabled = !busy, onClick = { open = false }) { Text(if (finished) "Close" else "Cancel") } }
    )
}
