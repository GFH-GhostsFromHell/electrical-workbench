package com.gfh.electricalworkbench

import java.net.URI

/** Narrow online worksheet exception; no general portal navigation, billing or third-party content. */
internal const val PLAY_CONDUIT_ROUTE_PATH = "/installation-route.html"
internal const val CONDUIT_SAMPLE_PDF_PATH = "/api/installation-route/sample.pdf"
private val conduitGetPaths=setOf(PLAY_CONDUIT_ROUTE_PATH, "/installation-route.js", "/installation-route.css",
    "/workbench-theme.js", "/workbench-themes.css", "/drawing-read-engine.js", "/api/installation-route/sample-preview.png",
    "/installation-route/pdfjs/pdf.mjs", "/installation-route/pdfjs/pdf.worker.mjs")
/** Fonts and colour tables of the pinned PDF reader. Nothing else under /webjars is reachable. */
private val pdfReaderPart=Regex("/webjars/pdfjs-dist/6\\.5\\.438/(cmaps|standard_fonts|iccs)/[A-Za-z0-9_-]+(\\.[A-Za-z0-9_-]+)*")
/** Tells the page that this app can open a drawing or take a photo of one. */
internal const val CONDUIT_PAGE_QUERY = "platform=android&drawing=1"
internal fun isConduitPlannerRequest(url:String, method:String, origin:String):Boolean {
    return runCatching {
        val uri=URI(url)
        val base=URI(origin)
        if(uri.scheme!="https" || base.scheme!="https" || uri.host==null || uri.host!=base.host ||
            uri.port!=base.port || uri.rawUserInfo!=null || uri.rawFragment!=null) return false
        if(uri.rawQuery!=null && !(uri.rawPath==PLAY_CONDUIT_ROUTE_PATH && uri.rawQuery in setOf("platform=android",CONDUIT_PAGE_QUERY))) return false
        when(method){
            "GET" -> uri.rawPath in conduitGetPaths || pdfReaderPart.matches(uri.rawPath.orEmpty())
            "POST" -> uri.rawPath=="/api/installation-route/revit-draft"
            else -> false
        }
    }.getOrDefault(false)
}
internal fun isConduitPlannerNavigation(url:String,origin:String):Boolean =
    isConduitPlannerRequest(url,"GET",origin) && runCatching { URI(url).rawPath==PLAY_CONDUIT_ROUTE_PATH }.getOrDefault(false)
