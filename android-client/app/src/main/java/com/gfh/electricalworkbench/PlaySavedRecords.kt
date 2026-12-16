package com.gfh.electricalworkbench

import android.net.Uri
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.material3.Button
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.unit.sp
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

private val recordCollections = linkedMapOf(
    "projects" to "Projects", "nameplates" to "Equipment nameplates",
    "commissioning" to "Commissioning", "inspections" to "Inspections",
    "materials" to "Material takeoff", "hours" to "Trade hours",
    "credentials" to "Credential records", "quizHistory" to "Study history",
    "unsafeConditions" to "Unsafe conditions", "rubberGloves" to "Glove inspections",
    "safetyMaintenance" to "Safety maintenance"
)

internal fun playRecordSummary(record: JSONObject): String = buildList {
    for (key in listOf("name", "project", "equipment", "manufacturer", "model", "date", "created", "location", "system", "category", "hours", "expiry", "notes", "deficiencies")) {
        val value = record.opt(key)
        if (value is String || value is Number) {
            val display = value.toString().trim()
            if (display.isNotBlank()) add(key.replaceFirstChar { it.uppercase() } + ": " + display.take(400))
        }
    }
}.joinToString("\n").ifBlank { "Saved record. Export the collection to inspect its stored fields." }

@Composable
internal fun PlaySavedRecords(username: String, onClose: () -> Unit) {
    val context = LocalContext.current
    val store = remember(username) { MobileWorkspaceStore(context, username) }
    val scope = rememberCoroutineScope()
    val keys = recordCollections.keys.toList()
    var index by remember(username) { mutableIntStateOf(0) }
    var page by remember(username) { mutableIntStateOf(0) }
    var revision by remember(username) { mutableIntStateOf(0) }
    var pendingExport by remember(username) { mutableStateOf<String?>(null) }
    var status by remember(username) { mutableStateOf("") }
    val collection = keys[index]
    val records = remember(username, collection, revision) { store.records(collection).asReversed() }
    val pageCount = maxOf(1, (records.size + 19) / 20)
    val safePage = page.coerceIn(0, pageCount - 1)
    val save = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri: Uri? ->
        val payload = pendingExport
        pendingExport = null
        if (uri == null || payload == null) {
            status = "Export cancelled."
        } else scope.launch {
            val result = withContext(Dispatchers.IO) {
                runCatching {
                    context.contentResolver.openOutputStream(uri, "wt")?.use { it.write(payload.toByteArray(Charsets.UTF_8)) }
                        ?: error("Unable to open document")
                }
            }
            status = if (result.isSuccess) "Selected records exported." else "Export failed; no success is recorded."
        }
    }
    BackHandler(onBack = onClose)
    MWPage("Saved account records", "Records currently stored on this device for the signed-in account. Not a complete server-side data export.") {
        OutlinedButton(onClick = onClose, modifier = Modifier.fillMaxWidth()) { Text("Back to workspace") }
        MWCard("Refresh records") {
            Text(MobileAccountSync.status, color = MWMuted, fontSize = 12.sp)
            OutlinedButton(onClick = {
                MobileAccountSync.schedule(context)
                status = "Sync requested. Refresh the displayed records after synchronization."
            }, modifier = Modifier.fillMaxWidth()) { Text("Request account sync") }
            OutlinedButton(onClick = { revision++; page = 0 }, modifier = Modifier.fillMaxWidth()) { Text("Refresh displayed records") }
        }
        MWSectionPicker("Collection", recordCollections.values.toList(), index) { index = it; page = 0 }
        Text("${records.size} saved record(s) · Page ${safePage + 1} of $pageCount", color = MWMuted)
        if (records.isEmpty()) Text("No local records in this collection.")
        records.drop(safePage * 20).take(20).forEachIndexed { offset, record ->
            MWCard("Record ${safePage * 20 + offset + 1}") { Text(playRecordSummary(record), color = MWText, fontSize = 13.sp) }
        }
        if (safePage > 0) OutlinedButton(onClick = { page = safePage - 1 }) { Text("Previous page") }
        if (safePage + 1 < pageCount) OutlinedButton(onClick = { page = safePage + 1 }) { Text("Next page") }
        MWCard("Export selected collection") {
            Text("The JSON file may contain personal or jobsite information, including fields not shown in the preview. Choose a trusted destination. This does not export passwords or server-only account data.", color = MWMuted, fontSize = 12.sp)
            Button(enabled = records.isNotEmpty() && pendingExport == null, onClick = {
                val data = JSONObject().put("collection", collection).put("records", JSONArray(records.reversed()))
                pendingExport = data.toString(2)
                save.launch("electrical-workbench-$collection.json")
            }, modifier = Modifier.fillMaxWidth()) { Text("Save collection as JSON") }
        }
        if (status.isNotBlank()) Text(status, color = MWMuted)
    }
}
