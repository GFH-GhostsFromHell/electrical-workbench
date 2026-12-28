package com.gfh.electricalworkbench

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.nio.charset.StandardCharsets
import java.util.Base64

private const val ENTERPRISE_PORTAL_BASE = BuildConfig.PORTAL_ORIGIN

/** The owner's seats. Shown in the profile of a Business / Enterprise account. */
@Composable
internal fun BusinessTeamSummary(username: String, password: String, opens: (String) -> Boolean, onOpenWeb: (String) -> Unit) {
    var dashboard by remember(username) { mutableStateOf<JSONObject?>(null) }
    var error by remember(username) { mutableStateOf<String?>(null) }
    DisposableEffect(username, password) {
        Thread {
            try {
                val parsed = JSONObject(MobileEnterpriseApi.get("/api/enterprise", username, password))
                mainThreadEnterprise { dashboard = parsed; error = null }
            } catch (ex: Exception) {
                mainThreadEnterprise { error = ex.message ?: "Business account could not be loaded" }
            }
        }.start()
        onDispose { }
    }
    val data = dashboard
    MWCard(data?.optString("businessName")?.ifBlank { null } ?: "Business team") {
        when {
            data != null -> {
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    EnterpriseStat("Seats", data.optInt("seatCount", 0).toString(), Modifier.weight(1f))
                    EnterpriseStat("Tier 1", data.optInt("tier1Count", 0).toString(), Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.fillMaxWidth()) {
                    EnterpriseStat("Tier 2", data.optInt("tier2Count", 0).toString(), Modifier.weight(1f))
                    EnterpriseStat("Tier 3", data.optInt("tier3Count", 0).toString(), Modifier.weight(1f))
                }
                if (opens("/portal.html#enterprise")) Button(onClick = { onOpenWeb("/portal.html#enterprise") }, modifier = Modifier.fillMaxWidth()) { Text("Invite people and manage seats") }
                else Text("This edition shows your seats. Inviting people and changing seats is done on the website or in the Windows app.", color = MWMuted, fontSize = 13.sp, lineHeight = 18.sp)
            }
            error != null -> Text(error.orEmpty(), color = MWDanger)
            else -> CircularProgressIndicator()
        }
    }
}

@Composable
private fun EnterpriseStat(label: String, value: String, modifier: Modifier = Modifier) {
    Card(modifier = modifier, colors = CardDefaults.cardColors(containerColor = MWCard2)) {
        Column(Modifier.padding(12.dp)) {
            Text(label.uppercase(), color = MWMuted, fontSize = 10.sp, fontWeight = FontWeight.Bold)
            Text(value, color = MWCyan, fontSize = 22.sp, fontWeight = FontWeight.Bold)
        }
    }
}

/** What the person is asked before their plan changes. Nothing is sent until they agree. */
private data class TeamQuestion(val title: String, val text: String, val agree: String, val path: String, val body: JSONObject?, val done: String)

/**
 * The business side of an account: invitations, the team it belongs to, and the notice that company records will be deleted.
 * Works in every edition. Buttons that lead to a website page show only where this edition can open that page.
 */
@Composable
internal fun BusinessMembershipCard(username: String, password: String, tier: String, opens: (String) -> Boolean, onOpenWeb: (String) -> Unit) {
    var membership by remember(username) { mutableStateOf<JSONObject?>(null) }
    var invitations by remember(username) { mutableStateOf<List<TeamInvitation>>(emptyList()) }
    var access by remember(username) { mutableStateOf<JSONObject?>(null) }
    var question by remember(username) { mutableStateOf<TeamQuestion?>(null) }
    var busy by remember(username) { mutableStateOf(false) }
    var status by remember(username) { mutableStateOf("") }
    var round by remember(username) { mutableStateOf(0) }

    DisposableEffect(username, password, round) {
        Thread {
            val parsed = runCatching {
                JSONObject(MobileEnterpriseApi.get("/api/enterprise/membership", username, password))
            }.getOrNull()
            val waiting = runCatching {
                teamInvitations(MobileEnterpriseApi.get("/api/enterprise/invitations", username, password))
            }.getOrDefault(emptyList())
            // The server decides which business pages this person can open, so no button leads to a refusal.
            val allowed = runCatching {
                JSONObject(MobileEnterpriseApi.get("/api/enterprise/access", username, password))
            }.getOrNull()
            mainThreadEnterprise { membership = parsed; invitations = waiting; access = allowed }
        }.start()
        onDispose { }
    }

    fun send(path: String, body: JSONObject?, done: String) {
        busy = true
        status = ""
        Thread {
            val result = runCatching { MobileEnterpriseApi.act(path, username, password, body) }
            mainThreadEnterprise {
                busy = false
                status = result.fold({ done }, { it.message ?: "The request was not accepted. Try again." })
                round++
            }
        }.start()
    }

    question?.let { asked ->
        AlertDialog(
            onDismissRequest = { question = null },
            title = { Text(asked.title) },
            text = { Text(asked.text) },
            confirmButton = { Button(onClick = { question = null; send(asked.path, asked.body, asked.done) }) { Text(asked.agree) } },
            dismissButton = { OutlinedButton(onClick = { question = null }) { Text("Cancel") } }
        )
    }

    if (status.isNotBlank()) MWCard("Business team") { Text(status, color = MWText) }

    if (invitations.isNotEmpty()) MWCard(if (invitations.size == 1) "Team invitation" else "Team invitations") {
        invitations.forEach { invitation ->
            Text(invitation.businessName, color = MWText, fontWeight = FontWeight.Bold)
            Text("From the account ${invitation.ownerUsername}" + (if (invitation.roleLabel.isBlank()) "" else " · Role: ${invitation.roleLabel}"), color = MWMuted)
            Text(invitationEffect(invitation.assignedTier, tier), color = MWMuted, fontSize = 13.sp, lineHeight = 18.sp)
            Button(enabled = !busy, modifier = Modifier.fillMaxWidth(), onClick = {
                question = TeamQuestion("Join ${invitation.businessName}?", invitationEffect(invitation.assignedTier, tier), "Join team",
                    "/api/enterprise/invitations/${invitation.id}/accept", null,
                    "You joined ${invitation.businessName}. Sign out and in again to use your new plan in this app.")
            }) { Text("Accept") }
            OutlinedButton(enabled = !busy, modifier = Modifier.fillMaxWidth(), onClick = {
                send("/api/enterprise/invitations/${invitation.id}/decline", null, "Invitation declined.")
            }) { Text("Decline") }
        }
    }

    val deletedOn = access?.takeUnless { it.isNull("recordsDeletedOn") }?.optString("recordsDeletedOn").orEmpty()
    if (deletedOn.isNotBlank()) MWCard("Your company records will be deleted on $deletedOn") {
        Text("Your account is no longer on an active Tier 4 plan. Field jobs and saved system designs are permanently deleted on that date unless you return to Tier 4.", color = MWDanger)
        if (opens("/portal.html")) Button(onClick = { onOpenWeb("/portal.html") }, modifier = Modifier.fillMaxWidth()) { Text("What you can do") }
        else Text("If you need a copy, contact support before then.", color = MWMuted)
    }
    if (access?.optBoolean("fieldOperations", false) == true && opens("/field-operations.html")) {
        OutlinedButton(onClick = { onOpenWeb("/field-operations.html") }, modifier = Modifier.fillMaxWidth()) { Text("My assignments & field operations (online)") }
    }

    val data = membership ?: return
    if (!data.optBoolean("managed", false)) return
    val owner = data.optString("ownerUsername")
    val business = data.optString("businessName").ifBlank { owner }

    MWCard("Business-managed account") {
        Text(business, color = MWText, fontWeight = FontWeight.Bold)
        Text("Assigned seat: ${tierName(data.optString("assignedTier", "TIER_1"))}", color = MWMuted)
        val role = data.optString("roleLabel", "").trim()
        if (role.isNotBlank()) Text("Role: $role", color = MWMuted)
        val effect = leavingEffect(data.optString("assignedTier", "TIER_1"), data.optString("planAfterLeaving").ifBlank { "TIER_1" })
        Text("The business manages your plan while you are on its team. $effect", color = MWMuted, fontSize = 13.sp, lineHeight = 18.sp)
        OutlinedButton(enabled = !busy && owner.isNotBlank(), modifier = Modifier.fillMaxWidth(), onClick = {
            question = TeamQuestion("Leave $business?", "$effect Only the owner can invite you back.", "Leave team", "/api/enterprise/membership/leave",
                JSONObject().put("ownerUsername", owner), "You left $business. Sign out and in again to refresh your plan in this app.")
        }) { Text("Leave this team") }
    }
}

internal data class TeamInvitation(val id: String, val businessName: String, val ownerUsername: String, val assignedTier: String, val roleLabel: String)

internal fun teamInvitations(body: String): List<TeamInvitation> {
    val rows = org.json.JSONArray(body)
    // The id becomes part of an address, so anything but the server's own form is left out.
    return (0 until rows.length()).map { rows.getJSONObject(it) }.filter { Regex("[A-Za-z0-9-]{1,64}").matches(it.optString("id")) }.map {
        val owner = it.optString("ownerUsername")
        TeamInvitation(it.optString("id"), it.optString("businessName").ifBlank { owner }, owner, it.optString("assignedTier", "TIER_1"), it.optString("roleLabel").trim())
    }
}

/** The same facts the website gives before someone accepts. */
internal fun invitationEffect(offered: String, current: String): String =
    "If you accept, this business sets your plan. You would have ${tierName(offered)}" + (if (current.isNotBlank() && current != offered) " instead of ${tierName(current)}" else "") +
        ", and the owner would see your name and email. Only accept if you know them."

internal fun leavingEffect(assigned: String, after: String): String =
    "If you leave, your plan ${if (after == assigned) "stays at" else "goes back to"} ${tierName(after)} and you lose access to this team's jobs. Work you handed in stays with the team."

/** A lost reply does not mean a lost request: once it was sent, the change may have been made. */
internal fun teamActionFailure(sent: Boolean): String =
    if (sent) "No reply arrived, so the change may have gone through. Check your team below before you try again."
    else "No connection. Nothing was changed. Try again when you are online."

/** The reason the server gives, such as an invitation that was withdrawn. */
internal fun enterpriseReason(body: String): String? = runCatching { JSONObject(body).optString("message") }.getOrNull()?.takeIf { it.isNotBlank() && it.length <= 300 }

internal fun tierName(tier: String): String = when (tier) {
    "TIER_4" -> "Business / Enterprise"
    else -> tier.replace('_', ' ')
}

private object MobileEnterpriseApi {
    fun get(path: String, username: String, password: String): String {
        val connection = (URL(ENTERPRISE_PORTAL_BASE + path).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 30_000
            readTimeout = 120_000
            setRequestProperty("Authorization", basic(username, password))
            setRequestProperty("Accept", "application/json")
        }
        try {
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val body = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code == 401 || code == 403) throw SecurityException("This account does not have Business Team access")
            if (code !in 200..299) throw IllegalStateException("Portal returned HTTP $code${if (body.isBlank()) "" else ": $body"}")
            return body
        } finally {
            connection.disconnect()
        }
    }

    /** Accept, decline or leave. The header is one that a form on another website cannot send. */
    fun act(path: String, username: String, password: String, body: JSONObject?): String {
        val connection = (URL(ENTERPRISE_PORTAL_BASE + path).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            instanceFollowRedirects = false
            connectTimeout = 30_000
            readTimeout = 60_000
            doOutput = true
            setRequestProperty("Authorization", basic(username, password))
            setRequestProperty("Accept", "application/json")
            setRequestProperty("Content-Type", "application/json")
            setRequestProperty("X-EWB-Invitation-Action", "1")
        }
        var sent = false
        try {
            connection.outputStream.also { sent = true }.use { it.write((body ?: JSONObject()).toString().toByteArray(StandardCharsets.UTF_8)) }
            val code = connection.responseCode
            val stream = if (code in 200..299) connection.inputStream else connection.errorStream
            val reply = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            check(code in 200..299) { enterpriseReason(reply) ?: "The request was not accepted (HTTP $code)." }
            return reply
        } catch (ex: java.io.IOException) {
            throw IllegalStateException(teamActionFailure(sent))
        } finally {
            connection.disconnect()
        }
    }

    private fun basic(username: String, password: String): String {
        val raw = "$username:$password".toByteArray(StandardCharsets.UTF_8)
        return "Basic ${Base64.getEncoder().encodeToString(raw)}"
    }
}

private fun mainThreadEnterprise(block: () -> Unit) {
    android.os.Handler(android.os.Looper.getMainLooper()).post(block)
}
