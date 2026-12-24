package com.gfh.electricalworkbench

import android.content.Context
import android.print.PrintAttributes
import android.print.PrintManager
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.Toast

/**
 * Hands a file made by a packaged worksheet to Android's save screen, and its print button to Android's print screen.
 * It cannot read files or choose where they go. app-output.js connects the worksheets' buttons to it.
 */
internal class WorksheetFiles(private val onPrint: (String) -> Unit, private val onOpen: ((String) -> Unit)?, private val onSave: (String, ByteArray) -> Unit) {
    @JavascriptInterface
    fun print(title: String) = onPrint(worksheetPrintName(title))

    /** Opens a reference website in the browser. False when this edition does not, so the page shows the address instead. */
    @JavascriptInterface
    fun open(address: String): Boolean {
        val browser = onOpen ?: return false
        if (!isWorksheetWebsite(address)) return false
        browser(address)
        return true
    }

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

/** An ordinary website address, never another app, a file or a script. */
internal fun isWorksheetWebsite(address: String): Boolean = runCatching {
    val uri = java.net.URI(address)
    uri.scheme.lowercase() in setOf("https", "http") && !uri.host.isNullOrBlank() && uri.rawUserInfo == null
}.getOrDefault(false)

/** The name Android shows for the print job and suggests for a PDF. */
internal fun worksheetPrintName(title: String): String =
    title.replace(Regex("[\\\\/:*?\"<>|\\p{Cntrl}]"), "-").trim(' ', '.').take(80).ifBlank { "Electrical Workbench" }

/** Opens Android's print screen, which also offers Save as PDF. */
internal fun printWorksheet(web: WebView, name: String) {
    val printing = web.context.getSystemService(Context.PRINT_SERVICE) as? PrintManager
    val opened = printing != null && runCatching {
        printing.print(name, web.createPrintDocumentAdapter(name), PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.NA_LETTER).build())
    }.isSuccess
    if (!opened) Toast.makeText(web.context, "Printing is not available on this device.", Toast.LENGTH_LONG).show()
}
