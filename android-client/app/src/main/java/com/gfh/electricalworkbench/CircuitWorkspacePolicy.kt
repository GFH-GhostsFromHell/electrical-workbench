package com.gfh.electricalworkbench

/** UI-only policies; no changes to conductor, drop, device, or Code calculations. */
internal object CircuitWorkspacePolicy {
    fun pairedFields(widthDp:Float,fontScale:Float):Boolean =
        widthDp>=300f && fontScale<=1.15f

    fun reviewMatches(reviewed:CircuitReviewMath.Input?,current:CircuitReviewMath.Input?,
        reviewedLabel:String,currentLabel:String,reviewedTable:String,currentTable:String):Boolean =
        reviewed!=null && current!=null && reviewed==current &&
            reviewedLabel==currentLabel && reviewedTable==currentTable
}
