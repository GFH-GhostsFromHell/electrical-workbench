package com.gfh.electricalworkbench

import android.content.Context
import android.net.Uri
import androidx.core.content.FileProvider
import java.io.File

private const val DRAWING_PHOTO_FOLDER = "drawing-photos"

/** An empty private file for the camera app to fill. Photos from an earlier day are removed; they only pass a picture to a page. */
internal fun newDrawingPhoto(context: Context, now: Long = System.currentTimeMillis()): Uri {
    val folder = File(context.cacheDir, DRAWING_PHOTO_FOLDER).apply { mkdirs() }
    folder.listFiles()?.filter { now - it.lastModified() > 24 * 60 * 60 * 1000L }?.forEach { it.delete() }
    return FileProvider.getUriForFile(context, context.packageName + ".drawingphotos", File(folder, "drawing-$now.jpg").apply { createNewFile() })
}
