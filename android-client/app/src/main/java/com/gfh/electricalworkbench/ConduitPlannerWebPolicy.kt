package com.gfh.electricalworkbench

import java.net.URI

/** Narrow online worksheet exception; no general portal navigation, billing or third-party content. */
internal const val PLAY_CONDUIT_ROUTE_PATH = "/installation-route.html"
internal const val CONDUIT_SAMPLE_PDF_PATH = "/api/installation-route/sample.pdf"
private val conduitGetPaths=setOf(PLAY_CONDUIT_ROUTE_PATH, "/installation-route.js", "/installation-route.css",
    "/workbench-theme.js", "/workbench-themes.css", "/api/installation-route/sample-preview.png")
internal fun isConduitPlannerRequest(url:String, method:String, origin:String):Boolean {
    return runCatching {
        val uri=URI(url)
        val base=URI(origin)
        if(uri.scheme!="https" || base.scheme!="https" || uri.host==null || uri.host!=base.host ||
            uri.port!=base.port || uri.rawUserInfo!=null || uri.rawFragment!=null) return false
        if(uri.rawQuery!=null && !(uri.rawPath==PLAY_CONDUIT_ROUTE_PATH && uri.rawQuery=="platform=android")) return false
        when(method){
            "GET" -> uri.rawPath in conduitGetPaths
            "POST" -> uri.rawPath=="/api/installation-route/revit-draft"
            else -> false
        }
    }.getOrDefault(false)
}
internal fun isConduitPlannerNavigation(url:String,origin:String):Boolean =
    isConduitPlannerRequest(url,"GET",origin) && runCatching { URI(url).rawPath==PLAY_CONDUIT_ROUTE_PATH }.getOrDefault(false)
