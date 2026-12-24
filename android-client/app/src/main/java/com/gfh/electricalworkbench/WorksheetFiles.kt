package com.gfh.electricalworkbench

import android.webkit.JavascriptInterface

/** Hands a file made by a packaged worksheet to Android's save screen. It cannot read files or choose where they go. */
internal class WorksheetFiles(private val onSave: (String, ByteArray) -> Unit) {
    @JavascriptInterface
    fun save(name: String, mime: String, base64: String) {
        val file = worksheetFileName(name) ?: return
        if (base64.length > MAX_WORKSHEET_FILE_BASE64) return
        val bytes = runCatching { java.util.Base64.getDecoder().decode(base64) }.getOrNull() ?: return
        onSave(file, bytes)
    }
}
private const val MAX_WORKSHEET_FILE_BASE64 = 40_000_000

/** A plain file name of a kind the worksheets make, or null. */
internal fun worksheetFileName(name: String): String? {
    val clean = name.replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "-").trim(' ', '.').take(120)
    return clean.takeIf { it.substringAfterLast('.', "").lowercase() in setOf("xlsx", "csv", "json", "svg", "png", "txt", "pdf") && it.substringBeforeLast('.').isNotBlank() }
}
